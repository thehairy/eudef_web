/**
 * Wunschwand (WUN-51, Regeln in @eudef/domain clan-wishes.ts): allgemeine Wünsche an Clan und Server ohne Ticket.
 * Alle Mitglieder sehen alle Wünsche (außer ausgeblendete), geben +1 und kommentieren. Verwaltende (Recht `wishes.clan`)
 * setzen Stand und Antwort (eine Glocken-Nachricht je Speichern), blenden aus, führen zusammen und übernehmen
 * Portal-Themen als Ticket (Feedback & Wünsche, Art WUN). Neue Wünsche gehen auf Wunsch als Post in einen Discord-Channel.
 */
import { and, asc, count, desc, eq, gte, inArray, schema as s, sql } from '@eudef/db'
import {
  CLAN_WISH, CLAN_WISH_SETTING, CLAN_WISH_STATUS_LABEL, type ClanWishSettings, type ClanWishStatus, clanWishAuthorLabel, clanWishEditable,
  clanWishNotice, clanWishRecipients, clanWishTextError, isClanWishFinal, normalizeClanWishSettings,
} from '@eudef/domain'
import { buildMessage, messageConfig, siteUrlFromEnv } from './discord-messages.ts'
import { loadStoredSettings } from './discord-settings.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers } from './notifications.ts'
import { enqueuePost } from './outbox.ts'
import type { Db } from './people.ts'
import { submitWish } from './portal-wishes.ts'

export interface ClanWishViewer extends Actor { permissions: readonly string[], isSuperuser: boolean }

export const canManageClanWishes = (v: { permissions: readonly string[], isSuperuser?: boolean }) => Boolean(v.isSuperuser) || v.permissions.includes('wishes.clan')

const DAY = 864e5

async function audit(db: Db, actorId: number, action: string, wishId: number, data: Record<string, unknown>) {
  await db.insert(s.auditLog).values({ actorId, action, entity: 'clan_wish', entityId: String(wishId), data })
}

/* ── Einstellungen ─────────────────────────────────────────────────────────── */

export async function loadClanWishSettings(db: Db): Promise<ClanWishSettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, CLAN_WISH_SETTING)).limit(1)
  return normalizeClanWishSettings(row?.value)
}

export async function saveClanWishSettings(db: Db, actor: Actor, input: unknown): Promise<ClanWishSettings> {
  const value = normalizeClanWishSettings(input)
  await db.insert(s.setting).values({ key: CLAN_WISH_SETTING, value, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'clanWish.settings', entity: 'setting', entityId: CLAN_WISH_SETTING, data: { ...value } })
  return value
}

/* ── Lesen ─────────────────────────────────────────────────────────────────── */

export interface ClanWishView {
  id: number
  topic: string
  text: string
  status: ClanWishStatus
  statusLabel: string
  author: string
  anonymous: boolean
  mine: boolean
  createdAt: string
  editedAt: string | null
  votes: number
  voted: boolean
  answer: string
  answeredBy: string | null
  answeredAt: string | null
  hidden: boolean
  hiddenReason: string
  mergedIntoId: number | null
  ticketKey: string | null
  editable: boolean
  comments: { id: number, author: string, mine: boolean, text: string, createdAt: string }[]
}

type WishRow = typeof s.clanWish.$inferSelect

async function rowsToViews(db: Db, viewer: ClanWishViewer, rows: readonly WishRow[]): Promise<ClanWishView[]> {
  if (!rows.length) return []
  const ids = rows.map(r => r.id)
  const manage = canManageClanWishes(viewer)
  const memberIds = new Set<number>()
  for (const r of rows) {
    if (r.authorId) memberIds.add(r.authorId)
    if (r.answeredById) memberIds.add(r.answeredById)
  }
  const [votes, mine, comments] = await Promise.all([
    db.select({ wishId: s.clanWishVote.wishId, n: count() }).from(s.clanWishVote).where(inArray(s.clanWishVote.wishId, ids)).groupBy(s.clanWishVote.wishId),
    db.select({ wishId: s.clanWishVote.wishId }).from(s.clanWishVote).where(and(inArray(s.clanWishVote.wishId, ids), eq(s.clanWishVote.memberId, viewer.id))),
    db.select().from(s.clanWishComment).where(inArray(s.clanWishComment.wishId, ids)).orderBy(asc(s.clanWishComment.createdAt), asc(s.clanWishComment.id)),
  ])
  for (const c of comments) if (c.authorId) memberIds.add(c.authorId)
  const names = new Map<number, string>()
  if (memberIds.size) {
    const people = await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, [...memberIds]))
    for (const p of people) names.set(p.id, p.callsign)
  }
  const voteOf = new Map(votes.map(v => [v.wishId, Number(v.n)]))
  const votedSet = new Set(mine.map(v => v.wishId))
  const nameOf = (id: number | null) => (id ? names.get(id) ?? null : null)
  return rows.map(r => ({
    id: r.id,
    topic: r.topic,
    text: r.text,
    status: r.status,
    statusLabel: CLAN_WISH_STATUS_LABEL[r.status],
    author: clanWishAuthorLabel({ anonymous: r.anonymous, authorName: nameOf(r.authorId) }, manage || r.authorId === viewer.id),
    anonymous: r.anonymous,
    mine: r.authorId === viewer.id,
    createdAt: r.createdAt.toISOString(),
    editedAt: r.editedAt?.toISOString() ?? null,
    votes: voteOf.get(r.id) ?? 0,
    voted: votedSet.has(r.id),
    answer: r.answer,
    answeredBy: r.answeredAt ? (nameOf(r.answeredById) ?? 'Leitung') : null,
    answeredAt: r.answeredAt?.toISOString() ?? null,
    hidden: r.hidden,
    hiddenReason: r.hidden && (manage || r.authorId === viewer.id) ? r.hiddenReason : '',
    mergedIntoId: r.mergedIntoId,
    ticketKey: r.ticketKey,
    editable: r.authorId === viewer.id && clanWishEditable(r),
    comments: comments.filter(c => c.wishId === r.id).map(c => ({
      id: c.id,
      author: nameOf(c.authorId) ?? 'Ehemaliges Mitglied',
      mine: c.authorId === viewer.id,
      text: c.text,
      createdAt: c.createdAt.toISOString(),
    })),
  }))
}

/** Wunschwand: alle sichtbaren Wünsche (ausgeblendete nur für die Person selbst und Verwaltende) */
export async function clanWishWall(db: Db, viewer: ClanWishViewer) {
  const manage = canManageClanWishes(viewer)
  const [settings, rows] = await Promise.all([
    loadClanWishSettings(db),
    db.select().from(s.clanWish).orderBy(desc(s.clanWish.createdAt)).limit(1000),
  ])
  const visible = rows.filter(r => !r.hidden || manage || r.authorId === viewer.id)
  const since = new Date(Date.now() - DAY)
  const [today] = await db.select({ n: count() }).from(s.clanWish).where(and(eq(s.clanWish.authorId, viewer.id), gte(s.clanWish.createdAt, since)))
  return {
    wishes: await rowsToViews(db, viewer, visible),
    settings: { comments: settings.comments, anonymous: settings.anonymous, perDay: settings.perDay, topics: settings.topics },
    canManage: manage,
    left: Math.max(0, settings.perDay - Number(today?.n ?? 0)),
  }
}

/** Dashboard: die meistunterstützten offenen Wünsche, Zahl offener Wünsche und eigener mit frischer Antwort */
export async function clanWishTop(db: Db, viewer: ClanWishViewer, limit = 3) {
  const votes = sql<number>`(select count(*) from ${s.clanWishVote} where ${s.clanWishVote.wishId} = ${s.clanWish.id})`
  const rows = await db.select().from(s.clanWish)
    .where(and(inArray(s.clanWish.status, ['new', 'talk', 'plan']), eq(s.clanWish.hidden, false)))
    .orderBy(desc(votes), desc(s.clanWish.createdAt))
    .limit(limit)
  const [views, open, settings, today, answered] = await Promise.all([
    rowsToViews(db, viewer, rows),
    db.select({ n: count() }).from(s.clanWish).where(and(inArray(s.clanWish.status, ['new', 'talk', 'plan']), eq(s.clanWish.hidden, false))),
    loadClanWishSettings(db),
    db.select({ n: count() }).from(s.clanWish).where(and(eq(s.clanWish.authorId, viewer.id), gte(s.clanWish.createdAt, new Date(Date.now() - DAY)))),
    db.select({ n: count() }).from(s.clanWish).where(and(eq(s.clanWish.authorId, viewer.id), gte(s.clanWish.answeredAt, new Date(Date.now() - 14 * DAY)))),
  ])
  return {
    wishes: views.map(v => ({ id: v.id, text: v.text, votes: v.votes, voted: v.voted, mine: v.mine, status: v.status, statusLabel: v.statusLabel })),
    open: Number(open[0]?.n ?? 0),
    topics: settings.topics,
    anonymous: settings.anonymous,
    left: Math.max(0, settings.perDay - Number(today[0]?.n ?? 0)),
    /** eigene Wünsche mit Antwort der Leitung in den letzten 14 Tagen */
    answered: Number(answered[0]?.n ?? 0),
  }
}

/** Verwaltung: alle Wünsche mit Zahlen, Einstellungen */
export async function clanWishAdmin(db: Db, viewer: ClanWishViewer) {
  const [settings, rows] = await Promise.all([
    loadClanWishSettings(db),
    db.select().from(s.clanWish).orderBy(desc(s.clanWish.createdAt)).limit(2000),
  ])
  return { settings, wishes: await rowsToViews(db, viewer, rows) }
}

/* ── Schreiben ─────────────────────────────────────────────────────────────── */

async function loadWish(db: Db, id: number): Promise<WishRow> {
  const [row] = await db.select().from(s.clanWish).where(eq(s.clanWish.id, id)).limit(1)
  if (!row) throw new ServiceError('Wunsch nicht gefunden.', 404)
  return row
}

function checkTopic(settings: ClanWishSettings, topic: string): string {
  if (!topic) return ''
  if (!settings.topics.some(t => t.id === topic)) throw new ServiceError('Dieses Thema gibt es nicht mehr.', 400)
  return topic
}

export interface CreateClanWishInput { text: string, topic?: string, anonymous?: boolean }

export async function createClanWish(db: Db, actor: Actor, input: CreateClanWishInput, now = new Date(), siteUrl = siteUrlFromEnv()) {
  const settings = await loadClanWishSettings(db)
  const text = input.text.trim()
  const err = clanWishTextError(text)
  if (err) throw new ServiceError(err, 400)
  const topic = checkTopic(settings, input.topic ?? '')
  const anonymous = Boolean(input.anonymous) && settings.anonymous
  const [today] = await db.select({ n: count() }).from(s.clanWish).where(and(eq(s.clanWish.authorId, actor.id), gte(s.clanWish.createdAt, new Date(now.getTime() - DAY))))
  if (Number(today?.n ?? 0) >= settings.perDay) throw new ServiceError(`Du hast in den letzten 24 Stunden schon ${settings.perDay} Wünsche geschrieben. Später wieder.`, 429)
  const [res] = await db.insert(s.clanWish).values({ authorId: actor.id, topic, text, anonymous, createdAt: now })
  const id = res.insertId
  await postToDiscord(db, { id, text, topic: settings.topics.find(t => t.id === topic)?.name ?? '', author: anonymous ? 'Anonym' : actor.callsign }, siteUrl, now)
  return { id }
}

/** Neuer Wunsch als Post im gewählten Channel; ohne Bot, Nachricht oder Channel passiert nichts */
async function postToDiscord(db: Db, w: { id: number, text: string, topic: string, author: string }, siteUrl: string, now: Date) {
  try {
    const [discord, tpl] = await Promise.all([loadStoredSettings(db), messageConfig(db, 'portal.clanWish')])
    if (!discord.enabled || !tpl || !tpl.channelId) return
    const base = siteUrl.replace(/\/+$/, '')
    const vars = { text: w.text, thema: w.topic ? ` · ${w.topic}` : '', von: w.author, link: base ? `${base}/portal/wunschwand#wunsch-${w.id}` : '' }
    await enqueuePost(db, { target: 'channel', channelId: tpl.channelId, message: buildMessage(tpl, vars) }, now)
  }
  catch (e) {
    // Der Wunsch steht trotzdem; Discord ist nur ein Hinweis
    console.warn('[wunschwand] Discord-Post nicht eingereiht:', e instanceof Error ? e.message : e)
  }
}

export type ClanWishAction
  = | { action: 'vote', on: boolean }
    | { action: 'comment', text: string }
    | { action: 'deleteComment', commentId: number }
    | { action: 'edit', text: string, topic?: string, anonymous?: boolean }
    | { action: 'delete' }
    | { action: 'manage', status: ClanWishStatus, answer: string }
    | { action: 'hide', reason: string }
    | { action: 'unhide' }
    | { action: 'merge', intoId: number }
    | { action: 'ticket', note?: string }

export async function clanWishAction(db: Db, viewer: ClanWishViewer, id: number, a: ClanWishAction, now = new Date()) {
  const w = await loadWish(db, id)
  const manage = canManageClanWishes(viewer)
  const own = w.authorId === viewer.id
  const needManage = () => {
    if (!manage) throw new ServiceError('Nur wer die Wunschwand verwaltet.', 403)
  }
  if (w.hidden && !manage && !own) throw new ServiceError('Wunsch nicht gefunden.', 404)
  const settings = await loadClanWishSettings(db)

  switch (a.action) {
    case 'vote': {
      if (own) throw new ServiceError('Eigene Wünsche kannst du nicht unterstützen.', 400)
      if (w.status === 'merged' || w.hidden) throw new ServiceError('Dieser Wunsch nimmt keine Stimmen mehr an.', 409)
      if (a.on) await db.insert(s.clanWishVote).values({ wishId: id, memberId: viewer.id, at: now }).onDuplicateKeyUpdate({ set: { at: sql`${s.clanWishVote.at}` } })
      else await db.delete(s.clanWishVote).where(and(eq(s.clanWishVote.wishId, id), eq(s.clanWishVote.memberId, viewer.id)))
      return { ok: true }
    }
    case 'comment': {
      if (!settings.comments) throw new ServiceError('Kommentare sind ausgeschaltet.', 409)
      if (w.status === 'merged') throw new ServiceError('Kommentiere bitte beim zusammengeführten Wunsch.', 409)
      const text = a.text.trim()
      if (!text) throw new ServiceError('Kommentar ist leer.', 400)
      if (text.length > CLAN_WISH.commentMax) throw new ServiceError(`Höchstens ${CLAN_WISH.commentMax} Zeichen.`, 400)
      await db.insert(s.clanWishComment).values({ wishId: id, authorId: viewer.id, text, createdAt: now })
      return { ok: true }
    }
    case 'deleteComment': {
      const [c] = await db.select().from(s.clanWishComment).where(and(eq(s.clanWishComment.id, a.commentId), eq(s.clanWishComment.wishId, id))).limit(1)
      if (!c) throw new ServiceError('Kommentar nicht gefunden.', 404)
      if (c.authorId !== viewer.id) needManage()
      await db.delete(s.clanWishComment).where(eq(s.clanWishComment.id, c.id))
      if (c.authorId !== viewer.id) await audit(db, viewer.id, 'clanWish.comment.delete', id, { text: c.text })
      return { ok: true }
    }
    case 'edit': {
      if (!own) throw new ServiceError('Nur eigene Wünsche lassen sich bearbeiten.', 403)
      if (!clanWishEditable(w)) throw new ServiceError('Die Leitung hat den Wunsch schon aufgenommen; ändern geht nicht mehr. Schreib einen Kommentar.', 409)
      const text = a.text.trim()
      const err = clanWishTextError(text)
      if (err) throw new ServiceError(err, 400)
      const topic = checkTopic(settings, a.topic ?? w.topic)
      await db.update(s.clanWish).set({ text, topic, anonymous: a.anonymous === undefined ? w.anonymous : a.anonymous && settings.anonymous, editedAt: now }).where(eq(s.clanWish.id, id))
      return { ok: true }
    }
    case 'delete': {
      if (!own) needManage()
      else if (!clanWishEditable(w) && !manage) throw new ServiceError('Die Leitung hat den Wunsch schon aufgenommen; löschen geht nicht mehr.', 409)
      await db.update(s.clanWish).set({ mergedIntoId: null }).where(eq(s.clanWish.mergedIntoId, id))
      await db.delete(s.clanWish).where(eq(s.clanWish.id, id))
      if (!own) await audit(db, viewer.id, 'clanWish.delete', id, { text: w.text })
      return { ok: true }
    }
    case 'manage': {
      needManage()
      if (a.status === 'ticket' || a.status === 'merged') throw new ServiceError('Dafür gibt es eigene Aktionen.', 400)
      const answer = a.answer.trim()
      if (answer.length > CLAN_WISH.answerMax) throw new ServiceError(`Antwort höchstens ${CLAN_WISH.answerMax} Zeichen.`, 400)
      const statusChanged = a.status !== w.status
      const answerChanged = answer !== w.answer
      if (!statusChanged && !answerChanged) return { ok: true, notified: 0 }
      await db.update(s.clanWish).set({
        status: a.status,
        ...(statusChanged ? { statusChangedAt: now } : {}),
        ...(answerChanged ? { answer, answeredById: answer ? viewer.id : null, answeredAt: answer ? now : null } : {}),
      }).where(eq(s.clanWish.id, id))
      await audit(db, viewer.id, 'clanWish.manage', id, { status: a.status, answer })
      const notified = await notifyChange(db, viewer, w, { status: a.status, statusChanged, answer, answerChanged }, now)
      return { ok: true, notified }
    }
    case 'hide': {
      needManage()
      const reason = a.reason.trim().slice(0, CLAN_WISH.reasonMax)
      if (!reason) throw new ServiceError('Bitte einen Grund angeben; die Person sieht ihn.', 400)
      await db.update(s.clanWish).set({ hidden: true, hiddenReason: reason }).where(eq(s.clanWish.id, id))
      await audit(db, viewer.id, 'clanWish.hide', id, { reason })
      if (w.authorId && w.authorId !== viewer.id) {
        await notifyMembers(db, [w.authorId], { title: 'Dein Wunsch wurde ausgeblendet', body: `„${short(w.text)}“\nGrund: ${reason}`, link: `/portal/wunschwand#wunsch-${id}` }, now)
      }
      return { ok: true }
    }
    case 'unhide': {
      needManage()
      await db.update(s.clanWish).set({ hidden: false, hiddenReason: '' }).where(eq(s.clanWish.id, id))
      await audit(db, viewer.id, 'clanWish.unhide', id, {})
      return { ok: true }
    }
    case 'merge': {
      needManage()
      if (a.intoId === id) throw new ServiceError('Ein Wunsch lässt sich nicht mit sich selbst zusammenführen.', 400)
      const target = await loadWish(db, a.intoId)
      if (target.status === 'merged') throw new ServiceError('Der Ziel-Wunsch ist selbst schon zusammengeführt.', 409)
      await db.transaction(async (tx) => {
        // Stimmen wandern mit (ohne Doppelte und ohne Stimme des Ziel-Absenders); Absender des alten Wunsches unterstützt das Ziel
        const voters = await tx.select({ memberId: s.clanWishVote.memberId }).from(s.clanWishVote).where(eq(s.clanWishVote.wishId, id))
        const carry = new Set(voters.map(v => v.memberId))
        if (w.authorId) carry.add(w.authorId)
        if (target.authorId) carry.delete(target.authorId)
        if (carry.size) {
          await tx.insert(s.clanWishVote).values([...carry].map(memberId => ({ wishId: target.id, memberId, at: now })))
            .onDuplicateKeyUpdate({ set: { at: sql`${s.clanWishVote.at}` } })
        }
        await tx.delete(s.clanWishVote).where(eq(s.clanWishVote.wishId, id))
        await tx.update(s.clanWishComment).set({ wishId: target.id }).where(eq(s.clanWishComment.wishId, id))
        await tx.update(s.clanWish).set({ status: 'merged', statusChangedAt: now, mergedIntoId: target.id }).where(eq(s.clanWish.id, id))
      })
      await audit(db, viewer.id, 'clanWish.merge', id, { into: target.id })
      if (w.authorId && w.authorId !== viewer.id) {
        await notifyMembers(db, [w.authorId], {
          title: 'Dein Wunsch wurde zusammengeführt',
          body: `„${short(w.text)}“ gab es schon ähnlich. Deine Stimme zählt jetzt dort: „${short(target.text)}“.`,
          link: `/portal/wunschwand#wunsch-${target.id}`,
        }, now)
      }
      return { ok: true }
    }
    case 'ticket': {
      needManage()
      if (w.ticketKey) throw new ServiceError(`Schon als ${w.ticketKey} übernommen.`, 409)
      // Die Person reicht das Ticket ein (sie sieht es unter Feedback & Wünsche); gelöschte Mitglieder: die Leitung
      let author: Actor = { id: viewer.id, callsign: viewer.callsign }
      if (w.authorId) {
        const [m] = await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(eq(s.member.id, w.authorId)).limit(1)
        if (m) author = m
      }
      const title = w.text.length > 80 ? `${w.text.slice(0, 77)}…` : w.text
      const body = [w.text, '', `Von der Wunschwand übernommen (Wunsch #${id}).`, a.note?.trim() ? `Notiz der Leitung: ${a.note.trim()}` : ''].filter(x => x !== '').join('\n')
      const created = await submitWish(db, author, { kind: 'wish', title: title.length >= 3 ? title : `Wunsch #${id}`, body, page: '/portal/wunschwand' }, now, { fromSystem: true })
      const answer = w.answer || `Das betrifft das Portal. Wir haben es als Ticket ${created.key} übernommen; den Stand siehst du unter Feedback & Wünsche.`
      await db.update(s.clanWish).set({ status: 'ticket', statusChangedAt: now, ticketKey: created.key, answer, answeredById: viewer.id, answeredAt: now }).where(eq(s.clanWish.id, id))
      await audit(db, viewer.id, 'clanWish.ticket', id, { ticket: created.key })
      const notified = await notifyChange(db, viewer, w, { status: 'ticket', statusChanged: true, answer, answerChanged: answer !== w.answer }, now)
      return { ok: true, ticketKey: created.key, notified }
    }
  }
}

const short = (t: string) => (t.length > 80 ? `${t.slice(0, 77)}…` : t)

/** Genau eine Glocken-Nachricht je Speichern: Absender, bei Abschluss auch die Unterstützer */
async function notifyChange(db: Db, viewer: Actor, w: WishRow, ch: { status: ClanWishStatus, statusChanged: boolean, answer: string, answerChanged: boolean }, now: Date): Promise<number> {
  const voters = isClanWishFinal(ch.status)
    ? (await db.select({ memberId: s.clanWishVote.memberId }).from(s.clanWishVote).where(eq(s.clanWishVote.wishId, w.id))).map(v => v.memberId)
    : []
  const ids = clanWishRecipients({ authorId: w.authorId, voterIds: voters, status: ch.status, actorId: viewer.id })
  if (!ids.length) return 0
  const base = { status: ch.status, statusChanged: ch.statusChanged, answer: ch.answer, answerChanged: ch.answerChanged, text: w.text }
  const link = `/portal/wunschwand#wunsch-${w.id}`
  const author = ids.filter(i => i === w.authorId)
  const others = ids.filter(i => i !== w.authorId)
  if (author.length) await notifyMembers(db, author, { ...clanWishNotice({ ...base, own: true }), link }, now)
  if (others.length) await notifyMembers(db, others, { ...clanWishNotice({ ...base, own: false }), link }, now)
  return ids.length
}

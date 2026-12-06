/**
 * Feedback & Wünsche zum Portal: Jedes freigeschaltete Mitglied reicht über den Knopf im Seitenkopf einen Wunsch,
 * einen Fehler oder allgemeines Feedback ein und sieht seine Einreichungen mit Stand und Antwort. Nur Superuser sehen
 * alle Einreichungen (06.9 Wünsche), setzen den Stand, antworten, notieren intern oder löschen.
 *
 * Ändert sich Stand oder Antwort, bekommt die einreichende Person eine Systemnachricht (Glocke).
 */
import { and, count, desc, eq, gte, inArray, schema as s } from '@eudef/db'
import { z } from 'zod'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers } from './notifications.ts'
import type { Db } from './people.ts'

export const WISH_KINDS = ['wish', 'bug', 'feedback'] as const
export const WISH_STATUSES = ['new', 'planned', 'done', 'declined'] as const
export type WishKind = (typeof WISH_KINDS)[number]
export type WishStatus = (typeof WISH_STATUSES)[number]

export const WISH_KIND_LABEL: Record<WishKind, string> = { wish: 'Wunsch', bug: 'Fehler', feedback: 'Feedback' }
export const WISH_STATUS_LABEL: Record<WishStatus, string> = { new: 'Neu', planned: 'Eingeplant', done: 'Umgesetzt', declined: 'Abgelehnt' }

/** Höchstens so viele Einreichungen je Person in 24 Stunden (gegen versehentliches Mehrfach-Absenden und Spam) */
export const WISH_DAILY_LIMIT = 20

/** Pfad im Portal, von dem aus eingereicht wurde; alles andere wird verworfen */
const Page = z.string().trim().max(255).transform(v => (/^\/portal(\/[\w\-/.?=&%#]*)?$/.test(v) ? v : ''))

export const SubmitInput = z.object({
  kind: z.enum(WISH_KINDS),
  title: z.string().trim().min(3, 'Bitte einen kurzen Titel angeben (mind. 3 Zeichen).').max(160),
  body: z.string().trim().min(1, 'Bitte beschreiben, worum es geht.').max(5000),
  page: Page.default(''),
})
export type SubmitInput = z.infer<typeof SubmitInput>

export const UpdateInput = z.object({
  status: z.enum(WISH_STATUSES).optional(),
  reply: z.string().trim().max(5000).optional(),
  note: z.string().trim().max(5000).optional(),
})
export type UpdateInput = z.infer<typeof UpdateInput>

export async function submitWish(db: Db, actor: Actor, input: SubmitInput, now = new Date()) {
  const since = new Date(now.getTime() - 24 * 3600 * 1000)
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(s.portalWish)
    .where(and(eq(s.portalWish.memberId, actor.id), gte(s.portalWish.createdAt, since)))
  if (n >= WISH_DAILY_LIMIT) throw new ServiceError(`Du hast heute schon ${WISH_DAILY_LIMIT} Einträge eingereicht. Bitte morgen wieder.`, 429)
  const [res] = await db.insert(s.portalWish).values({
    memberId: actor.id,
    kind: input.kind,
    title: input.title,
    body: input.body,
    page: input.page || null,
    createdAt: now,
  })
  return { id: res.insertId }
}

/** Eigene Einreichungen, neueste zuerst; ohne interne Notiz */
export async function myWishes(db: Db, memberId: number) {
  const rows = await db.select({
    id: s.portalWish.id,
    kind: s.portalWish.kind,
    title: s.portalWish.title,
    body: s.portalWish.body,
    page: s.portalWish.page,
    status: s.portalWish.status,
    reply: s.portalWish.reply,
    createdAt: s.portalWish.createdAt,
    statusChangedAt: s.portalWish.statusChangedAt,
  }).from(s.portalWish).where(eq(s.portalWish.memberId, memberId)).orderBy(desc(s.portalWish.createdAt), desc(s.portalWish.id))
  return rows
}

/** Alle Einreichungen für 06.9 (Superuser), neueste zuerst, mit Namen und Zählern je Stand */
export async function allWishes(db: Db) {
  const rows = await db.select().from(s.portalWish).orderBy(desc(s.portalWish.createdAt), desc(s.portalWish.id))
  const ids = [...new Set(rows.flatMap(r => [r.memberId, r.statusChangedById]).filter((x): x is number => x != null))]
  const people = ids.length ? await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, ids)) : []
  const name = new Map(people.map(p => [p.id, p.callsign]))
  const counts: Record<WishStatus, number> = { new: 0, planned: 0, done: 0, declined: 0 }
  for (const r of rows) counts[r.status] += 1
  return {
    counts,
    wishes: rows.map(r => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      body: r.body,
      page: r.page,
      status: r.status,
      reply: r.reply,
      note: r.note,
      createdAt: r.createdAt,
      by: r.memberId ? (name.get(r.memberId) ?? null) : null,
      statusChangedAt: r.statusChangedAt,
      statusChangedBy: r.statusChangedById ? (name.get(r.statusChangedById) ?? null) : null,
    })),
  }
}

/** Anzahl neuer Einreichungen (Zähler im Menü für Superuser) */
export async function newWishCount(db: Db) {
  const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(s.portalWish).where(eq(s.portalWish.status, 'new'))
  return n
}

/** Stand, Antwort oder interne Notiz ändern (Superuser). Benachrichtigt bei neuem Stand oder neuer Antwort. */
export async function updateWish(db: Db, actor: Actor, id: number, input: UpdateInput, now = new Date()) {
  const [w] = await db.select().from(s.portalWish).where(eq(s.portalWish.id, id))
  if (!w) throw new ServiceError('Eintrag nicht gefunden.', 404)
  const set: Partial<typeof s.portalWish.$inferInsert> = {}
  const statusChanged = input.status !== undefined && input.status !== w.status
  if (statusChanged) {
    set.status = input.status
    set.statusChangedAt = now
    set.statusChangedById = actor.id
  }
  const reply = input.reply === undefined ? undefined : input.reply || null
  const replyChanged = reply !== undefined && reply !== w.reply
  if (replyChanged) set.reply = reply
  if (input.note !== undefined && (input.note || null) !== w.note) set.note = input.note || null
  if (!Object.keys(set).length) return { changed: false, notified: false }
  await db.update(s.portalWish).set(set).where(eq(s.portalWish.id, id))

  // Die einreichende Person erfährt neuen Stand oder neue Antwort; die eigene Einreichung braucht keine Nachricht
  let notified = false
  if ((statusChanged || (replyChanged && reply)) && w.memberId && w.memberId !== actor.id) {
    const status = (set.status ?? w.status) as WishStatus
    const lines = [`Stand: ${WISH_STATUS_LABEL[status]}`]
    const r = set.reply !== undefined ? set.reply : w.reply
    if (r) lines.push('', r)
    await notifyMembers(db, [w.memberId], {
      title: `${WISH_KIND_LABEL[w.kind]} „${w.title}“: ${WISH_STATUS_LABEL[status]}`.slice(0, 160),
      body: lines.join('\n'),
      link: `/portal/feedback#w${w.id}`,
    }, now)
    notified = true
  }
  return { changed: true, notified }
}

export async function deleteWish(db: Db, id: number) {
  const [res] = await db.delete(s.portalWish).where(eq(s.portalWish.id, id))
  if (!res.affectedRows) throw new ServiceError('Eintrag nicht gefunden.', 404)
  return { ok: true }
}

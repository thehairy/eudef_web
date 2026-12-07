/**
 * Benachrichtigungscenter: Glocke im Portal-Kopf, Seite /portal/benachrichtigungen.
 *
 * - Ankündigungen und Systemnachrichten schickt, wer „Benachrichtigungen versenden“ (notify.send) hat: an alle oder an
 *   eine Auswahl aus Laufbahnen, Dienstposten und Personen, Systemnachrichten auch an Inhaber bestimmter Berechtigungen
 *   (Vereinigung). Empfänger sind die passenden Mitglieder ohne Entlassung zum Zeitpunkt des Versands (je Person eine
 *   Zeile in `notification_receipt`); wer später dazukommt, sieht alte Ankündigungen nicht.
 * - Mit „Bestätigung nötig“ blendet das Portal die Nachricht über allem ein, bis die Person sie bestätigt.
 * - Die Willkommensnachricht ist eine Vorlage (Einstellung `notifications.welcome`). Sie geht an jede Person, die ihr
 *   Discord-Konto nach dem Einschalten bestätigt hat, beim ersten Öffnen des Portals; `{name}` wird zum Rufnamen.
 * - Automatische Systemnachrichten an einzelne Personen (z. B. Rangänderung, Urlaubsantrag) über `notifyMembers`.
 * - Jede Nachricht geht zusätzlich als Web-Push an die Geräte, auf denen die Empfänger Push eingeschaltet haben (push.ts).
 */
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, schema as s, sql } from '@eudef/db'
import { isPermissionKey } from '@eudef/domain'
import { z } from 'zod'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { enqueuePush } from './push.ts'

export const WELCOME_KEY = 'notifications.welcome'

/** Interner Pfad im Portal; externe Adressen gehören in den Text */
const Link = z.string().trim().max(255).refine(v => v === '' || /^\/portal(\/[\w\-/.?=&%#]*)?$/.test(v), 'Link muss mit /portal beginnen')

const Ids = z.array(z.number().int().positive()).max(500).default([])
/** Empfänger-Auswahl; null = an alle */
export const Audience = z.object({
  careerIds: Ids,
  postIds: Ids,
  memberIds: Ids,
  permissions: z.array(z.string().max(64)).max(100).default([]),
})
export type Audience = z.infer<typeof Audience>

export const SendInput = z.object({
  kind: z.enum(['announcement', 'system']),
  audience: Audience.nullable().default(null),
  title: z.string().trim().min(1, 'Titel fehlt').max(160),
  body: z.string().trim().min(1, 'Text fehlt').max(5000),
  link: Link.default(''),
  requiresAck: z.boolean().default(false),
})
export type SendInput = z.input<typeof SendInput>

export const WelcomeTemplate = z.object({
  enabled: z.boolean(),
  title: z.string().trim().min(1, 'Titel fehlt').max(160),
  body: z.string().trim().min(1, 'Text fehlt').max(5000),
  requiresAck: z.boolean(),
})
export type WelcomeTemplate = z.infer<typeof WelcomeTemplate>
type StoredWelcome = WelcomeTemplate & { since: string | null }

export const DEFAULT_WELCOME: WelcomeTemplate = {
  enabled: false,
  title: 'Willkommen im Einsatzportal',
  body: 'Hallo {name},\n\nschön, dass du dabei bist! Hier findest du Missionen, deine Dienstakte und alles Wichtige rund um EUDEF. Neue Nachrichten erscheinen oben rechts an der Glocke.',
  requiresAck: false,
}

type Kind = (typeof s.NOTIFICATION_KINDS)[number]

interface Deliver {
  kind: Kind
  title: string
  body: string
  link?: string | null
  requiresAck?: boolean
  broadcast?: boolean
  dedupeKey?: string | null
  createdById?: number | null
}

/** Legt die Nachricht an und stellt sie den Personen zu; mit `dedupeKey` höchstens einmal (dann bleibt die erste) */
async function deliver(db: Db, memberIds: readonly number[], msg: Deliver, now: Date): Promise<number | null> {
  const ids = [...new Set(memberIds)]
  if (!ids.length) return null
  const values = {
    kind: msg.kind,
    title: msg.title.slice(0, 160),
    body: msg.body,
    link: msg.link || null,
    requiresAck: msg.requiresAck ?? false,
    broadcast: msg.broadcast ?? false,
    dedupeKey: msg.dedupeKey ?? null,
    createdById: msg.createdById ?? null,
    createdAt: now,
  }
  let id: number
  try {
    const [res] = await db.insert(s.notification).values(values)
    id = res.insertId
  }
  catch (e) {
    // Gleicher dedupeKey (z. B. zwei gleichzeitige Aufrufe): schon zugestellt
    if (msg.dedupeKey && isDuplicate(e)) return null
    throw e
  }
  for (let i = 0; i < ids.length; i += 500) {
    await db.insert(s.notificationReceipt).values(ids.slice(i, i + 500).map(memberId => ({ notificationId: id, memberId })))
  }
  // Zusätzlich als Push auf die Geräte der Empfänger (Portal als App, server/lib/push.ts)
  await enqueuePush(db, id, ids, now)
  return id
}

function isDuplicate(e: unknown): boolean {
  for (let c: unknown = e, i = 0; c && i < 4; c = (c as { cause?: unknown }).cause, i++) {
    if ((c as { code?: string }).code === 'ER_DUP_ENTRY') return true
  }
  return false
}

/** Automatische Systemnachricht an einzelne Personen (Rangänderung, Urlaubsantrag …) */
export async function notifyMembers(db: Db, memberIds: readonly number[], msg: { title: string, body: string, link?: string, requiresAck?: boolean, dedupeKey?: string }, now = new Date()) {
  return deliver(db, memberIds, { kind: 'system', ...msg }, now)
}

/** Alle Mitglieder ohne Entlassung (keine Platzhalter-Akten) */
async function activeMemberIds(db: Db): Promise<number[]> {
  const rows = await db.select({ id: s.member.id }).from(s.member).where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn)))
  return rows.map(r => r.id)
}

/** Prüft die Auswahl: nicht leer, Berechtigungen nur bei Systemnachrichten und nur bekannte Schlüssel */
function checkAudience(kind: 'announcement' | 'system', a: Audience) {
  const size = a.careerIds.length + a.postIds.length + a.memberIds.length + a.permissions.length
  if (!size) throw new ServiceError('Bitte Empfänger auswählen oder „An alle“ wählen.')
  if (a.permissions.length && kind !== 'system') throw new ServiceError('Berechtigungen als Empfänger nur bei Systemnachrichten.')
  const unknown = a.permissions.filter(k => !isPermissionKey(k))
  if (unknown.length) throw new ServiceError(`Unbekannte Berechtigung: ${unknown.join(', ')}`)
}

/**
 * Empfänger einer Auswahl: aktive Mitglieder mit einer der Laufbahnen, einem der Dienstposten, eine der Personen oder
 * (wirksam) eine der Berechtigungen – Superuser haben alle, sonst über Laufbahn, Dienstposten oder direkte Vergabe.
 */
export async function resolveAudience(db: Db, audience: Audience | null): Promise<number[]> {
  const active = await activeMemberIds(db)
  if (!audience) return active
  const activeSet = new Set(active)
  const ids = new Set<number>(audience.memberIds)
  const careerIds = new Set(audience.careerIds)
  const postIds = new Set(audience.postIds)
  if (audience.permissions.length) {
    const grants = await db.select({ careerId: s.permissionGrant.careerId, postId: s.permissionGrant.postId, memberId: s.permissionGrant.memberId })
      .from(s.permissionGrant).innerJoin(s.permission, eq(s.permission.id, s.permissionGrant.permissionId))
      .where(inArray(s.permission.key, audience.permissions))
    for (const g of grants) {
      if (g.careerId) careerIds.add(g.careerId)
      else if (g.postId) postIds.add(g.postId)
      else if (g.memberId) ids.add(g.memberId)
    }
    for (const r of await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.isSuperuser, true))) ids.add(r.id)
  }
  if (careerIds.size) {
    for (const r of await db.select({ id: s.member.id }).from(s.member).where(inArray(s.member.careerId, [...careerIds]))) ids.add(r.id)
  }
  if (postIds.size) {
    for (const r of await db.select({ id: s.memberPost.memberId }).from(s.memberPost).where(inArray(s.memberPost.postId, [...postIds]))) ids.add(r.id)
  }
  return [...ids].filter(id => activeSet.has(id))
}

/** Auswahllisten für das Formular „Versenden“ */
export async function audienceOptions(db: Db) {
  const [careers, posts, members, permissions] = await Promise.all([
    db.select({ id: s.career.id, name: s.career.name }).from(s.career).orderBy(asc(s.career.sort), asc(s.career.name)),
    db.select({ id: s.post.id, name: s.post.name }).from(s.post).orderBy(asc(s.post.sort), asc(s.post.id)),
    db.select({ id: s.member.id, name: s.member.callsign }).from(s.member).where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn))).orderBy(asc(s.member.callsign)),
    db.select({ key: s.permission.key, name: s.permission.name }).from(s.permission).orderBy(asc(s.permission.name)),
  ])
  return { careers, posts, members, permissions: permissions.filter(p => isPermissionKey(p.key)) }
}
type Options = Awaited<ReturnType<typeof audienceOptions>>

/** Lesbare Empfänger-Angabe, z. B. „Laufbahn Mannschaft · Recht Missionen erstellen“ */
function audienceLabel(a: Audience | null, o: Options): string[] {
  if (!a) return ['Alle']
  const name = <T extends string | number>(list: { id?: number, key?: string, name: string }[], v: T) => list.find(x => (x.id ?? x.key) === v)?.name ?? '(gelöscht)'
  return [
    ...a.careerIds.map(id => `Laufbahn ${name(o.careers, id)}`),
    ...a.postIds.map(id => `Posten ${name(o.posts, id)}`),
    ...a.memberIds.map(id => name(o.members, id)),
    ...a.permissions.map(k => `Recht ${name(o.permissions, k)}`),
  ]
}

/* ------------------------------------------------------------------ Willkommensnachricht */

async function loadStoredWelcome(db: Db): Promise<StoredWelcome> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, WELCOME_KEY))
  const parsed = WelcomeTemplate.extend({ since: z.string().nullable().default(null) }).safeParse(row?.value)
  return parsed.success ? parsed.data : { ...DEFAULT_WELCOME, since: null }
}

export async function loadWelcome(db: Db) {
  const w = await loadStoredWelcome(db)
  return { enabled: w.enabled, title: w.title, body: w.body, requiresAck: w.requiresAck, since: w.since }
}

/** Speichern; beim Einschalten beginnt die Frist neu (wer sein Konto davor bestätigt hat, bekommt keine) */
export async function saveWelcome(db: Db, actor: Actor, input: WelcomeTemplate, now = new Date()) {
  const before = await loadStoredWelcome(db)
  const since = input.enabled ? (before.enabled && before.since ? before.since : now.toISOString()) : null
  const value: StoredWelcome = { ...input, since }
  await db.insert(s.setting).values({ key: WELCOME_KEY, value, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'notifications.welcome', entity: 'setting', entityId: WELCOME_KEY, data: { enabled: input.enabled } })
  return { since }
}

/** Willkommensnachricht einmal zustellen, wenn eingeschaltet und das Discord-Konto seitdem bestätigt wurde */
export async function deliverWelcome(db: Db, member: { id: number, callsign: string }, now = new Date()) {
  const w = await loadStoredWelcome(db)
  if (!w.enabled || !w.since) return null
  const [link] = await db.select({ at: s.externalIdentity.confirmedAt }).from(s.externalIdentity)
    .where(and(eq(s.externalIdentity.memberId, member.id), eq(s.externalIdentity.provider, 'discord'), isNotNull(s.externalIdentity.confirmedAt)))
  if (!link?.at || link.at < new Date(w.since)) return null
  const name = (t: string) => t.replaceAll('{name}', member.callsign)
  return deliver(db, [member.id], { kind: 'welcome', title: name(w.title), body: name(w.body), requiresAck: w.requiresAck, dedupeKey: `welcome:${member.id}` }, now)
}

/* ------------------------------------------------------------------ Posteingang */

/** Eigene Nachrichten, neueste zuerst; dazu Anzahl ungelesen und alle noch zu bestätigenden */
export async function loadInbox(db: Db, member: { id: number, callsign: string }, opts: { limit?: number, readOnly?: boolean } = {}, now = new Date()) {
  // Als Mitglied ansehen (08, readOnly): keine fällige Willkommensnachricht zustellen
  if (!opts.readOnly) await deliverWelcome(db, member, now)
  const base = and(eq(s.notificationReceipt.memberId, member.id), isNull(s.notification.withdrawnAt))
  const cols = {
    id: s.notification.id, kind: s.notification.kind, title: s.notification.title, body: s.notification.body, link: s.notification.link,
    requiresAck: s.notification.requiresAck, createdAt: s.notification.createdAt, by: s.member.callsign,
    readAt: s.notificationReceipt.readAt, ackAt: s.notificationReceipt.ackAt,
  }
  const from = () => db.select(cols).from(s.notificationReceipt)
    .innerJoin(s.notification, eq(s.notification.id, s.notificationReceipt.notificationId))
    .leftJoin(s.member, eq(s.member.id, s.notification.createdById))
  const [items, pending, [unread], [total]] = await Promise.all([
    from().where(base).orderBy(desc(s.notification.createdAt), desc(s.notification.id)).limit(opts.limit ?? 50),
    from().where(and(base, eq(s.notification.requiresAck, true), isNull(s.notificationReceipt.ackAt))).orderBy(s.notification.createdAt, s.notification.id),
    db.select({ n: count() }).from(s.notificationReceipt).innerJoin(s.notification, eq(s.notification.id, s.notificationReceipt.notificationId)).where(and(base, isNull(s.notificationReceipt.readAt))),
    db.select({ n: count() }).from(s.notificationReceipt).innerJoin(s.notification, eq(s.notification.id, s.notificationReceipt.notificationId)).where(base),
  ])
  const view = (r: (typeof items)[number]) => ({ ...r, by: r.by ?? null, createdAt: r.createdAt.toISOString(), readAt: r.readAt?.toISOString() ?? null, ackAt: r.ackAt?.toISOString() ?? null })
  return { items: items.map(view), pending: pending.map(view), unread: unread?.n ?? 0, total: total?.n ?? 0 }
}

/** Als gelesen markieren (ids leer = alle eigenen) */
export async function markRead(db: Db, memberId: number, ids: readonly number[], now = new Date()) {
  const where = [eq(s.notificationReceipt.memberId, memberId), isNull(s.notificationReceipt.readAt)]
  if (ids.length) where.push(inArray(s.notificationReceipt.notificationId, [...ids]))
  const [res] = await db.update(s.notificationReceipt).set({ readAt: now }).where(and(...where))
  return { marked: res.affectedRows }
}

/** Bestätigen („Gelesen und verstanden“); bestätigt heißt auch gelesen */
export async function acknowledge(db: Db, memberId: number, id: number, now = new Date()) {
  const [row] = await db.select({ readAt: s.notificationReceipt.readAt, ackAt: s.notificationReceipt.ackAt }).from(s.notificationReceipt)
    .innerJoin(s.notification, eq(s.notification.id, s.notificationReceipt.notificationId))
    .where(and(eq(s.notificationReceipt.memberId, memberId), eq(s.notificationReceipt.notificationId, id), isNull(s.notification.withdrawnAt)))
  if (!row) throw new ServiceError('Benachrichtigung nicht gefunden.', 404)
  if (!row.ackAt) {
    await db.update(s.notificationReceipt).set({ ackAt: now, readAt: row.readAt ?? now })
      .where(and(eq(s.notificationReceipt.memberId, memberId), eq(s.notificationReceipt.notificationId, id)))
  }
  return { ok: true }
}

/* ------------------------------------------------------------------ Versenden und Auswerten (notify.send) */

/** Ankündigung oder Systemnachricht an alle oder an eine Auswahl */
export async function sendMessage(db: Db, actor: Actor, raw: SendInput, now = new Date()) {
  const input = SendInput.parse(raw)
  if (input.audience) checkAudience(input.kind, input.audience)
  const ids = await resolveAudience(db, input.audience)
  const id = await deliver(db, ids, { ...input, broadcast: true, createdById: actor.id }, now)
  if (!id) throw new ServiceError('Keine Empfänger gefunden.', 409)
  if (input.audience) await db.update(s.notification).set({ audience: input.audience }).where(eq(s.notification.id, id))
  // Wer sendet, hat die eigene Nachricht gelesen und muss sie nicht noch bestätigen
  await db.update(s.notificationReceipt).set({ readAt: now, ackAt: input.requiresAck ? now : null })
    .where(and(eq(s.notificationReceipt.notificationId, id), eq(s.notificationReceipt.memberId, actor.id)))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'notification.send', entity: 'notification', entityId: String(id), data: { kind: input.kind, recipients: ids.length, requiresAck: input.requiresAck, audience: input.audience } })
  return { id, recipients: ids.length }
}

/** Wie viele Personen eine Auswahl erreicht (Vorschau im Formular) */
export async function previewAudience(db: Db, kind: 'announcement' | 'system', audience: Audience | null) {
  if (audience) checkAudience(kind, audience)
  return { recipients: (await resolveAudience(db, audience)).length }
}

/** Zurückziehen: verschwindet bei allen Empfängern, bleibt in der Liste der Absender mit Vermerk */
export async function withdraw(db: Db, actor: Actor, id: number, now = new Date()) {
  const [res] = await db.update(s.notification).set({ withdrawnAt: now }).where(and(eq(s.notification.id, id), eq(s.notification.broadcast, true), isNull(s.notification.withdrawnAt)))
  if (!res.affectedRows) throw new ServiceError('Nachricht nicht gefunden oder schon zurückgezogen.', 404)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'notification.withdraw', entity: 'notification', entityId: String(id), data: {} })
  return { ok: true }
}

/** Versendete Rundnachrichten mit Zählern, neueste zuerst */
export async function sentList(db: Db, limit = 100) {
  const rows = await db.select({
    id: s.notification.id, kind: s.notification.kind, title: s.notification.title, body: s.notification.body, link: s.notification.link,
    requiresAck: s.notification.requiresAck, createdAt: s.notification.createdAt, withdrawnAt: s.notification.withdrawnAt, by: s.member.callsign,
    audience: s.notification.audience,
    recipients: sql<number>`(SELECT COUNT(*) FROM notification_receipt r WHERE r.notification_id = ${s.notification.id})`.mapWith(Number),
    read: sql<number>`(SELECT COUNT(*) FROM notification_receipt r WHERE r.notification_id = ${s.notification.id} AND r.read_at IS NOT NULL)`.mapWith(Number),
    acked: sql<number>`(SELECT COUNT(*) FROM notification_receipt r WHERE r.notification_id = ${s.notification.id} AND r.ack_at IS NOT NULL)`.mapWith(Number),
  }).from(s.notification).leftJoin(s.member, eq(s.member.id, s.notification.createdById))
    .where(eq(s.notification.broadcast, true)).orderBy(desc(s.notification.createdAt), desc(s.notification.id)).limit(limit)
  const o = await audienceOptions(db)
  // Auch Entlassene mit Namen zeigen
  const memberIds = [...new Set(rows.flatMap(r => r.audience?.memberIds ?? []))]
  if (memberIds.length) o.members = await db.select({ id: s.member.id, name: s.member.callsign }).from(s.member).where(inArray(s.member.id, memberIds))
  return rows.map(({ audience, ...r }) => ({
    ...r, by: r.by ?? null, createdAt: r.createdAt.toISOString(), withdrawnAt: r.withdrawnAt?.toISOString() ?? null, to: audienceLabel(audience ?? null, o),
  }))
}

/** Wer hat noch nicht gelesen bzw. bestätigt (Rufnamen, alphabetisch) */
export async function outstanding(db: Db, id: number) {
  const [n] = await db.select({ requiresAck: s.notification.requiresAck, broadcast: s.notification.broadcast }).from(s.notification).where(eq(s.notification.id, id))
  if (!n?.broadcast) throw new ServiceError('Nachricht nicht gefunden.', 404)
  const rows = await db.select({ callsign: s.member.callsign, readAt: s.notificationReceipt.readAt, ackAt: s.notificationReceipt.ackAt })
    .from(s.notificationReceipt).innerJoin(s.member, eq(s.member.id, s.notificationReceipt.memberId))
    .where(eq(s.notificationReceipt.notificationId, id)).orderBy(s.member.callsign)
  return {
    unread: rows.filter(r => !r.readAt).map(r => r.callsign),
    unacked: n.requiresAck ? rows.filter(r => !r.ackAt).map(r => r.callsign) : [],
  }
}

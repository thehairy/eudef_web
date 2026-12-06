/**
 * Benachrichtigungscenter: Glocke im Portal-Kopf, Seite /portal/benachrichtigungen.
 *
 * - Ankündigungen und Systemnachrichten an alle schickt, wer „Benachrichtigungen versenden“ (notify.send) hat.
 *   Empfänger sind alle Mitglieder ohne Entlassung zum Zeitpunkt des Versands (je Person eine Zeile in
 *   `notification_receipt`); wer später dazukommt, sieht alte Ankündigungen nicht.
 * - Mit „Bestätigung nötig“ blendet das Portal die Nachricht über allem ein, bis die Person sie bestätigt.
 * - Die Willkommensnachricht ist eine Vorlage (Einstellung `notifications.welcome`). Sie geht an jede Person, die ihr
 *   Discord-Konto nach dem Einschalten bestätigt hat, beim ersten Öffnen des Portals; `{name}` wird zum Rufnamen.
 * - Automatische Systemnachrichten an einzelne Personen (z. B. Rangänderung, Urlaubsantrag) über `notifyMembers`.
 */
import { and, count, desc, eq, inArray, isNotNull, isNull, schema as s, sql } from '@eudef/db'
import { z } from 'zod'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

export const WELCOME_KEY = 'notifications.welcome'

/** Interner Pfad im Portal; externe Adressen gehören in den Text */
const Link = z.string().trim().max(255).refine(v => v === '' || /^\/portal(\/[\w\-/.?=&%#]*)?$/.test(v), 'Link muss mit /portal beginnen')

export const SendInput = z.object({
  kind: z.enum(['announcement', 'system']),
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
export async function loadInbox(db: Db, member: { id: number, callsign: string }, opts: { limit?: number } = {}, now = new Date()) {
  await deliverWelcome(db, member, now)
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

/** Ankündigung oder Systemnachricht an alle Mitglieder */
export async function sendToAll(db: Db, actor: Actor, raw: SendInput, now = new Date()) {
  const input = SendInput.parse(raw)
  const ids = await activeMemberIds(db)
  const id = await deliver(db, ids, { ...input, broadcast: true, createdById: actor.id }, now)
  if (!id) throw new ServiceError('Keine Empfänger gefunden.', 409)
  // Wer sendet, hat die eigene Nachricht gelesen und muss sie nicht noch bestätigen
  await db.update(s.notificationReceipt).set({ readAt: now, ackAt: input.requiresAck ? now : null })
    .where(and(eq(s.notificationReceipt.notificationId, id), eq(s.notificationReceipt.memberId, actor.id)))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'notification.send', entity: 'notification', entityId: String(id), data: { kind: input.kind, recipients: ids.length, requiresAck: input.requiresAck } })
  return { id, recipients: ids.length }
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
    recipients: sql<number>`(SELECT COUNT(*) FROM notification_receipt r WHERE r.notification_id = ${s.notification.id})`.mapWith(Number),
    read: sql<number>`(SELECT COUNT(*) FROM notification_receipt r WHERE r.notification_id = ${s.notification.id} AND r.read_at IS NOT NULL)`.mapWith(Number),
    acked: sql<number>`(SELECT COUNT(*) FROM notification_receipt r WHERE r.notification_id = ${s.notification.id} AND r.ack_at IS NOT NULL)`.mapWith(Number),
  }).from(s.notification).leftJoin(s.member, eq(s.member.id, s.notification.createdById))
    .where(eq(s.notification.broadcast, true)).orderBy(desc(s.notification.createdAt), desc(s.notification.id)).limit(limit)
  return rows.map(r => ({ ...r, by: r.by ?? null, createdAt: r.createdAt.toISOString(), withdrawnAt: r.withdrawnAt?.toISOString() ?? null }))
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

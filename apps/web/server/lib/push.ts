/**
 * Web-Push für das Portal als App (PWA): Benachrichtigungen aus der Glocke landen zusätzlich als Push auf den Geräten,
 * auf denen die Person im Konto „Push-Benachrichtigungen“ eingeschaltet hat (Android, Desktop, iPhone/iPad ab iOS 16.4,
 * dort nur als Web-App vom Home-Bildschirm).
 *
 * - Schlüsselpaar (VAPID) entsteht beim ersten Bedarf und liegt in der Einstellung `push.vapid`, der private Schlüssel
 *   verschlüsselt mit NUXT_SECRET_KEY (secret-box). Ohne NUXT_SECRET_KEY ist Push aus.
 * - Zustellung: `deliver` in notifications.ts legt je Benachrichtigung einen Auftrag `push.notify` in die Outbox, sofern
 *   ein Empfänger ein Abo hat. Der Job push:send verschickt ihn (Takt jede Minute, zusätzlich direkt nach dem Anlegen
 *   angestoßen, siehe server/plugins/push.ts).
 * - Abgelaufene Abos (Antwort 404/410) werden gelöscht, nach 5 Fehlern in Folge ebenfalls.
 */
import { createHash } from 'node:crypto'
import { and, asc, eq, inArray, isNull, lte, schema as s, sql } from '@eudef/db'
import { generateVAPIDKeys, sendNotification } from 'web-push'
import { z } from 'zod'
import { decryptSecret, encryptSecret, hasSecretKey } from './secret-box.ts'
import { ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

export const VAPID_KEY = 'push.vapid'
export const PUSH_KIND = 'push.notify'
const MAX_FAILURES = 5
const MAX_ATTEMPTS = 3
const STALE_MS = 24 * 3_600_000
/** So lange hält der Push-Dienst eine Nachricht für ein ausgeschaltetes Gerät */
const TTL_SECONDS = 3 * 24 * 3600

/**
 * Nur bekannte Push-Dienste: Der Server schickt an diese Adresse, also darf sie nicht ins interne Netz zeigen.
 * Chrome/Edge/Android (FCM), Firefox (Mozilla), Safari/iOS (Apple), ältere Edge (WNS).
 */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^([\w-]+\.)*push\.services\.mozilla\.com$/, /^([\w-]+\.)*push\.apple\.com$/, /^([\w-]+\.)*notify\.windows\.com$/]

export function isAllowedEndpoint(endpoint: string): boolean {
  let u: URL
  try {
    u = new URL(endpoint)
  }
  catch {
    return false
  }
  return u.protocol === 'https:' && !u.port && !u.username && !u.password && PUSH_HOSTS.some(re => re.test(u.hostname))
}

const B64Url = z.string().regex(/^[\w-]+=*$/, 'Ungültiger Schlüssel')
export const SubscriptionInput = z.object({
  endpoint: z.string().max(2000).refine(isAllowedEndpoint, 'Unbekannter Push-Dienst'),
  keys: z.object({ p256dh: B64Url.max(128), auth: B64Url.max(64) }),
  label: z.string().trim().max(80).default(''),
})
export type SubscriptionInput = z.input<typeof SubscriptionInput>

export const endpointHash = (endpoint: string) => createHash('sha256').update(endpoint).digest('hex')

/* ------------------------------------------------------------------ Schlüssel */

interface StoredVapid {
  publicKey: string
  /** secret-box-Wert des privaten Schlüssels */
  privateKey: string
}
export interface Vapid {
  publicKey: string
  privateKey: string
}

/**
 * Schlüsselpaar laden oder einmalig anlegen. null ohne NUXT_SECRET_KEY. Lässt sich der gespeicherte private Schlüssel
 * nicht mehr entschlüsseln (Schlüssel geändert), entsteht ein neues Paar und alle Abos verfallen: Die Geräte melden
 * sich beim nächsten Öffnen des Portals mit dem neuen Schlüssel neu an.
 */
export async function loadVapid(db: Db, secretKey: string): Promise<Vapid | null> {
  if (!hasSecretKey(secretKey)) return null
  const read = async () => {
    const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, VAPID_KEY))
    return row?.value as StoredVapid | undefined
  }
  const stored = await read()
  if (stored?.publicKey && stored.privateKey) {
    try {
      return { publicKey: stored.publicKey, privateKey: decryptSecret(secretKey, stored.privateKey) }
    }
    catch (e) {
      console.error(`[push] ${(e as Error).message} Neues Schlüsselpaar, bestehende Abos verfallen.`)
      await db.delete(s.setting).where(eq(s.setting.key, VAPID_KEY))
      await db.delete(s.pushSubscription)
    }
  }
  const keys = generateVAPIDKeys()
  const value: StoredVapid = { publicKey: keys.publicKey, privateKey: encryptSecret(secretKey, keys.privateKey) }
  // Zwei Prozesse gleichzeitig: Der erste gewinnt, der zweite liest dessen Paar
  await db.insert(s.setting).values({ key: VAPID_KEY, value }).onDuplicateKeyUpdate({ set: { key: sql`${s.setting.key}` } })
  const now = await read()
  if (!now) return null
  return now.publicKey === keys.publicKey ? keys : { publicKey: now.publicKey, privateKey: decryptSecret(secretKey, now.privateKey) }
}

/* ------------------------------------------------------------------ Abos */

/** Abo dieses Geräts speichern; gehört der Endpunkt schon jemand anderem (Gerät weitergegeben), wechselt er */
export async function subscribe(db: Db, memberId: number, raw: SubscriptionInput, now = new Date()) {
  const input = SubscriptionInput.parse(raw)
  const values = { memberId, endpoint: input.endpoint, endpointHash: endpointHash(input.endpoint), p256dh: input.keys.p256dh, auth: input.keys.auth, label: input.label, createdAt: now, failures: 0 }
  await db.insert(s.pushSubscription).values(values).onDuplicateKeyUpdate({
    set: { memberId, p256dh: values.p256dh, auth: values.auth, label: values.label, failures: 0 },
  })
  return { ok: true }
}

/** Abo eines Geräts löschen (nur eigene) */
export async function unsubscribe(db: Db, memberId: number, endpoint: string) {
  const [res] = await db.delete(s.pushSubscription).where(and(eq(s.pushSubscription.memberId, memberId), eq(s.pushSubscription.endpointHash, endpointHash(endpoint))))
  return { removed: res.affectedRows }
}

/** Eigene Geräte für die Liste im Konto */
export async function listSubscriptions(db: Db, memberId: number) {
  const rows = await db.select({ id: s.pushSubscription.id, label: s.pushSubscription.label, endpointHash: s.pushSubscription.endpointHash, createdAt: s.pushSubscription.createdAt, lastSuccessAt: s.pushSubscription.lastSuccessAt })
    .from(s.pushSubscription).where(eq(s.pushSubscription.memberId, memberId)).orderBy(asc(s.pushSubscription.createdAt))
  return rows.map(r => ({ ...r, createdAt: r.createdAt.toISOString(), lastSuccessAt: r.lastSuccessAt?.toISOString() ?? null }))
}

/** Ein Gerät aus der Liste entfernen (z. B. altes Handy) */
export async function removeSubscription(db: Db, memberId: number, id: number) {
  const [res] = await db.delete(s.pushSubscription).where(and(eq(s.pushSubscription.memberId, memberId), eq(s.pushSubscription.id, id)))
  if (!res.affectedRows) throw new ServiceError('Gerät nicht gefunden.', 404)
  return { removed: res.affectedRows }
}

/* ------------------------------------------------------------------ Zustellung */

export interface PushMessage {
  title: string
  body: string
  /** Pfad im Portal, der beim Tippen öffnet */
  url: string
  /** Gleiche Kennung ersetzt eine ältere Anzeige auf dem Gerät */
  tag: string
}

/** Inhalt für den Service Worker (public/sw.js). Kurz halten: Push-Dienste erlauben rund 4 KB. */
export function pushPayload(n: { id: number, title: string, body: string, link: string | null }): PushMessage {
  const body = n.body.replace(/\s+/g, ' ').trim()
  return {
    title: n.title.slice(0, 120),
    body: body.length > 240 ? `${body.slice(0, 239)}…` : body,
    url: n.link || '/portal/benachrichtigungen',
    tag: `n${n.id}`,
  }
}

/** Auftrag für den Job push:send, nur wenn ein Empfänger ein Abo hat */
export async function enqueuePush(db: Db, notificationId: number, memberIds: readonly number[], now = new Date()) {
  if (!memberIds.length) return false
  const ids = [...new Set(memberIds)]
  const withSub: number[] = []
  for (let i = 0; i < ids.length; i += 500) {
    const rows = await db.selectDistinct({ id: s.pushSubscription.memberId }).from(s.pushSubscription).where(inArray(s.pushSubscription.memberId, ids.slice(i, i + 500)))
    withSub.push(...rows.map(r => r.id))
  }
  if (!withSub.length) return false
  await db.insert(s.outbox).values({ kind: PUSH_KIND, payload: { notificationId, memberIds: withSub }, runAfter: now, createdAt: now })
  kick()
  return true
}

/* Anstoß direkt nach dem Anlegen, damit der Push nicht bis zum nächsten Takt wartet (gesetzt in server/plugins/push.ts) */
let kicker: (() => void) | null = null
let kickTimer: ReturnType<typeof setTimeout> | null = null
export function setPushKicker(fn: (() => void) | null) {
  kicker = fn
}
function kick() {
  if (!kicker || kickTimer) return
  // Kurz warten: `deliver` kann in einer Transaktion laufen, deren Zeilen erst danach sichtbar sind
  kickTimer = setTimeout(() => {
    kickTimer = null
    kicker?.()
  }, 1500)
  kickTimer.unref?.()
}

export interface SendResult {
  statusCode: number
}
export type PushSender = (sub: { endpoint: string, keys: { p256dh: string, auth: string } }, payload: string, vapid: Vapid & { subject: string }) => Promise<SendResult>

const webPushSender: PushSender = async (sub, payload, vapid) => {
  try {
    const res = await sendNotification(sub, payload, {
      TTL: TTL_SECONDS,
      urgency: 'high',
      timeout: 10_000,
      vapidDetails: { subject: vapid.subject, publicKey: vapid.publicKey, privateKey: vapid.privateKey },
    })
    return { statusCode: res.statusCode }
  }
  catch (e) {
    const code = (e as { statusCode?: number }).statusCode
    if (typeof code === 'number') return { statusCode: code }
    throw e
  }
}

/** VAPID verlangt eine Kontaktadresse; Apple lehnt localhost ab, daher ohne Website-Adresse ein neutraler Platzhalter */
export function vapidSubject(siteUrl: string): string {
  try {
    const u = new URL(siteUrl)
    if (u.protocol === 'https:' && u.hostname !== 'localhost') return u.origin
  }
  catch { /* leer */ }
  return 'mailto:push@example.invalid'
}

type Sub = typeof s.pushSubscription.$inferSelect

/** An alle Abos der Personen schicken; Abos pflegen (Erfolg, Fehler, abgelaufen). Ergebnis: zugestellt, gelöscht, Fehler */
async function sendToSubs(db: Db, subs: Sub[], payload: string, vapid: Vapid & { subject: string }, send: PushSender, now: Date) {
  let sent = 0
  let removed = 0
  let errors = 0
  const queue = [...subs]
  const worker = async () => {
    for (let sub = queue.shift(); sub; sub = queue.shift()) {
      let status = 0
      try {
        status = (await send({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, vapid)).statusCode
      }
      catch (e) {
        console.warn(`[push] Abo ${sub.id}: ${(e as Error).message}`)
      }
      if (status >= 200 && status < 300) {
        sent++
        await db.update(s.pushSubscription).set({ lastSuccessAt: now, failures: 0 }).where(eq(s.pushSubscription.id, sub.id))
      }
      else if (status === 404 || status === 410 || sub.failures + 1 >= MAX_FAILURES) {
        removed++
        await db.delete(s.pushSubscription).where(eq(s.pushSubscription.id, sub.id))
      }
      else {
        errors++
        await db.update(s.pushSubscription).set({ failures: sub.failures + 1 }).where(eq(s.pushSubscription.id, sub.id))
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(8, queue.length) }, worker))
  return { sent, removed, errors }
}

export interface PushContext {
  secretKey: string
  siteUrl: string
  send?: PushSender
}

/** Job push:send: offene Aufträge abarbeiten. Zurückgezogene Nachrichten und bereits gelesene Empfänger fallen weg. */
export async function processPushQueue(db: Db, ctx: PushContext, now = new Date()) {
  const rows = await db.select().from(s.outbox)
    .where(and(eq(s.outbox.status, 'pending'), eq(s.outbox.kind, PUSH_KIND), lte(s.outbox.runAfter, now)))
    .orderBy(asc(s.outbox.id)).limit(20)
  const total = { jobs: rows.length, sent: 0, removed: 0, errors: 0 }
  if (!rows.length) return total
  const keys = await loadVapid(db, ctx.secretKey)
  const finish = (id: number, status: 'done' | 'failed', why: string | null = null) =>
    db.update(s.outbox).set({ status, processedAt: now, lastError: why }).where(eq(s.outbox.id, id))
  for (const row of rows) {
    if (!keys) {
      await finish(row.id, 'failed', 'NUXT_SECRET_KEY fehlt')
      continue
    }
    const { notificationId, memberIds } = row.payload as { notificationId: number, memberIds: number[] }
    const [n] = await db.select({ id: s.notification.id, title: s.notification.title, body: s.notification.body, link: s.notification.link })
      .from(s.notification).where(and(eq(s.notification.id, notificationId), isNull(s.notification.withdrawnAt)))
    // Wer die Nachricht im Portal schon gelesen hat (z. B. Absender), braucht keinen Push
    const unread = n && memberIds.length
      ? (await db.select({ id: s.notificationReceipt.memberId }).from(s.notificationReceipt)
          .where(and(eq(s.notificationReceipt.notificationId, notificationId), inArray(s.notificationReceipt.memberId, memberIds), isNull(s.notificationReceipt.readAt)))).map(r => r.id)
      : []
    if (!n || !unread.length) {
      await finish(row.id, 'done')
      continue
    }
    const subs = await db.select().from(s.pushSubscription).where(inArray(s.pushSubscription.memberId, unread))
    try {
      const res = await sendToSubs(db, subs, JSON.stringify(pushPayload(n)), { ...keys, subject: vapidSubject(ctx.siteUrl) }, ctx.send ?? webPushSender, now)
      total.sent += res.sent
      total.removed += res.removed
      total.errors += res.errors
      await finish(row.id, 'done', res.errors ? `${res.errors} Geräte nicht erreicht` : null)
    }
    catch (e) {
      const attempts = row.attempts + 1
      const giveUp = attempts >= MAX_ATTEMPTS || now.getTime() - row.createdAt.getTime() > STALE_MS
      await db.update(s.outbox).set({
        status: giveUp ? 'failed' : 'pending', attempts, lastError: (e as Error).message.slice(0, 500),
        runAfter: new Date(now.getTime() + 2 ** attempts * 60_000), processedAt: giveUp ? now : null,
      }).where(eq(s.outbox.id, row.id))
    }
  }
  return total
}

/** „Test senden“ im Konto: sofort an alle eigenen Geräte */
export async function sendTestPush(db: Db, memberId: number, ctx: PushContext, now = new Date()) {
  const keys = await loadVapid(db, ctx.secretKey)
  if (!keys) throw new ServiceError('Push ist auf diesem Server nicht eingerichtet (NUXT_SECRET_KEY fehlt).', 503)
  const subs = await db.select().from(s.pushSubscription).where(eq(s.pushSubscription.memberId, memberId))
  if (!subs.length) throw new ServiceError('Auf keinem Gerät eingeschaltet.', 409)
  const payload: PushMessage = { title: 'EUDEF Einsatzportal', body: 'Test: Push-Benachrichtigungen kommen auf diesem Gerät an.', url: '/portal/konto', tag: 'test' }
  return sendToSubs(db, subs, JSON.stringify(payload), { ...keys, subject: vapidSubject(ctx.siteUrl) }, ctx.send ?? webPushSender, now)
}

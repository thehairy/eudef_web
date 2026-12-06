/**
 * TeamSpeak-Identität verknüpfen (AN-05): Die Person ist auf dem TeamSpeak, wählt sich im Konto aus der Liste der
 * Online-Clients aus, bekommt per TS-Privatnachricht einen 6-stelligen Code und gibt ihn im Portal ein.
 * Erst dann steht die UID bestätigt in `external_identity` (provider 'teamspeak'). So kann niemand die Identität
 * eines anderen übernehmen, und niemand muss seine UID abtippen.
 */
import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { and, eq, inArray, ne, schema as s } from '@eudef/db'
import { ServiceError } from '../member-admin.ts'
import type { Db } from '../people.ts'
import { loadTsConfig, missingConnection, TS_PRESENCE_KEY, type TsConfig, type TsEnvDefaults } from './config.ts'
import { type Connector, openSession, type TsClientOnline } from './session.ts'
import type { PresenceSnapshot } from './sync.ts'

export const CODE_TTL_MS = 10 * 60_000
export const CODE_RESEND_MS = 60_000
export const MAX_ATTEMPTS = 5

const hash = (code: string) => createHash('sha256').update(code).digest('hex')

async function readyConfig(db: Db, env: TsEnvDefaults): Promise<TsConfig> {
  const cfg = await loadTsConfig(db, env)
  if (!cfg.enabled) throw new ServiceError('Die TeamSpeak-Anbindung ist ausgeschaltet.', 409)
  if (missingConnection(cfg)) throw new ServiceError('Die TeamSpeak-Anbindung ist noch nicht eingerichtet.', 409)
  return cfg
}

async function withSession<T>(cfg: TsConfig, connect: Connector, fn: (clients: TsClientOnline[], send: (clid: number, text: string) => Promise<void>) => Promise<T>): Promise<T> {
  let session
  try {
    session = await connect(cfg)
  }
  catch (e) {
    console.error('[teamspeak] Verbindung fehlgeschlagen:', e)
    throw new ServiceError('TeamSpeak ist gerade nicht erreichbar. Versuch es gleich noch einmal.', 503)
  }
  try {
    return await fn(await session.clients(), session.sendText)
  }
  finally {
    session.close()
  }
}

/** Kontoseite: Stand der eigenen Verknüpfung */
export async function myTeamspeak(db: Db, env: TsEnvDefaults, memberId: number, now = new Date()) {
  const cfg = await loadTsConfig(db, env)
  const [link] = await db.select().from(s.externalIdentity)
    .where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'teamspeak')))
  const [pending] = await db.select().from(s.tsVerification).where(eq(s.tsVerification.memberId, memberId))
  const state = link ? (await db.select().from(s.tsClient).where(eq(s.tsClient.uid, link.externalId)))[0] : undefined
  return {
    available: cfg.enabled && !missingConnection(cfg),
    link: link && { nickname: link.displayName, uid: link.externalId, since: link.linkedAt, confirmed: Boolean(link.confirmedAt), syncedAt: state?.appliedAt ?? null, syncError: state?.lastError ?? null },
    pending: pending && pending.expiresAt > now ? { nickname: pending.nickname, expiresAt: pending.expiresAt } : null,
  }
}

/** Wer ist gerade auf dem TeamSpeak? Nur Name und Channel, für die Auswahl „Das bin ich“ */
export async function onlineForLinking(db: Db, env: TsEnvDefaults, memberId: number, connect: Connector = openSession) {
  const cfg = await readyConfig(db, env)
  return withSession(cfg, connect, async (clients) => {
    const taken = new Set((await db.select({ uid: s.externalIdentity.externalId }).from(s.externalIdentity)
      .where(and(eq(s.externalIdentity.provider, 'teamspeak'), ne(s.externalIdentity.memberId, memberId), inArray(s.externalIdentity.externalId, clients.map(c => c.uid).concat('')))))
      .map(r => r.uid))
    const [snap] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, TS_PRESENCE_KEY))
    const channelName = new Map(((snap?.value as PresenceSnapshot | undefined)?.channels ?? []).map(c => [c.id, c.name]))
    return clients
      .filter(c => !taken.has(c.uid))
      .map(c => ({ clid: c.clid, nickname: c.nickname, channel: channelName.get(c.cid) ?? '' }))
      .sort((a, b) => a.nickname.localeCompare(b.nickname, 'de'))
  })
}

/** Code an den gewählten TS-Client schicken */
export async function sendLinkCode(db: Db, env: TsEnvDefaults, memberId: number, clid: number, now = new Date(), connect: Connector = openSession) {
  const cfg = await readyConfig(db, env)
  const [prev] = await db.select().from(s.tsVerification).where(eq(s.tsVerification.memberId, memberId))
  if (prev && now.getTime() - prev.createdAt.getTime() < CODE_RESEND_MS) {
    throw new ServiceError('Bitte warte eine Minute, bevor du einen neuen Code anforderst.', 429)
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const client = await withSession(cfg, connect, async (clients, send) => {
    const c = clients.find(x => x.clid === clid)
    if (!c) throw new ServiceError('Dieser Client ist nicht mehr auf dem TeamSpeak. Lade die Liste neu.', 404)
    const [other] = await db.select({ memberId: s.externalIdentity.memberId }).from(s.externalIdentity)
      .where(and(eq(s.externalIdentity.provider, 'teamspeak'), eq(s.externalIdentity.externalId, c.uid)))
    if (other && other.memberId !== memberId) throw new ServiceError('Diese TeamSpeak-Identität ist schon mit einer anderen Akte verknüpft.', 409)
    await send(c.clid, `EUDEF-Portal: Dein Bestätigungscode lautet ${code}. Gib ihn im Portal unter Konto ein. Er gilt 10 Minuten. Wenn du das nicht angefordert hast, ignoriere die Nachricht.`)
    return c
  })
  const values = { uid: client.uid, cldbid: client.cldbid, nickname: client.nickname.slice(0, 128), codeHash: hash(code), attempts: 0, createdAt: now, expiresAt: new Date(now.getTime() + CODE_TTL_MS) }
  await db.insert(s.tsVerification).values({ memberId, ...values }).onDuplicateKeyUpdate({ set: values })
  return { nickname: client.nickname, expiresAt: values.expiresAt }
}

/** Code prüfen und Identität bestätigt speichern */
export async function confirmLinkCode(db: Db, memberId: number, code: string, now = new Date()) {
  const [v] = await db.select().from(s.tsVerification).where(eq(s.tsVerification.memberId, memberId))
  if (!v || v.expiresAt <= now) throw new ServiceError('Kein gültiger Code angefordert oder der Code ist abgelaufen. Fordere einen neuen an.', 410)
  if (v.attempts >= MAX_ATTEMPTS) throw new ServiceError('Zu viele Fehlversuche. Fordere einen neuen Code an.', 429)
  const ok = timingSafeEqual(Buffer.from(hash(code.trim())), Buffer.from(v.codeHash))
  if (!ok) {
    await db.update(s.tsVerification).set({ attempts: v.attempts + 1 }).where(eq(s.tsVerification.memberId, memberId))
    throw new ServiceError(`Der Code stimmt nicht. Noch ${MAX_ATTEMPTS - v.attempts - 1} Versuche.`, 400)
  }
  return db.transaction(async (tx) => {
    const [other] = await tx.select({ memberId: s.externalIdentity.memberId }).from(s.externalIdentity)
      .where(and(eq(s.externalIdentity.provider, 'teamspeak'), eq(s.externalIdentity.externalId, v.uid)))
    if (other && other.memberId !== memberId) throw new ServiceError('Diese TeamSpeak-Identität ist schon mit einer anderen Akte verknüpft.', 409)
    const [old] = await tx.select({ uid: s.externalIdentity.externalId }).from(s.externalIdentity)
      .where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'teamspeak')))
    await tx.delete(s.externalIdentity).where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'teamspeak')))
    await tx.insert(s.externalIdentity).values({ memberId, provider: 'teamspeak', externalId: v.uid, displayName: v.nickname, via: 'Code per TeamSpeak', linkedAt: now, confirmedAt: now })
    // Sync-Zustand anlegen: Die Datenbank-ID kennen wir schon, der nächste Abgleich setzt die Gruppen
    await tx.insert(s.tsClient).values({ uid: v.uid, cldbid: v.cldbid, applied: [] }).onDuplicateKeyUpdate({ set: { cldbid: v.cldbid } })
    await tx.delete(s.tsVerification).where(eq(s.tsVerification.memberId, memberId))
    await tx.insert(s.auditLog).values({ actorId: memberId, action: 'teamspeak.link', entity: 'member', entityId: String(memberId), data: { nickname: v.nickname, replaced: old && old.uid !== v.uid } })
    return { nickname: v.nickname }
  })
}

/**
 * Verknüpfung lösen (selbst oder durch „TeamSpeak verwalten“). Die Gruppen entzieht der nächste Abgleich,
 * weil die Zeile in `ts_client` dann keiner Akte mehr gehört.
 */
export async function unlinkTeamspeak(db: Db, actorId: number, memberId: number) {
  const [link] = await db.select().from(s.externalIdentity)
    .where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'teamspeak')))
  await db.delete(s.tsVerification).where(eq(s.tsVerification.memberId, memberId))
  if (!link) return { removed: false }
  await db.delete(s.externalIdentity).where(eq(s.externalIdentity.id, link.id))
  await db.insert(s.auditLog).values({ actorId, action: 'teamspeak.unlink', entity: 'member', entityId: String(memberId), data: { nickname: link.displayName } })
  return { removed: true }
}

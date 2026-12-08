/**
 * Entwicklerportal › 06 Datenbank, Stufe 3: Verbindungen. Neben der Portal-Datenbank die Arma-3-Datenbank (eigene
 * Datenbank auf demselben Datenbank-Server). Zugangsdaten stehen nicht in der Umgebung (auf dem Webhosting lassen sich
 * keine Secrets setzen), sondern im Portal: setting `dev.dbConnections`, Passwörter verschlüsselt mit NUXT_SECRET_KEY.
 * Optional ein eigener Lese-Benutzer für die Portal-Datenbank (sonst READ-ONLY-Transaktion mit dem Portal-Benutzer).
 * NUXT_DATABASE_RO_URL geht, falls gesetzt, weiter vor. Ändern dürfen nur Personen auf der Schreib-Freigabeliste.
 *
 * Dieses Modul hängt nicht von db-console/db-write ab (die importieren es), damit es keinen Kreis gibt.
 */
import { createDb, eq, schema as s } from '@eudef/db'
import { z } from 'zod'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { encryptSecret, hasSecretKey, tryDecryptSecret } from './secret-box.ts'

export const DB_CONNECTION_KEYS = ['portal', 'arma'] as const
export type DbConnectionKey = (typeof DB_CONNECTION_KEYS)[number]
export const DB_CONNECTION_LABEL: Record<DbConnectionKey, string> = { portal: 'Portal', arma: 'Arma 3' }
export const DbConnectionParam = z.enum(DB_CONNECTION_KEYS).catch('portal')

/* ---------- Freigabeliste (hier, weil Verbindungen und Schreiben sie brauchen) ---------- */

const WRITERS_KEY = 'dev.dbWriters'
export const dbWritersKey = WRITERS_KEY

export async function loadWriterIds(db: Db): Promise<number[]> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, WRITERS_KEY))
  const v = row?.value as { ids?: unknown } | null | undefined
  return Array.isArray(v?.ids) ? v.ids.filter((n): n is number => Number.isInteger(n)) : []
}

/* ---------- Gespeicherte Verbindungen ---------- */

const CONFIG_KEY = 'dev.dbConnections'

interface StoredArma { host: string, port: number, database: string, user: string, passBox: string }
interface StoredConfig { arma?: StoredArma, portalRo?: { user: string, passBox: string } }

async function loadConfig(db: Db): Promise<StoredConfig> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, CONFIG_KEY))
  return (row?.value ?? {}) as StoredConfig
}

export interface EnvUrls { url: string, roUrl: string }

/** Host und Port der Portal-Datenbank (Vorgabe für die Arma-Datenbank: gleicher Server) */
function portalServer(env: EnvUrls): { host: string, port: number } {
  try {
    const u = new URL(env.url)
    return { host: u.hostname, port: Number(u.port || 3306) }
  }
  catch {
    return { host: '127.0.0.1', port: 3306 }
  }
}

/** Verbindungs-URL auf Basis der Portal-URL (gleiche Optionen wie allowPublicKeyRetrieval), andere Zugangsdaten */
function buildUrl(env: EnvUrls, c: { host?: string, port?: number, database?: string, user: string, password: string }): string {
  const u = new URL(env.url)
  u.username = encodeURIComponent(c.user)
  u.password = encodeURIComponent(c.password)
  if (c.host) u.hostname = c.host
  if (c.port) u.port = String(c.port)
  if (c.database) u.pathname = `/${encodeURIComponent(c.database)}`
  return u.toString()
}

export interface ConnectionUrls {
  key: DbConnectionKey
  readUrl: string
  writeUrl: string
  /** ro-user = eigener Lese-Benutzer; read-only-tx = schreibfähiger Benutzer in einer READ-ONLY-Transaktion */
  mode: 'ro-user' | 'read-only-tx'
}

/** URLs einer Verbindung; null = nicht eingerichtet (Arma) oder Passwort nicht lesbar */
export async function connectionUrls(db: Db, key: DbConnectionKey, env: EnvUrls, secretKey: string): Promise<ConnectionUrls | null> {
  const cfg = await loadConfig(db)
  if (key === 'portal') {
    if (env.roUrl) return { key, readUrl: env.roUrl, writeUrl: env.url, mode: 'ro-user' }
    const pw = cfg.portalRo ? tryDecryptSecret(secretKey, cfg.portalRo.passBox, 'Lese-Benutzer Portal') : ''
    if (cfg.portalRo && pw) return { key, readUrl: buildUrl(env, { user: cfg.portalRo.user, password: pw }), writeUrl: env.url, mode: 'ro-user' }
    return { key, readUrl: env.url, writeUrl: env.url, mode: 'read-only-tx' }
  }
  const a = cfg.arma
  if (!a) return null
  const pw = tryDecryptSecret(secretKey, a.passBox, 'Arma-Datenbank')
  if (!pw) return null
  const url = buildUrl(env, { host: a.host, port: a.port, database: a.database, user: a.user, password: pw })
  return { key, readUrl: url, writeUrl: url, mode: 'read-only-tx' }
}

/** Für die Seite (ohne Passwörter) */
export async function loadConnectionsView(db: Db, actor: Actor, env: EnvUrls, secretKey: string) {
  const cfg = await loadConfig(db)
  const server = portalServer(env)
  const writers = await loadWriterIds(db)
  return {
    canEdit: writers.includes(actor.id),
    canStore: hasSecretKey(secretKey),
    portalRo: {
      source: env.roUrl ? 'env' as const : cfg.portalRo ? 'portal' as const : null,
      user: cfg.portalRo?.user ?? '',
      broken: !!cfg.portalRo && !tryDecryptSecret(secretKey, cfg.portalRo.passBox, 'Lese-Benutzer Portal'),
    },
    arma: {
      configured: !!cfg.arma,
      host: cfg.arma?.host ?? server.host,
      port: cfg.arma?.port ?? server.port,
      database: cfg.arma?.database ?? '',
      user: cfg.arma?.user ?? '',
      broken: !!cfg.arma && !tryDecryptSecret(secretKey, cfg.arma.passBox, 'Arma-Datenbank'),
    },
    defaults: server,
  }
}

const name = z.string().trim().min(1).max(64).regex(/^[\w$.-]+$/, 'Nur Buchstaben, Ziffern, _ $ . -')
export const DbConnectionsInput = z.union([
  z.object({ target: z.enum(['arma', 'portalRo']), remove: z.literal(true) }),
  z.object({
    target: z.literal('arma'),
    host: z.string().trim().min(1).max(255).regex(/^[\w.:-]+$/, 'Ungültiger Server'),
    port: z.number().int().min(1).max(65_535),
    database: name,
    user: name,
    /** leer = bisheriges Passwort behalten */
    password: z.string().max(255).default(''),
  }),
  z.object({ target: z.literal('portalRo'), user: name, password: z.string().max(255).default('') }),
])

/** Verbindung prüfen: anmelden, Version und Zahl der Tabellen lesen */
export async function testConnection(url: string): Promise<{ version: string, tables: number }> {
  const { pool } = createDb({ url, connectionLimit: 1 })
  try {
    const [rows] = await pool.query('SELECT VERSION() AS v, (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()) AS n') as unknown as [{ v: string, n: number }[]]
    return { version: String(rows[0]?.v ?? '?'), tables: Number(rows[0]?.n ?? 0) }
  }
  catch (e) {
    const msg = String((e as { sqlMessage?: string, message?: string }).sqlMessage ?? (e as Error).message ?? e)
    throw new ServiceError(`Verbindung klappt nicht: ${msg.replace(/'[^']*'@'[^']*'/g, '<Benutzer>').slice(0, 300)}`, 400)
  }
  finally {
    await pool.end().catch(() => {})
  }
}

/** Speichern nach erfolgreichem Test; Passwort leer = bisheriges behalten */
export async function saveConnection(db: Db, actor: Actor, env: EnvUrls, secretKey: string, input: z.infer<typeof DbConnectionsInput>) {
  if (!(await loadWriterIds(db)).includes(actor.id)) throw new ServiceError('Verbindungen ändern nur Personen, die schreiben dürfen.', 403)
  const cfg = await loadConfig(db)
  const next: StoredConfig = { ...cfg }
  let tested: { version: string, tables: number } | null = null
  if ('remove' in input) {
    delete next[input.target]
  }
  else {
    if (!hasSecretKey(secretKey)) throw new ServiceError('NUXT_SECRET_KEY fehlt auf dem Server, deshalb lässt sich kein Passwort speichern.', 400)
    const old = input.target === 'arma' ? cfg.arma : cfg.portalRo
    const password = input.password || (old && old.user === input.user ? tryDecryptSecret(secretKey, old.passBox, 'Verbindung') : '')
    if (!password) throw new ServiceError('Bitte das Passwort angeben.', 400)
    if (input.target === 'arma') {
      tested = await testConnection(buildUrl(env, { host: input.host, port: input.port, database: input.database, user: input.user, password }))
      next.arma = { host: input.host, port: input.port, database: input.database, user: input.user, passBox: encryptSecret(secretKey, password) }
    }
    else {
      tested = await testConnection(buildUrl(env, { user: input.user, password }))
      next.portalRo = { user: input.user, passBox: encryptSecret(secretKey, password) }
    }
  }
  await db.insert(s.setting).values({ key: CONFIG_KEY, value: next, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value: next, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'db.connection', entity: 'setting', entityId: CONFIG_KEY, data: { target: input.target, removed: 'remove' in input } })
  return { tested }
}

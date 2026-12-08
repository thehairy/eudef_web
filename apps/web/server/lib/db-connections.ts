/**
 * Entwicklerportal › 06 Datenbank, Stufe 3: Verbindungen. Neben der Portal-Datenbank beliebig viele weitere
 * MySQL/MariaDB-Datenbanken (z. B. Arma 3), je mit Name und festem Schlüssel (?c=<schlüssel>, steht auch im Protokoll).
 * Zugangsdaten stehen nicht in der Umgebung (auf dem Webhosting lassen sich keine Secrets setzen), sondern im Portal:
 * setting `dev.dbConnections` (Liste `connections`), Passwörter verschlüsselt mit NUXT_SECRET_KEY. Die frühere einzelne
 * Arma-Verbindung (Feld `arma`) gilt als Verbindung „Arma 3“ mit Schlüssel `arma` und wandert beim nächsten Speichern
 * in die Liste.
 * Optional ein eigener Lese-Benutzer für die Portal-Datenbank (sonst READ-ONLY-Transaktion mit dem Portal-Benutzer).
 * NUXT_DATABASE_RO_URL geht, falls gesetzt, weiter vor. Ändern dürfen nur Personen auf der Schreib-Freigabeliste.
 *
 * Dieses Modul hängt nicht von db-console/db-write ab (die importieren es), damit es keinen Kreis gibt.
 */
import { createDb, eq, schema as s } from '@eudef/db'
import { DB_CONNECTION_KEY, DB_MAX_CONNECTIONS, dbConnectionKeyFor } from '@eudef/domain'
import { z } from 'zod'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { encryptSecret, hasSecretKey, tryDecryptSecret } from './secret-box.ts'

/** 'portal' oder der Schlüssel einer weiteren Verbindung */
export type DbConnectionKey = string
export const PORTAL_KEY = 'portal'
export const PORTAL_LABEL = 'Portal'
/** ?c= aus der Adresse; Unbekanntes landet beim Portal, eine gelöschte Verbindung meldet useReadTarget */
export const DbConnectionParam = z.string().regex(DB_CONNECTION_KEY).catch(PORTAL_KEY)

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

interface StoredServer { host: string, port: number, database: string, user: string, passBox: string }
interface StoredExternal extends StoredServer { key: string, label: string }
interface StoredConfig {
  connections?: StoredExternal[]
  /** alt (eine Arma-Verbindung), wird beim nächsten Speichern zu connections[] mit Schlüssel „arma“ */
  arma?: StoredServer
  portalRo?: { user: string, passBox: string }
}

async function loadConfig(db: Db): Promise<StoredConfig> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, CONFIG_KEY))
  return (row?.value ?? {}) as StoredConfig
}

/** Weitere Verbindungen in gespeicherter Reihenfolge (die alte Arma-Verbindung vorne) */
function externalsOf(cfg: StoredConfig): StoredExternal[] {
  const list = Array.isArray(cfg.connections) ? cfg.connections.filter(c => c && typeof c.key === 'string' && DB_CONNECTION_KEY.test(c.key) && c.key !== PORTAL_KEY) : []
  if (cfg.arma && !list.some(c => c.key === 'arma')) list.unshift({ key: 'arma', label: 'Arma 3', ...cfg.arma })
  return list
}

export interface DbConnectionRef { key: DbConnectionKey, label: string }

/** Alle Verbindungen für Umschalter und Protokoll: Portal zuerst */
export async function listConnections(db: Db): Promise<DbConnectionRef[]> {
  return [{ key: PORTAL_KEY, label: PORTAL_LABEL }, ...externalsOf(await loadConfig(db)).map(c => ({ key: c.key, label: c.label }))]
}

export interface EnvUrls { url: string, roUrl: string }

/** Host und Port der Portal-Datenbank (Vorgabe für weitere Datenbanken: gleicher Server) */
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
  label: string
  readUrl: string
  writeUrl: string
  /** ro-user = eigener Lese-Benutzer; read-only-tx = schreibfähiger Benutzer in einer READ-ONLY-Transaktion */
  mode: 'ro-user' | 'read-only-tx'
}

/** URLs einer Verbindung; null = nicht (mehr) eingerichtet oder Passwort nicht lesbar */
export async function connectionUrls(db: Db, key: DbConnectionKey, env: EnvUrls, secretKey: string): Promise<ConnectionUrls | null> {
  const cfg = await loadConfig(db)
  if (key === PORTAL_KEY) {
    const label = PORTAL_LABEL
    if (env.roUrl) return { key, label, readUrl: env.roUrl, writeUrl: env.url, mode: 'ro-user' }
    const pw = cfg.portalRo ? tryDecryptSecret(secretKey, cfg.portalRo.passBox, 'Lese-Benutzer Portal') : ''
    if (cfg.portalRo && pw) return { key, label, readUrl: buildUrl(env, { user: cfg.portalRo.user, password: pw }), writeUrl: env.url, mode: 'ro-user' }
    return { key, label, readUrl: env.url, writeUrl: env.url, mode: 'read-only-tx' }
  }
  const c = externalsOf(cfg).find(x => x.key === key)
  if (!c) return null
  const pw = tryDecryptSecret(secretKey, c.passBox, `Datenbank ${c.label}`)
  if (!pw) return null
  const url = buildUrl(env, { host: c.host, port: c.port, database: c.database, user: c.user, password: pw })
  return { key, label: c.label, readUrl: url, writeUrl: url, mode: 'read-only-tx' }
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
    connections: externalsOf(cfg).map(c => ({
      key: c.key,
      label: c.label,
      host: c.host,
      port: c.port,
      database: c.database,
      user: c.user,
      broken: !tryDecryptSecret(secretKey, c.passBox, `Datenbank ${c.label}`),
    })),
    max: DB_MAX_CONNECTIONS,
    defaults: server,
  }
}

const name = z.string().trim().min(1).max(64).regex(/^[\w$.-]+$/, 'Nur Buchstaben, Ziffern, _ $ . -')
const connKey = z.string().regex(DB_CONNECTION_KEY)
export const DbConnectionsInput = z.union([
  z.object({ target: z.literal('portalRo'), remove: z.literal(true) }),
  z.object({ target: z.literal('external'), key: connKey, remove: z.literal(true) }),
  z.object({
    target: z.literal('external'),
    /** fehlt = neue Verbindung; der Schlüssel entsteht aus dem Namen und bleibt danach fest */
    key: connKey.optional(),
    label: z.string().trim().min(1, 'Bitte einen Namen angeben.').max(40),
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

/**
 * Speichern nach erfolgreichem Test (Passwort leer = bisheriges behalten) oder entfernen. Gibt den Schlüssel der
 * gespeicherten bzw. entfernten Verbindung zurück, damit die Route alte Pools schließen kann.
 */
export async function saveConnection(db: Db, actor: Actor, env: EnvUrls, secretKey: string, input: z.infer<typeof DbConnectionsInput>) {
  if (!(await loadWriterIds(db)).includes(actor.id)) throw new ServiceError('Verbindungen ändern nur Personen, die schreiben dürfen.', 403)
  const cfg = await loadConfig(db)
  const next: StoredConfig = { ...cfg }
  let tested: { version: string, tables: number } | null = null
  let key: DbConnectionKey = PORTAL_KEY
  const needKey = () => {
    if (!hasSecretKey(secretKey)) throw new ServiceError('NUXT_SECRET_KEY fehlt auf dem Server, deshalb lässt sich kein Passwort speichern.', 400)
  }
  if (input.target === 'portalRo') {
    if ('remove' in input) {
      delete next.portalRo
    }
    else {
      needKey()
      const old = cfg.portalRo
      const password = input.password || (old && old.user === input.user ? tryDecryptSecret(secretKey, old.passBox, 'Verbindung') : '')
      if (!password) throw new ServiceError('Bitte das Passwort angeben.', 400)
      tested = await testConnection(buildUrl(env, { user: input.user, password }))
      next.portalRo = { user: input.user, passBox: encryptSecret(secretKey, password) }
    }
  }
  else {
    const list = externalsOf(cfg)
    if ('remove' in input) {
      if (!list.some(c => c.key === input.key)) throw new ServiceError('Diese Verbindung gibt es nicht (mehr).', 404)
      next.connections = list.filter(c => c.key !== input.key)
      key = input.key
    }
    else {
      needKey()
      const old = input.key ? list.find(c => c.key === input.key) : undefined
      if (input.key && !old) throw new ServiceError('Diese Verbindung gibt es nicht (mehr).', 404)
      if (!old && list.length >= DB_MAX_CONNECTIONS) throw new ServiceError(`Mehr als ${DB_MAX_CONNECTIONS} weitere Verbindungen gehen nicht.`, 400)
      const label = input.label.trim()
      if (label.toLowerCase() === PORTAL_LABEL.toLowerCase() || list.some(c => c.key !== old?.key && c.label.toLowerCase() === label.toLowerCase())) {
        throw new ServiceError(`Den Namen „${label}“ gibt es schon.`, 400)
      }
      const password = input.password || (old && old.user === input.user ? tryDecryptSecret(secretKey, old.passBox, 'Verbindung') : '')
      if (!password) throw new ServiceError('Bitte das Passwort angeben.', 400)
      tested = await testConnection(buildUrl(env, { host: input.host, port: input.port, database: input.database, user: input.user, password }))
      key = old?.key ?? dbConnectionKeyFor(label, list.map(c => c.key))
      const entry: StoredExternal = { key, label, host: input.host, port: input.port, database: input.database, user: input.user, passBox: encryptSecret(secretKey, password) }
      next.connections = old ? list.map(c => (c.key === key ? entry : c)) : [...list, entry]
    }
    delete next.arma
  }
  await db.insert(s.setting).values({ key: CONFIG_KEY, value: next, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value: next, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'db.connection', entity: 'setting', entityId: CONFIG_KEY, data: { target: input.target, key, removed: 'remove' in input } })
  return { tested, key }
}

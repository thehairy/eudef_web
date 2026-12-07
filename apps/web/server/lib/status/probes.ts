/**
 * Die einzelnen Prüfungen des Serverstatus. Jede liefert ein Ergebnis (ok, langsam, Fehlversuch, unbekannt) mit
 * Kennzahlen für die Anzeige; Netzwerkfehler gelten als Fehlversuch, Fehler der Prüfung selbst (Zugang falsch,
 * nicht eingerichtet) als „unbekannt“, damit sie keinen Ausfall-Alarm auslösen.
 */
import { connect as tlsConnect } from 'node:tls'
import { sql, type Database } from '@eudef/db'
import type { ProbeOutcome } from '@eudef/domain'
import { jobHealthOf, loadJobStates } from '../jobs.ts'
import type { Db } from '../people.ts'
import { loadTsConfig, missingConnection, type TsEnvDefaults } from '../teamspeak/config.ts'
import { expandChannels } from '../teamspeak/session.ts'
import { loadPresenceSnapshot, PRESENCE_STALE_MS } from '../teamspeak/presence.ts'
import { TsQuery, TsQueryError } from '../teamspeak/query.ts'
import { queryA2s } from './a2s.ts'

export interface ProbeResult {
  outcome: ProbeOutcome
  latencyMs: number | null
  info: Record<string, unknown>
  /** Fehlermeldung für die Leitung */
  error?: string
}

/** null = Dienst nicht eingerichtet (wird nicht geprüft und nicht angezeigt) */
export type Probe = () => Promise<ProbeResult | null>

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 480)

/* ── TeamSpeak ─────────────────────────────────────────────────────────── */

/**
 * Eigene, kurze ServerQuery-Sitzung: anmelden, Server wählen, serverinfo. Keine Verbindung = Fehlversuch;
 * Anmeldung abgelehnt o. ä. = unbekannt (der TS läuft ja). Personen im Einsatz kommen aus dem letzten Abgleich.
 */
export async function probeTeamspeak(db: Db, env: TsEnvDefaults, now = new Date()): Promise<ProbeResult | null> {
  const cfg = await loadTsConfig(db, env)
  if (!cfg.enabled || missingConnection(cfg)) return null
  const started = Date.now()
  let q: TsQuery
  try {
    q = await TsQuery.connect({ host: cfg.host, port: cfg.queryPort, timeoutMs: 5000 })
  }
  catch (e) {
    return { outcome: 'fail', latencyMs: null, info: {}, error: msg(e) }
  }
  try {
    await q.send('login', { client_login_name: cfg.queryUser, client_login_password: cfg.queryPassword })
    await q.send('use', { port: cfg.serverPort })
    const [row] = await q.send('serverinfo')
    const latencyMs = Date.now() - started
    const online = Math.max(0, Number(row?.virtualserver_clientsonline ?? 0) - Number(row?.virtualserver_queryclientsonline ?? 0))
    const info: Record<string, unknown> = {
      online,
      max: Number(row?.virtualserver_maxclients ?? 0) || null,
      uptime: Number(row?.virtualserver_uptime ?? 0) || null,
      version: String(row?.virtualserver_version ?? '').split(' ')[0] || null,
    }
    const snap = await loadPresenceSnapshot(db)
    if (snap && cfg.ingameChannelIds.length && now.getTime() - new Date(snap.at).getTime() < PRESENCE_STALE_MS) {
      const ids = expandChannels(cfg.ingameChannelIds, snap.channels, cfg.includeSubchannels)
      info.ingame = snap.clients.filter(c => ids.has(c.channelId)).length
    }
    return { outcome: 'ok', latencyMs, info }
  }
  catch (e) {
    // Antwort vom Server (z. B. Anmeldung abgelehnt, Server gestoppt): Query läuft, Zustand unklar bzw. Server aus
    if (e instanceof TsQueryError) {
      // 1033 „server is not running“: virtueller Server aus = Ausfall
      if (e.id === 1033) return { outcome: 'fail', latencyMs: null, info: {}, error: msg(e) }
      return { outcome: 'unknown', latencyMs: null, info: {}, error: `ServerQuery: ${msg(e)}` }
    }
    return { outcome: 'fail', latencyMs: null, info: {}, error: msg(e) }
  }
  finally {
    q.close()
  }
}

/* ── Gameserver (Arma 3, Steam-Abfrage) ────────────────────────────────── */

export async function probeGameserver(target: { host: string, port: number } | null, opts: { players: boolean, query?: typeof queryA2s }): Promise<ProbeResult | null> {
  if (!target) return null
  const query = opts.query ?? queryA2s
  let lastError: unknown = null
  // Zwei Versuche: UDP-Pakete gehen auch mal verloren
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await query(target.host, target.port, { timeoutMs: 3000, players: opts.players })
      return {
        outcome: 'ok',
        latencyMs: res.latencyMs,
        info: {
          name: res.info.name,
          map: res.info.map,
          mission: res.info.game,
          players: res.info.players,
          max: res.info.maxPlayers,
          password: res.info.password,
          version: res.info.version,
          // Namen nur für Mitglieder; die öffentliche Ansicht lässt sie weg
          playerNames: res.players ? res.players.map(p => p.name).filter(Boolean) : null,
        },
      }
    }
    catch (e) {
      lastError = e
    }
  }
  return { outcome: 'fail', latencyMs: null, info: {}, error: msg(lastError) }
}

/* ── Skilltree (HTTPS) ─────────────────────────────────────────────────── */

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>

/** Ablaufdatum des TLS-Zertifikats; null, wenn nicht ermittelbar */
export function certificateExpiry(url: string, timeoutMs = 5000): Promise<Date | null> {
  return new Promise((resolve) => {
    let u: URL
    try {
      u = new URL(url)
    }
    catch {
      return resolve(null)
    }
    if (u.protocol !== 'https:') return resolve(null)
    // Normale Prüfung der Kette: Ein ungültiges oder abgelaufenes Zertifikat lässt schon den HTTPS-Abruf scheitern
    const sock = tlsConnect({ host: u.hostname, port: Number(u.port) || 443, servername: u.hostname })
    const finish = (d: Date | null) => {
      sock.destroy()
      resolve(d)
    }
    sock.setTimeout(timeoutMs, () => finish(null))
    sock.once('error', () => finish(null))
    sock.once('secureConnect', () => {
      const cert = sock.getPeerCertificate()
      const d = cert?.valid_to ? new Date(cert.valid_to) : null
      finish(d && !Number.isNaN(d.getTime()) ? d : null)
    })
  })
}

export async function probeHttp(url: string, opts: { slowMs: number, fetcher?: Fetcher, certCheck?: (url: string) => Promise<Date | null>, previousCert?: { at: string, until: string | null } | null }, now = new Date()): Promise<ProbeResult | null> {
  if (!url) return null
  const fetcher = opts.fetcher ?? fetch
  const started = Date.now()
  let res: Response
  try {
    res = await fetcher(url, { redirect: 'follow', signal: AbortSignal.timeout(15_000), headers: { 'user-agent': 'EUDEF-Portal-Status' } })
    // Körper verwerfen, damit die Verbindung frei wird
    await res.arrayBuffer().catch(() => null)
  }
  catch (e) {
    return { outcome: 'fail', latencyMs: null, info: {}, error: msg(e) }
  }
  const latencyMs = Date.now() - started
  const info: Record<string, unknown> = { http: res.status }
  // Zertifikat höchstens stündlich prüfen
  const prev = opts.previousCert
  if (prev && now.getTime() - new Date(prev.at).getTime() < 3_600_000) {
    info.cert = prev
  }
  else {
    const until = await (opts.certCheck ?? certificateExpiry)(url).catch(() => null)
    info.cert = { at: now.toISOString(), until: until?.toISOString() ?? null }
  }
  if (res.status >= 500 || res.status === 404) return { outcome: 'fail', latencyMs, info, error: `HTTP ${res.status}` }
  if (latencyMs >= opts.slowMs) return { outcome: 'slow', latencyMs, info, error: `Antwort nach ${latencyMs} ms (Grenze ${opts.slowMs} ms)` }
  return { outcome: 'ok', latencyMs, info }
}

/* ── Portal (Eigenprüfung) ─────────────────────────────────────────────── */

/** Jobs, deren Stand die Statusseite unter „Portal“ zeigt */
const WATCHED_JOBS = ['discord:roles', 'discord:missions', 'teamspeak:sync', 'push:send', 'discord:outbox'] as const

/**
 * Datenbank antwortet, Hintergrund-Jobs laufen. Ein überfälliger Job oder ein Fehler beim letzten Lauf = eingeschränkt.
 * Fällt das Portal ganz aus, läuft diese Prüfung nicht – dafür ist ein externer Wächter auf /api/health gedacht.
 */
export async function probePortal(db: Database, now = new Date(), since = new Date(now.getTime() - 3_600_000)): Promise<ProbeResult> {
  const started = Date.now()
  try {
    await db.execute(sql`SELECT 1`)
  }
  catch (e) {
    return { outcome: 'fail', latencyMs: null, info: {}, error: `Datenbank: ${msg(e)}` }
  }
  const dbMs = Date.now() - started
  const states = await loadJobStates(db)
  const health = jobHealthOf(states, now, since)
  const jobs = WATCHED_JOBS.map((name) => {
    const h = health.find(j => j.name === name)
    return { name, lastOk: h?.lastOk ?? null, error: h?.lastError ? true : false, stale: h?.stale ?? false }
  })
  const lastTick = [...states.values()].reduce<Date | null>((max, st) => (st.lastRunAt && (!max || st.lastRunAt > max) ? st.lastRunAt : max), null)
  const stale = health.filter(j => j.stale && j.name !== 'status:check').map(j => j.name)
  const info = { db: dbMs, lastTick: lastTick?.toISOString() ?? null, jobs }
  if (stale.length) return { outcome: 'slow', latencyMs: dbMs, info, error: `Überfällig: ${stale.join(', ')}` }
  return { outcome: 'ok', latencyMs: dbMs, info }
}

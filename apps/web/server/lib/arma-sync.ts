/**
 * Arsenal-Abgleich mit der Arma-3-DB (Punkteshop, Paket 1).
 * - Verbindung: die unter Entwicklerportal › Datenbank › Verbindungen eingerichtete (Standard Schlüssel „arma“),
 *   Schreib-URL, eigener kleiner Pool je Adresse.
 * - „Tabellen einrichten“: Ist-Stand lesen (information_schema), Plan aus @eudef/domain arsenal-setup.ts, ausführen.
 * - Rang-Abgleich (Job arma:sync, jede Minute): Soll-Stand aus dem Portal (Steam-Verknüpfung, Rang, Austritt) gegen den
 *   Spiegel `arma_player` (zuletzt geschrieben); nur Unterschiede gehen in die Arma-DB. Damit braucht keine
 *   Beförderung, Degradierung, Übernahme, Entlassung oder Löschung einen eigenen Haken: Was sich im Portal ändert, steht
 *   beim nächsten Takt in der Arma-DB. Fällt die Arma-DB aus, bleibt der Unterschied stehen und wird mit wachsendem
 *   Abstand (1, 2, 4 … 30 min) erneut versucht.
 * - Nächtlicher Abgleich (Job arma:reconcile): liest die Nutzertabelle, schreibt abweichende Ränge zurück, setzt Ränge
 *   unbekannter SteamIDs zurück (außer _SP_PLAYER_) und löscht abgelaufene Spieler-Items.
 * - Haken Rang_Zahl_Custom (v2, seit 15.12.2026): Rang_Zahl dieser Zeile steht von Hand, kein Abgleich ändert sie
 *   (Schreiben, Zurücksetzen, nächtlicher Abgleich). Rang (Kürzel) gleicht er weiter ab; Löschen (DSGVO) bleibt.
 * Einstellungen: setting `arsenal` (domain ArsenalSettings), Zustand: setting `arsenal.state`.
 */
import { createDb, eq, inArray, schema as s } from '@eudef/db'
import {
  ARSENAL_CUSTOM_RANK_COLUMN, ARSENAL_SP_PLAYER, type ArmaAction, type ArmaHave, type ArmaSetupPlan, type ArmaTableInfo, armaKeyColumns,
  armaManagedTables, armaRetryDelayMs, armaSetupPlan, armaSyncReady, armaWantOf, arsenalCustomKind, type ArsenalSettings, arsenalSettingsFrom, type ArsenalStructure, arsenalTable,
  arsenalUserTable, planArmaSync, rankNumberOf, rankLabelForArma, rankOrderKeys,
} from '@eudef/domain'
import { connectionUrls, listConnections } from './db-connections.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

export const ARSENAL_SETTING_KEY = 'arsenal'
export const ARSENAL_STATE_KEY = 'arsenal.state'

/** Portal-Datenbank und Schlüssel, um die Zugangsdaten der Verbindung zu lesen */
export interface ArmaEnv {
  url: string
  roUrl: string
  secretKey: string
}

export type ArmaPool = ReturnType<typeof createDb>['pool']

/** Wer in die Arma-DB schreibt (created_by/updated_by), wenn kein Mensch handelt */
export const ARMA_PORTAL_ACTOR = 'Portal'

/* ------------------------------------------------------------------ Einstellungen und Zustand */

export async function loadArsenalSettings(db: Db): Promise<ArsenalSettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, ARSENAL_SETTING_KEY))
  return arsenalSettingsFrom(row?.value)
}

async function saveSetting(db: Db, key: string, value: unknown, by: number | null) {
  await db.insert(s.setting).values({ key, value: value as Record<string, unknown>, updatedById: by })
    .onDuplicateKeyUpdate({ set: { value: value as Record<string, unknown>, updatedById: by } })
}

export interface ArsenalSettingsPatch {
  syncEnabled?: boolean
  connection?: string
  prefix?: string
  /** Namen der Stufen 0–7 (nur Anzeige im Portal) */
  stageNames?: string[]
  /** Rangkürzel → Rang_Zahl; wird mit dem Gespeicherten zusammengeführt */
  rankNumbers?: Record<string, number>
  /** v1/v2 (nur über lib/arsenal-migrate.ts) */
  structure?: ArsenalStructure
}

export async function saveArsenalSettings(db: Db, actor: Actor, patch: ArsenalSettingsPatch): Promise<ArsenalSettings> {
  const before = await loadArsenalSettings(db)
  if (patch.connection !== undefined && !(await listConnections(db)).some(c => c.key === patch.connection)) {
    throw new ServiceError('Diese Verbindung gibt es nicht (Entwicklerportal › Datenbank › Verbindungen).', 400)
  }
  const next = arsenalSettingsFrom({ ...before, ...patch, rankNumbers: { ...before.rankNumbers, ...patch.rankNumbers } })
  if (patch.prefix !== undefined && next.prefix !== patch.prefix) throw new ServiceError('Präfix: nur Buchstaben, Ziffern und _, höchstens 48 Zeichen.', 400)
  await saveSetting(db, ARSENAL_SETTING_KEY, next, actor.id)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'arsenal.settings', entity: 'setting', entityId: ARSENAL_SETTING_KEY, data: { ...patch } })
  // Neue Verbindung oder neues Präfix: Spiegel passt nicht mehr, alles neu schreiben; Fehler-Wartezeit zurücksetzen
  if ((patch.connection !== undefined && patch.connection !== before.connection) || (patch.prefix !== undefined && patch.prefix !== before.prefix)) {
    await db.delete(s.armaPlayer)
  }
  if (patch.syncEnabled !== undefined || patch.connection !== undefined) await saveSyncState(db, { ...(await loadSyncState(db)), failures: 0, nextTryAt: null })
  return next
}

interface MemberError { error: string, at: string, attempts: number, nextTryAt: string }

export interface ArmaSyncState {
  failures: number
  nextTryAt: string | null
  lastError: string | null
  lastErrorAt: string | null
  lastOkAt: string | null
  lastRunAt: string | null
  /** Fehler einzelner Mitglieder (z. B. Wert passt nicht in die Spalte); andere laufen weiter */
  memberErrors: Record<string, MemberError>
  lastReconcile: { at: string, rewritten: number, reset: number, expired: number } | null
}

const EMPTY_STATE: ArmaSyncState = { failures: 0, nextTryAt: null, lastError: null, lastErrorAt: null, lastOkAt: null, lastRunAt: null, memberErrors: {}, lastReconcile: null }

export async function loadSyncState(db: Db): Promise<ArmaSyncState> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, ARSENAL_STATE_KEY))
  const v = (row?.value ?? {}) as Partial<ArmaSyncState>
  return { ...EMPTY_STATE, ...v, memberErrors: v.memberErrors && typeof v.memberErrors === 'object' ? v.memberErrors : {} }
}

async function saveSyncState(db: Db, state: ArmaSyncState) {
  await saveSetting(db, ARSENAL_STATE_KEY, state, null)
}

/* ------------------------------------------------------------------ Verbindung */

const pools = new Map<string, ArmaPool>()

/** Pool der eingestellten Verbindung; null = Verbindung nicht eingerichtet oder Passwort nicht lesbar */
export async function armaPool(db: Db, env: ArmaEnv, settings: ArsenalSettings): Promise<ArmaPool | null> {
  const urls = await connectionUrls(db, settings.connection, { url: env.url, roUrl: env.roUrl }, env.secretKey)
  if (!urls || settings.connection === 'portal') return null
  const known = pools.get(urls.writeUrl)
  if (known) return known
  const { pool } = createDb({ url: urls.writeUrl, connectionLimit: 2 })
  pools.set(urls.writeUrl, pool)
  return pool
}

type Row = Record<string, unknown>
async function rowsOf<T = Row>(pool: ArmaPool, sql: string, params: unknown[] = []): Promise<T[]> {
  const [r] = await pool.query(sql, params)
  return r as T[]
}
async function exec(pool: ArmaPool, sql: string, params: unknown[] = []): Promise<{ affectedRows: number, insertId: number }> {
  const [r] = await pool.query(sql, params)
  return r as unknown as { affectedRows: number, insertId: number }
}

const q = (id: string) => `\`${id.replaceAll('`', '``')}\``

/** Für die Arsenal-Seite (lib/arsenal-tables.ts): Lesen, Schreiben, Bezeichner quoten */
export { exec as armaExec, q as armaId, rowsOf as armaRows }

/** `, updated_by = '<wer>'` für ein UPDATE, wenn die Tabelle die Spalte hat (angelegt/geändert, BUG-21), sonst leer */
export async function armaUpdatedBySet(pool: ArmaPool, table: string, who: string): Promise<string> {
  const [r] = await rowsOf(pool, 'SELECT 1 AS x FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = \'updated_by\' LIMIT 1', [table])
  return r ? `, ${q('updated_by')} = ${pool.escape(who)}` : ''
}

/** Lesbare Fehlermeldung der Datenbank ohne Zugangsdaten */
export function armaErrorText(e: unknown): string {
  const err = e as { code?: string, sqlMessage?: string, message?: string }
  if (err?.code === 'ECONNREFUSED' || err?.code === 'ETIMEDOUT' || err?.code === 'ENOTFOUND') return `Arma-DB nicht erreichbar (${err.code}).`
  if (err?.code === 'ER_ACCESS_DENIED_ERROR') return 'Arma-DB: Zugang abgelehnt (Benutzer oder Passwort).'
  return String(err?.sqlMessage ?? err?.message ?? e).slice(0, 300)
}

/* ------------------------------------------------------------------ Ist-Stand und Einrichtung */

/** Spalten, Unique-Indizes, Duplikate und längste Werte der verwalteten Tabellen (beide Strukturen) */
export async function inspectArma(pool: ArmaPool, prefix: string): Promise<Map<string, ArmaTableInfo>> {
  const names = armaManagedTables(prefix)
  const cols = await rowsOf<{ t: string, c: string, d: string, ct: string, n: string }>(pool,
    'SELECT TABLE_NAME AS t, COLUMN_NAME AS c, DATA_TYPE AS d, COLUMN_TYPE AS ct, IS_NULLABLE AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (?) ORDER BY TABLE_NAME, ORDINAL_POSITION', [names])
  const idx = await rowsOf<{ t: string, i: string, c: string, nu: number | string, s: number | string }>(pool,
    'SELECT TABLE_NAME AS t, INDEX_NAME AS i, COLUMN_NAME AS c, NON_UNIQUE AS nu, SEQ_IN_INDEX AS s FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (?) ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX', [names])
  const out = new Map<string, ArmaTableInfo>()
  for (const r of cols) {
    const info = out.get(r.t) ?? { columns: [], unique: [], duplicates: 0, maxLength: 0, uniqueKeys: [] }
    info.columns.push({ name: r.c, dataType: String(r.d).toLowerCase(), columnType: String(r.ct).toLowerCase(), nullable: r.n === 'YES' })
    out.set(r.t, info)
  }
  const byIndex = new Map<string, { t: string, cols: string[], unique: boolean }>()
  for (const r of idx) {
    const k = `${r.t}\u0000${r.i}`
    const e = byIndex.get(k) ?? { t: r.t, cols: [], unique: Number(r.nu) === 0 }
    e.cols.push(r.c)
    byIndex.set(k, e)
  }
  for (const e of byIndex.values()) {
    if (!e.unique) continue
    const info = out.get(e.t)
    if (e.cols.length === 1) info?.unique.push(e.cols[0]!)
    info?.uniqueKeys?.push(e.cols)
  }
  for (const [t, info] of out) {
    const keys = armaKeyColumns(prefix, t)
    if (!keys || !keys.every(k => info.columns.some(c => c.name === k))) continue
    const list = keys.map(q).join(', ')
    const [d] = await rowsOf<{ n: number | string }>(pool, `SELECT COUNT(*) AS n FROM (SELECT 1 AS x FROM ${q(t)} WHERE ${keys.map(k => `${q(k)} IS NOT NULL`).join(' AND ')} GROUP BY ${list} HAVING COUNT(*) > 1) x`)
    const [m] = await rowsOf<Record<string, number | string | null>>(pool, `SELECT ${keys.map((k, i) => `COALESCE(MAX(CHAR_LENGTH(${q(k)})), 0) AS m${i}`).join(', ')} FROM ${q(t)}`)
    info.duplicates = Number(d?.n ?? 0)
    info.maxLengths = Object.fromEntries(keys.map((k, i) => [k, Number(m?.[`m${i}`] ?? 0)]))
    info.maxLength = Number(m?.[`m${keys.length - 1}`] ?? 0)
  }
  return out
}

export interface ArmaSetupResult {
  done: { sql: string, why: string }[]
  failed: { sql: string, why: string, error: string } | null
  plan: ArmaSetupPlan
}

/** „Tabellen einrichten“ (Superuser): Plan neu ermitteln und Schritt für Schritt ausführen, beim ersten Fehler anhalten */
export async function runArmaSetup(db: Db, actor: Actor, pool: ArmaPool, settings: ArsenalSettings): Promise<ArmaSetupResult> {
  const before = armaSetupPlan(await inspectArma(pool, settings.prefix), settings.prefix, settings.structure)
  const done: ArmaSetupResult['done'] = []
  let failed: ArmaSetupResult['failed'] = null
  for (const step of before.steps) {
    try {
      await exec(pool, step.sql)
      done.push({ sql: step.sql, why: step.why })
    }
    catch (e) {
      failed = { sql: step.sql, why: step.why, error: armaErrorText(e) }
      break
    }
  }
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'arsenal.setup', entity: 'arma', entityId: settings.connection, data: { done: done.map(d => d.sql), failed: failed?.sql ?? null, error: failed?.error ?? null } })
  const plan = armaSetupPlan(await inspectArma(pool, settings.prefix), settings.prefix, settings.structure)
  return { done, failed, plan }
}

/* ------------------------------------------------------------------ Soll und Spiegel */

/** Soll-Stand aller Mitglieder mit Steam-Verknüpfung */
export async function armaWants(db: Db, settings: ArsenalSettings) {
  const rows = await db.select({
    memberId: s.member.id, callsign: s.member.callsign, dischargedOn: s.member.dischargedOn, steamId: s.externalIdentity.externalId,
    abbr: s.rank.abbr, name: s.rank.name,
  }).from(s.externalIdentity)
    .innerJoin(s.member, eq(s.member.id, s.externalIdentity.memberId))
    .leftJoin(s.rank, eq(s.rank.id, s.member.rankId))
    .where(eq(s.externalIdentity.provider, 'steam'))
  return rows.map(r => armaWantOf({ memberId: r.memberId, steamId: r.steamId, callsign: r.callsign, discharged: !!r.dischargedOn, rank: r.name === null ? null : { abbr: r.abbr ?? '', name: r.name } }, settings.rankNumbers))
}

async function armaHaves(db: Db): Promise<ArmaHave[]> {
  return db.select({ memberId: s.armaPlayer.memberId, steamId: s.armaPlayer.steamId, rang: s.armaPlayer.rang, rangZahl: s.armaPlayer.rangZahl }).from(s.armaPlayer)
}

/** Geplante Schritte (Rückstand) ohne Verbindung zur Arma-DB */
export async function pendingArmaActions(db: Db, settings: ArsenalSettings, scope?: readonly number[]): Promise<ArmaAction[]> {
  const inScope = <T extends { memberId: number }>(list: T[]) => (scope ? list.filter(x => scope.includes(x.memberId)) : list)
  const want = inScope(await armaWants(db, settings))
  const have = inScope(await armaHaves(db))
  const ids = have.map(h => h.memberId)
  const existing = new Set(ids.length ? (await db.select({ id: s.member.id }).from(s.member).where(inArray(s.member.id, ids))).map(r => r.id) : [])
  return planArmaSync(want, have, existing)
}

/* ------------------------------------------------------------------ Schreiben */

interface TableCols {
  users: Set<string>
  players: Set<string>
  /** Nutzertabelle hat den Haken Rang_Zahl_Custom (TINYINT(1)); eine alte Zahlenspalte zählt nicht */
  customFlag: boolean
}

async function tableCols(pool: ArmaPool, prefix: string): Promise<TableCols> {
  const rows = await rowsOf<{ t: string, c: string, d: string, ct: string }>(pool,
    'SELECT TABLE_NAME AS t, COLUMN_NAME AS c, DATA_TYPE AS d, COLUMN_TYPE AS ct FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (?)', [[arsenalUserTable(prefix), arsenalTable(prefix, 'Spieler')]])
  const userRows = rows.filter(r => r.t === arsenalUserTable(prefix))
  const users = new Set(userRows.map(r => r.c))
  const players = new Set(rows.filter(r => r.t === arsenalTable(prefix, 'Spieler')).map(r => r.c))
  const custom = userRows.find(r => r.c === ARSENAL_CUSTOM_RANK_COLUMN)
  return { users, players, customFlag: arsenalCustomKind(custom && { dataType: String(custom.d).toLowerCase(), columnType: String(custom.ct).toLowerCase() }) === 'flag' }
}

/** Spalten der Nutzertabelle mit Art von Rang_Zahl_Custom (Haken, alte Zahl …); null = Tabelle fehlt */
export async function armaUserColumns(pool: ArmaPool, table: string) {
  const rows = await rowsOf<{ c: string, d: string, ct: string }>(pool,
    'SELECT COLUMN_NAME AS c, DATA_TYPE AS d, COLUMN_TYPE AS ct FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [table])
  if (!rows.length) return null
  const custom = rows.find(r => r.c === ARSENAL_CUSTOM_RANK_COLUMN)
  return {
    names: rows.map(r => r.c),
    customKind: arsenalCustomKind(custom && { dataType: String(custom.d).toLowerCase(), columnType: String(custom.ct).toLowerCase() }),
  }
}

/** Ausdruck für Rang_Zahl beim Schreiben: mit Haken bleibt der Wert stehen */
function rankNumberSet(cols: TableCols): string {
  return cols.customFlag ? `${q('Rang_Zahl')} = IF(${q(ARSENAL_CUSTOM_RANK_COLUMN)} <> 0, ${q('Rang_Zahl')}, ?)` : `${q('Rang_Zahl')} = ?`
}

async function applyAction(pool: ArmaPool, prefix: string, cols: TableCols, a: ArmaAction) {
  const users = q(arsenalUserTable(prefix))
  const players = q(arsenalTable(prefix, 'Spieler'))
  const by = cols.users.has('updated_by') ? `, ${q('updated_by')} = ${pool.escape(ARMA_PORTAL_ACTOR)}` : ''
  switch (a.kind) {
    case 'move': {
      const pBy = cols.players.has('updated_by') ? `, ${q('updated_by')} = ${pool.escape(ARMA_PORTAL_ACTOR)}` : ''
      await exec(pool, `UPDATE ${players} SET ${q('SteamID')} = ?${pBy} WHERE ${q('SteamID')} = ?`, [a.to, a.from])
      return
    }
    case 'reset':
      await exec(pool, `UPDATE ${users} SET ${q('Rang')} = NULL, ${rankNumberSet(cols)}${by} WHERE ${q('SteamID')} = ?`, [0, a.steamId])
      return
    case 'purge':
      await exec(pool, `DELETE FROM ${players} WHERE ${q('SteamID')} = ?`, [a.steamId])
      await exec(pool, `DELETE FROM ${users} WHERE ${q('SteamID')} = ?`, [a.steamId])
      return
    case 'write': {
      const update = () => exec(pool, `UPDATE ${users} SET ${q('Rang')} = ?, ${rankNumberSet(cols)}${by} WHERE ${q('SteamID')} = ?`, [a.rang, a.rangZahl, a.steamId])
      const [found] = await rowsOf<{ id: number }>(pool, `SELECT 1 AS id FROM ${users} WHERE ${q('SteamID')} = ? LIMIT 1`, [a.steamId])
      if (found) return void await update()
      // Neue Zeile (Spieler war noch nie auf dem Server): Name = Callsign, bis das Script den Spielernamen schreibt
      const values: Record<string, unknown> = { SteamID: a.steamId, Rang: a.rang, Rang_Zahl: a.rangZahl }
      if (cols.users.has('Name')) values.Name = a.callsign
      if (cols.users.has('Erstellt_von')) values.Erstellt_von = ARMA_PORTAL_ACTOR
      if (cols.users.has('created_by')) values.created_by = ARMA_PORTAL_ACTOR
      const keys = Object.keys(values)
      try {
        await exec(pool, `INSERT INTO ${users} (${keys.map(q).join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, keys.map(k => values[k]))
      }
      catch (e) {
        // Das Script hat die Zeile gerade selbst angelegt (SteamID eindeutig): dann eben aktualisieren
        if ((e as { code?: string }).code !== 'ER_DUP_ENTRY') throw e
        await update()
      }
    }
  }
}

/** Verbindungsfehler (ganze Arma-DB) statt Fehler einer einzelnen Zeile? */
function isConnectionError(e: unknown): boolean {
  const code = (e as { code?: string })?.code ?? ''
  return ['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'ECONNRESET', 'PROTOCOL_CONNECTION_LOST', 'ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR', 'ER_CON_COUNT_ERROR', 'EHOSTUNREACH'].includes(code)
}

export interface ArmaSyncResult {
  skipped?: 'off' | 'wait' | 'no-connection' | 'not-ready'
  planned: number
  written: number
  reset: number
  moved: number
  purged: number
  failed: number
}

export interface ArmaSyncOptions {
  /** Tests: Pool direkt statt über die Verbindung */
  pool?: ArmaPool
  settings?: ArsenalSettings
  /** Von Hand angestoßen: Wartezeit nach Fehlern ignorieren */
  force?: boolean
  /** Nur diese Mitglieder (Tests, die neben anderen gegen dieselbe Datenbank laufen) */
  scope?: readonly number[]
}

/**
 * Ein Abgleich: Soll gegen Spiegel, Unterschiede in die Arma-DB. Ohne Unterschiede keine Verbindung.
 * Verbindungsfehler: Wartezeit wächst, Fehler wird geworfen (Job-Protokoll). Fehler einer Zeile: nur dieses Mitglied wartet.
 */
export async function runArmaSync(db: Db, env: ArmaEnv, now = new Date(), opts: ArmaSyncOptions = {}): Promise<ArmaSyncResult> {
  const settings = opts.settings ?? await loadArsenalSettings(db)
  const res: ArmaSyncResult = { planned: 0, written: 0, reset: 0, moved: 0, purged: 0, failed: 0 }
  if (!settings.syncEnabled) return { ...res, skipped: 'off' }
  const state = await loadSyncState(db)
  if (!opts.force && state.nextTryAt && new Date(state.nextTryAt) > now) return { ...res, skipped: 'wait' }

  const all = await pendingArmaActions(db, settings, opts.scope)
  const blocked = (a: ArmaAction) => {
    const e = state.memberErrors[String(a.memberId)]
    return !opts.force && !!e && new Date(e.nextTryAt) > now
  }
  const actions = all.filter(a => !blocked(a))
  res.planned = all.length
  state.lastRunAt = now.toISOString()
  if (!actions.length) {
    await saveSyncState(db, state)
    return res
  }

  const pool = opts.pool ?? await armaPool(db, env, settings)
  if (!pool) {
    await saveSyncState(db, { ...state, lastError: `Verbindung „${settings.connection}“ ist nicht eingerichtet.`, lastErrorAt: now.toISOString() })
    return { ...res, skipped: 'no-connection' }
  }
  const fail = async (e: unknown) => {
    const failures = state.failures + 1
    await saveSyncState(db, { ...state, failures, nextTryAt: new Date(now.getTime() + armaRetryDelayMs(failures)).toISOString(), lastError: armaErrorText(e), lastErrorAt: now.toISOString() })
  }
  let cols: TableCols
  try {
    cols = await tableCols(pool, settings.prefix)
  }
  catch (e) {
    await fail(e)
    throw new Error(armaErrorText(e), { cause: e })
  }
  const tableOf = (names: Set<string>): ArmaTableInfo => ({ columns: [...names].map(c => ({ name: c, dataType: '', columnType: '', nullable: true })), unique: [], duplicates: 0, maxLength: 0 })
  const schemaForReady = new Map<string, ArmaTableInfo>([[arsenalUserTable(settings.prefix), tableOf(cols.users)]])
  if (cols.players.size) schemaForReady.set(arsenalTable(settings.prefix, 'Spieler'), tableOf(cols.players))
  if (!armaSyncReady(schemaForReady, settings.prefix)) {
    await saveSyncState(db, { ...state, lastError: 'Tabellen in der Arma-DB nicht eingerichtet (Adminpanel › Missionen › Arsenal).', lastErrorAt: now.toISOString() })
    return { ...res, skipped: 'not-ready' }
  }

  for (const a of actions) {
    try {
      await applyAction(pool, settings.prefix, cols, a)
    }
    catch (e) {
      if (isConnectionError(e)) {
        await fail(e)
        throw new Error(armaErrorText(e), { cause: e })
      }
      const prev = state.memberErrors[String(a.memberId)]
      const attempts = (prev?.attempts ?? 0) + 1
      state.memberErrors[String(a.memberId)] = { error: armaErrorText(e), at: now.toISOString(), attempts, nextTryAt: new Date(now.getTime() + armaRetryDelayMs(attempts)).toISOString() }
      res.failed++
      continue
    }
    delete state.memberErrors[String(a.memberId)]
    if (a.kind === 'write') {
      await db.insert(s.armaPlayer).values({ memberId: a.memberId, steamId: a.steamId, rang: a.rang, rangZahl: a.rangZahl, syncedAt: now })
        .onDuplicateKeyUpdate({ set: { steamId: a.steamId, rang: a.rang, rangZahl: a.rangZahl, syncedAt: now } })
      res.written++
    }
    else if (a.kind === 'reset' || a.kind === 'purge') {
      // Nur die Zeile mit genau dieser SteamID: bei einem Wechsel schreibt der folgende write die neue
      await db.delete(s.armaPlayer).where(eq(s.armaPlayer.memberId, a.memberId))
      if (a.kind === 'reset') res.reset++
      else res.purged++
    }
    else {
      res.moved++
    }
  }
  await saveSyncState(db, { ...state, failures: 0, nextTryAt: null, lastError: res.failed ? state.lastError : null, lastOkAt: now.toISOString() })
  return res
}

/* ------------------------------------------------------------------ Nächtlicher Abgleich */

export interface ArmaReconcileResult {
  skipped?: 'off' | 'no-connection' | 'not-ready'
  rewritten: number
  reset: number
  expired: number
  sync?: ArmaSyncResult
}

/**
 * Nächtlicher Abgleich: Ränge in der Nutzertabelle gegen den Spiegel (Abweichung → Spiegel markieren, der folgende
 * Abgleich schreibt den Portal-Stand zurück), unbekannte SteamIDs mit Rang zurücksetzen (außer _SP_PLAYER_),
 * abgelaufene Spieler-Items löschen. Danach ein normaler Abgleich.
 */
export async function runArmaReconcile(db: Db, env: ArmaEnv, now = new Date(), opts: ArmaSyncOptions = {}): Promise<ArmaReconcileResult> {
  const settings = opts.settings ?? await loadArsenalSettings(db)
  const res: ArmaReconcileResult = { rewritten: 0, reset: 0, expired: 0 }
  if (!settings.syncEnabled) return { ...res, skipped: 'off' }
  const pool = opts.pool ?? await armaPool(db, env, settings)
  if (!pool) return { ...res, skipped: 'no-connection' }
  let cols: TableCols
  try {
    cols = await tableCols(pool, settings.prefix)
  }
  catch (e) {
    throw new Error(armaErrorText(e), { cause: e })
  }
  if (!cols.users.has('Rang_Zahl') || !cols.players.has('SteamID')) return { ...res, skipped: 'not-ready' }

  const users = q(arsenalUserTable(settings.prefix))
  const flag = cols.customFlag ? `, ${q(ARSENAL_CUSTOM_RANK_COLUMN)} AS custom` : ', 0 AS custom'
  const actual = await rowsOf<{ sid: string | null, rang: string | null, zahl: number | string | null, custom: number | string | null }>(pool,
    `SELECT ${q('SteamID')} AS sid, ${q('Rang')} AS rang, ${q('Rang_Zahl')} AS zahl${flag} FROM ${users}`)
  const manual = (r: { custom: number | string | null }) => Number(r.custom ?? 0) !== 0
  const bySteam = new Map(actual.filter(r => r.sid).map(r => [String(r.sid), r]))
  const mirror = (await armaHaves(db)).filter(m => !opts.scope || opts.scope.includes(m.memberId))
  const known = new Set((await armaHaves(db)).map(m => m.steamId))
  // Linked, aber noch nicht geschrieben: nicht zurücksetzen, der Abgleich schreibt sie gleich
  for (const w of await armaWants(db, settings)) known.add(w.steamId)

  for (const m of mirror) {
    const a = bySteam.get(m.steamId)
    const rang = a ? (a.rang === '' ? null : a.rang) : null
    // Haken gesetzt: Rang_Zahl steht von Hand, im Spiegel bleibt der Portal-Wert (nur Rang zählt)
    const zahl = a ? (manual(a) ? m.rangZahl : Number(a.zahl ?? 0)) : -1
    if (a && rang === m.rang && zahl === m.rangZahl) continue
    await db.update(s.armaPlayer).set({ rang, rangZahl: zahl }).where(eq(s.armaPlayer.memberId, m.memberId))
    res.rewritten++
  }
  for (const r of actual) {
    const sid = r.sid ? String(r.sid) : ''
    if (!sid || sid === ARSENAL_SP_PLAYER || known.has(sid)) continue
    // Gäste ohne Portal-Konto mit Haken: Rang_Zahl von Hand bleibt, nur ein alter Rang wird geleert
    if ((manual(r) || Number(r.zahl ?? 0) === 0) && (r.rang === null || r.rang === '')) continue
    const by = cols.users.has('updated_by') ? `, ${q('updated_by')} = ${pool.escape(ARMA_PORTAL_ACTOR)}` : ''
    await exec(pool, `UPDATE ${users} SET ${q('Rang')} = NULL, ${rankNumberSet(cols)}${by} WHERE ${q('SteamID')} = ?`, [0, sid])
    res.reset++
  }
  if (cols.players.has('Gueltig_bis')) {
    const r = await exec(pool, `DELETE FROM ${q(arsenalTable(settings.prefix, 'Spieler'))} WHERE ${q('Gueltig_bis')} IS NOT NULL AND ${q('Gueltig_bis')} < ?`, [now])
    res.expired = r.affectedRows
  }
  const state = await loadSyncState(db)
  await saveSyncState(db, { ...state, lastReconcile: { at: now.toISOString(), rewritten: res.rewritten, reset: res.reset, expired: res.expired } })
  res.sync = await runArmaSync(db, env, now, { ...opts, settings, pool, force: true })
  return res
}

/* ------------------------------------------------------------------ Ansicht fürs Adminpanel */

/** Portal-Ränge mit Kürzel für die Arma-DB und Rang_Zahl (Zuordnung prüfen) */
/** Ränge in Rangfolge wie in der Mitgliederliste (Ranggruppe, dann Rangtabellen hintereinander), niedrigster zuerst */
export async function rankNumberTable(db: Db, settings: ArsenalSettings) {
  const ranks = await db.select({
    id: s.rank.id, name: s.rank.name, abbr: s.rank.abbr, sort: s.rank.sort, trackSort: s.rankTrack.sort, groupSort: s.rankGroup.sort,
  }).from(s.rank)
    .innerJoin(s.rankTrack, eq(s.rankTrack.id, s.rank.trackId))
    .innerJoin(s.rankGroup, eq(s.rankGroup.id, s.rank.groupId))
  const keys = rankOrderKeys(ranks)
  return ranks.sort((a, b) => keys.get(a.id)! - keys.get(b.id)!)
    .map(r => ({ id: r.id, name: r.name, label: rankLabelForArma(r), number: rankNumberOf(r, settings.rankNumbers) }))
}

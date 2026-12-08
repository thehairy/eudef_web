/*
 * Entwicklerportal › 06 Datenbank, Werkzeug Stufe 1 (nur Superuser, nur lesen): Datagrid, Schema, SQL-Konsole,
 * Protokoll, gespeicherte Abfragen.
 *
 * Alles Lesen läuft über einen eigenen Pool (3 Verbindungen, bremst das Portal nicht aus):
 * - mit NUXT_DATABASE_RO_URL über einen DB-Benutzer, der nur lesen darf (harte Grenze in der Datenbank),
 * - sonst über NUXT_DATABASE_URL; dann ist die Grenze eine Transaktion „START TRANSACTION READ ONLY“ (MySQL lehnt darin
 *   jedes Schreiben in echte Tabellen ab) und die Prüfung checkReadSql davor.
 * Jede Abfrage hat ein Zeitlimit (max_execution_time bzw. max_statement_time unter MariaDB, dazu ein Zeitgeber mit
 * KILL QUERY). Geschützte Spalten (Tokens, Sitzungs-IDs, IPs …) verlassen den Server nie: im Datagrid nicht gelesen,
 * in freiem SQL abgelehnt bzw. im Ergebnis ersetzt. Das Protokoll (db_query_log) schreibt der normale Portal-Benutzer.
 */
import { and, createDb, describeDatabaseUrl, desc, eq, formatSql, lt, or, schema as s, sql } from '@eudef/db'
import { tableArea } from '@eudef/db/areas'
import {
  checkReadSql, DB_BUNDLE_EXPAND, DB_CONSOLE, DB_FILTER_OPS, DB_PROTECTED_TEXT, type DbCell, type DbFilter, type DbLogKind, dbLabelColumn,
  explainSql, isProtectedColumn,
} from '@eudef/domain'
import { z } from 'zod'
import { connectionUrls, type DbConnectionKey, PORTAL_KEY } from './db-connections.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

type Pool = ReturnType<typeof createDb>['pool']
type Conn = Awaited<ReturnType<Pool['getConnection']>>

export const PORTAL_CONNECTION = PORTAL_KEY

/* ---------- Verbindung ---------- */

export interface ReadTarget {
  connection: DbConnectionKey
  /** Name der Verbindung für die Anzeige („Portal“, „Arma 3“ …) */
  label: string
  pool: Pool
  /** Benutzer und Datenbank für die Anzeige (ohne Passwort) */
  user: string
  database: string
  /** ro-user = eigener Lese-Benutzer; read-only-tx = Portal-Benutzer in einer READ-ONLY-Transaktion */
  mode: 'ro-user' | 'read-only-tx'
  flavor: 'mysql' | 'mariadb'
  version: string
}

const targets = new Map<DbConnectionKey, { sig: string, p: Promise<ReadTarget> }>()

function userAndDb(url: string): { user: string, database: string } {
  const d = describeDatabaseUrl(url)
  const m = /^([^@]*)@[^/]*\/([^ ]*)/.exec(d)
  return { user: m?.[1] ?? '?', database: m?.[2] ?? '?' }
}

/** Der Lese-Pool je Verbindung, einmal je Server-Prozess; ändern sich die Zugangsdaten, kommt ein neuer */
export function readTarget(connection: DbConnectionKey, url: string, mode: ReadTarget['mode'], label = connection): Promise<ReadTarget> {
  const sig = `${mode}|${url}|${label}`
  const known = targets.get(connection)
  if (known?.sig === sig) return known.p
  if (known) void known.p.then(t => t.pool.end()).catch(() => {})
  schemaCaches.delete(connection)
  const p = (async () => {
    const { pool } = createDb({ url, connectionLimit: 3 })
    const [rows] = await pool.query('SELECT VERSION() AS v') as unknown as [{ v: string }[]]
    const version = String(rows[0]?.v ?? '?')
    return { connection, label, pool, ...userAndDb(url), mode, flavor: /mariadb/i.test(version) ? 'mariadb' : 'mysql', version } satisfies ReadTarget
  })()
  p.catch(() => targets.delete(connection))
  targets.set(connection, { sig, p })
  return p
}

export async function useReadTarget(connection: DbConnectionKey = 'portal'): Promise<ReadTarget> {
  const cfg = useRuntimeConfig()
  const urls = await connectionUrls(useDb(), connection, { url: String(cfg.databaseUrl), roUrl: String(cfg.databaseRoUrl ?? '') }, String(cfg.secretKey ?? ''))
  if (!urls) throw new ServiceError(`Die Verbindung „${connection}“ ist nicht eingerichtet oder wurde entfernt (Reiter „Verbindungen“).`, 400)
  try {
    return await readTarget(connection, urls.readUrl, urls.mode, urls.label)
  }
  catch (e) {
    throw new ServiceError(`${urls.label}: Verbindung klappt nicht (${dbErrorText(e)}).`, 502)
  }
}

/** Schema einer Verbindung neu laden lassen (nach CREATE/ALTER/DROP im Schreibmodus) */
export function forgetSchema(connection: DbConnectionKey) {
  schemaCaches.delete(connection)
}

/** Lese-Pool und Schema-Zwischenspeicher einer Verbindung schließen (nach Ändern oder Entfernen im Reiter „Verbindungen“) */
export function forgetReadTarget(connection: DbConnectionKey) {
  const known = targets.get(connection)
  targets.delete(connection)
  schemaCaches.delete(connection)
  if (known) void known.p.then(t => t.pool.end()).catch(() => {})
}

/** Bereich einer Tabelle: im Portal aus der Schema-Datei, sonst der Name der Verbindung */
const areaOf = (t: ReadTarget, table: string) => (t.connection === PORTAL_CONNECTION ? tableArea(table) : t.label)

type FieldInfo = { name: string, orgName?: string, orgTable?: string, table?: string }

/**
 * Eine Abfrage lesend ausführen: Zeitlimit, READ-ONLY-Transaktion, danach zurückrollen. Bei Zeitüberschreitung bricht
 * ein zweiter Aufruf die Abfrage per KILL QUERY ab (gleicher Benutzer, braucht kein Sonderrecht).
 */
export async function runRead(t: ReadTarget, statement: string, params: unknown[] = []): Promise<{ rows: unknown[][], fields: FieldInfo[] }> {
  const conn: Conn = await t.pool.getConnection()
  let timer: ReturnType<typeof setTimeout> | undefined
  let killed = false
  try {
    await conn.query(t.flavor === 'mariadb'
      ? `SET SESSION max_statement_time = ${DB_CONSOLE.timeoutMs / 1000}`
      : `SET SESSION max_execution_time = ${DB_CONSOLE.timeoutMs}`)
    await conn.query('START TRANSACTION READ ONLY')
    timer = setTimeout(() => {
      killed = true
      t.pool.query(`KILL QUERY ${Number(conn.threadId)}`).catch(() => {})
    }, DB_CONSOLE.timeoutMs + 1500)
    const [rows, fields] = await conn.query({ sql: statement, values: params, rowsAsArray: true }) as unknown as [unknown[][] | { affectedRows?: number }, FieldInfo[] | undefined]
    return { rows: Array.isArray(rows) ? rows : [], fields: fields ?? [] }
  }
  catch (e) {
    const code = (e as { code?: string, errno?: number }).code
    const errno = (e as { errno?: number }).errno
    if (killed || code === 'ER_QUERY_TIMEOUT' || code === 'ER_QUERY_INTERRUPTED' || code === 'ER_STATEMENT_TIMEOUT' || errno === 3024 || errno === 1969) {
      throw new ServiceError(`Zeitlimit von ${DB_CONSOLE.timeoutMs / 1000} s überschritten, Abfrage abgebrochen.`, 400)
    }
    throw new ServiceError(dbErrorText(e), 400)
  }
  finally {
    clearTimeout(timer)
    await conn.query('ROLLBACK').catch(() => {})
    await conn.query(t.flavor === 'mariadb' ? 'SET SESSION max_statement_time = DEFAULT' : 'SET SESSION max_execution_time = DEFAULT').catch(() => {})
    conn.release()
  }
}

/** Fehlertext der Datenbank, gekürzt, ohne Zugangsdaten */
export function dbErrorText(e: unknown): string {
  const msg = String((e as { sqlMessage?: string, message?: string }).sqlMessage ?? (e as Error).message ?? e)
  return msg.replace(/'[^']*'@'[^']*'/g, '<Benutzer>').slice(0, 400)
}

/* ---------- Werte ---------- */

const BINARY_TYPES = /^(tiny|medium|long)?blob$|^(var)?binary/i
const LONG_TEXT_TYPES = /^(tiny|medium|long)?text$|^json$/i

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1).replace('.', ',')} KB`
  return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

/** Wert für den Browser: Datum als ISO, Binäres als Größe, lange Texte gekürzt */
export function toCell(v: unknown): DbCell {
  if (v === null || v === undefined) return null
  if (typeof v === 'number' || typeof v === 'boolean') return v
  if (typeof v === 'bigint') return v.toString()
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? String(v) : v.toISOString()
  if (Buffer.isBuffer(v)) return `‹binär ${fmtBytes(v.length)}›`
  const str = typeof v === 'object' ? JSON.stringify(v) : String(v)
  return str.length > DB_CONSOLE.cellMaxChars ? `${str.slice(0, DB_CONSOLE.cellMaxChars)}…` : str
}

/* ---------- Schema ---------- */

export interface DbColumn {
  name: string
  type: string
  dataType: string
  nullable: boolean
  default: string | null
  key: string
  extra: string
  protected: boolean
}
export interface DbFk {
  name: string
  table: string
  column: string
  refTable: string
  refColumn: string
  /** ON DELETE: CASCADE heißt, die Zeile gehört zur Zeile, auf die sie zeigt (zählt im Datensatz eine Ebene tiefer) */
  onDelete: string
}
export interface DbTableInfo {
  name: string
  area: string
  rows: number
  bytes: number
  protected: boolean
  /** Speicher-Engine (InnoDB, MyISAM …): ohne Transaktionen kein Probelauf */
  engine: string
}

type Rows<T> = { rows: T[] }

async function readObjects<T>(t: ReadTarget, statement: string, params: unknown[] = []): Promise<Rows<T>> {
  const { rows, fields } = await runRead(t, statement, params)
  return { rows: rows.map(r => Object.fromEntries(fields.map((f, i) => [f.name, r[i]])) as T) }
}

type SchemaCache = { at: number, tables: DbTableInfo[], columns: Map<string, DbColumn[]>, fks: DbFk[] }
const schemaCaches = new Map<DbConnectionKey, SchemaCache>()
const SCHEMA_TTL_MS = 60_000

/** Tabellen, Spalten und Fremdschlüssel der Datenbank (1 min im Speicher) */
export async function loadSchema(t: ReadTarget, fresh = false) {
  const cached = schemaCaches.get(t.connection)
  if (cached && !fresh && Date.now() - cached.at < SCHEMA_TTL_MS) return cached
  const [tables, cols, fks, rules] = await Promise.all([
    readObjects<{ TABLE_NAME: string, TABLE_ROWS: unknown, DATA_LENGTH: unknown, INDEX_LENGTH: unknown, ENGINE: unknown }>(t, `
      SELECT TABLE_NAME, TABLE_ROWS, DATA_LENGTH, INDEX_LENGTH, ENGINE FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME`),
    readObjects<{ TABLE_NAME: string, COLUMN_NAME: string, COLUMN_TYPE: string, DATA_TYPE: string, IS_NULLABLE: string, COLUMN_DEFAULT: unknown, COLUMN_KEY: string, EXTRA: string }>(t, `
      SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, DATA_TYPE, IS_NULLABLE, COLUMN_DEFAULT, COLUMN_KEY, EXTRA
      FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION`),
    readObjects<{ CONSTRAINT_NAME: string, TABLE_NAME: string, COLUMN_NAME: string, REFERENCED_TABLE_NAME: string, REFERENCED_COLUMN_NAME: string }>(t, `
      SELECT CONSTRAINT_NAME, TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME
      FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY TABLE_NAME, CONSTRAINT_NAME`),
    readObjects<{ CONSTRAINT_NAME: string, TABLE_NAME: string, DELETE_RULE: string }>(t, `
      SELECT CONSTRAINT_NAME, TABLE_NAME, DELETE_RULE FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE()`),
  ])
  const columns = new Map<string, DbColumn[]>()
  for (const c of cols.rows) {
    const list = columns.get(String(c.TABLE_NAME)) ?? []
    list.push({
      name: String(c.COLUMN_NAME),
      type: String(c.COLUMN_TYPE),
      dataType: String(c.DATA_TYPE).toLowerCase(),
      nullable: c.IS_NULLABLE === 'YES',
      default: c.COLUMN_DEFAULT === null || c.COLUMN_DEFAULT === undefined ? null : String(c.COLUMN_DEFAULT),
      key: String(c.COLUMN_KEY ?? ''),
      extra: String(c.EXTRA ?? ''),
      protected: isProtectedColumn(String(c.COLUMN_NAME)),
    })
    columns.set(String(c.TABLE_NAME), list)
  }
  const list: DbTableInfo[] = tables.rows.map(r => ({
    name: String(r.TABLE_NAME),
    area: areaOf(t, String(r.TABLE_NAME)),
    rows: Number(r.TABLE_ROWS ?? 0),
    bytes: Number(r.DATA_LENGTH ?? 0) + Number(r.INDEX_LENGTH ?? 0),
    protected: (columns.get(String(r.TABLE_NAME)) ?? []).some(c => c.protected),
    engine: String(r.ENGINE ?? ''),
  }))
  const fresh_: SchemaCache = {
    at: Date.now(),
    tables: list,
    columns,
    fks: fks.rows.map(f => ({
      name: String(f.CONSTRAINT_NAME),
      table: String(f.TABLE_NAME),
      column: String(f.COLUMN_NAME),
      refTable: String(f.REFERENCED_TABLE_NAME),
      refColumn: String(f.REFERENCED_COLUMN_NAME),
      onDelete: String(rules.rows.find(r => r.TABLE_NAME === f.TABLE_NAME && r.CONSTRAINT_NAME === f.CONSTRAINT_NAME)?.DELETE_RULE ?? ''),
    })),
  }
  schemaCaches.set(t.connection, fresh_)
  return fresh_
}

/** Bezeichner in Backticks (nur für Namen, die aus information_schema stammen) */
export const q = (name: string) => `\`${name.replace(/`/g, '``')}\``

function requireTable(schema: Awaited<ReturnType<typeof loadSchema>>, name: string): DbColumn[] {
  const cols = schema.columns.get(name)
  if (!cols || !schema.tables.some(t => t.name === name)) throw new ServiceError('Diese Tabelle gibt es nicht.', 404)
  return cols
}

export interface DbTableDetail {
  table: DbTableInfo & { engine: string, collation: string }
  columns: DbColumn[]
  indexes: { name: string, unique: boolean, columns: string[] }[]
  outgoing: DbFk[]
  incoming: DbFk[]
  createSql: string
}

/** Schema › Tabelle: Spalten, Indizes, Beziehungen, CREATE TABLE */
export async function loadTableDetail(t: ReadTarget, name: string): Promise<DbTableDetail> {
  const schema = await loadSchema(t)
  const columns = requireTable(schema, name)
  const [meta, idx, create] = await Promise.all([
    readObjects<{ ENGINE: string, TABLE_COLLATION: string }>(t, 'SELECT ENGINE, TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [name]),
    readObjects<{ INDEX_NAME: string, NON_UNIQUE: unknown, COLUMN_NAME: string }>(t, 'SELECT INDEX_NAME, NON_UNIQUE, COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY INDEX_NAME, SEQ_IN_INDEX', [name]),
    runRead(t, `SHOW CREATE TABLE ${q(name)}`),
  ])
  const indexes = new Map<string, { name: string, unique: boolean, columns: string[] }>()
  for (const r of idx.rows) {
    const i = indexes.get(r.INDEX_NAME) ?? { name: String(r.INDEX_NAME), unique: Number(r.NON_UNIQUE) === 0, columns: [] }
    i.columns.push(String(r.COLUMN_NAME))
    indexes.set(r.INDEX_NAME, i)
  }
  const info = schema.tables.find(x => x.name === name)!
  return {
    table: { ...info, engine: String(meta.rows[0]?.ENGINE ?? '?'), collation: String(meta.rows[0]?.TABLE_COLLATION ?? '?') },
    columns,
    indexes: [...indexes.values()].sort((a, b) => (a.name === 'PRIMARY' ? -1 : b.name === 'PRIMARY' ? 1 : a.name.localeCompare(b.name))),
    outgoing: schema.fks.filter(f => f.table === name),
    incoming: schema.fks.filter(f => f.refTable === name),
    createSql: String(create.rows[0]?.[1] ?? ''),
  }
}

/* ---------- Datagrid ---------- */

export const DbRowsQuery = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  size: z.coerce.number().int().refine(n => [25, 50, 100, 200].includes(n)).default(DB_CONSOLE.pageSize),
  sort: z.string().max(64).optional(),
  dir: z.enum(['asc', 'desc']).default('asc'),
  q: z.string().max(200).optional(),
  f: z.string().max(2000).optional(),
})
export type DbRowsQuery = z.infer<typeof DbRowsQuery>

export interface DbGridColumn {
  name: string
  type: string
  key: string
  nullable: boolean
  protected: boolean
  /** binär: Wert ist die Größe in Byte; lang: Text gekürzt */
  shape: 'plain' | 'binary' | 'long'
  /** Fremdschlüssel → Tabelle.Spalte */
  ref: { table: string, column: string } | null
}

export interface DbRowsResult {
  table: string
  area: string
  columns: DbGridColumn[]
  rows: DbCell[][]
  /** Fremdschlüssel-Spalte → Wert → Name der verknüpften Zeile */
  labels: Record<string, Record<string, string>>
  total: number
  page: number
  size: number
  sort: string | null
  dir: 'asc' | 'desc'
  ms: number
  statement: string
}

const escapeLike = (v: string) => v.replace(/[\\%_]/g, m => `\\${m}`)

/** Bedingung und Werte für einen Filter */
function filterSql(col: string, f: DbFilter): [string, ...unknown[]] {
  switch (f.op) {
    case 'contains': return [`CAST(${col} AS CHAR) LIKE ?`, `%${escapeLike(f.value ?? '')}%`]
    case 'eq': return [`${col} = ?`, f.value]
    case 'ne': return [`(${col} <> ? OR ${col} IS NULL)`, f.value]
    case 'gt': return [`${col} > ?`, f.value]
    case 'lt': return [`${col} < ?`, f.value]
    case 'null': return [`${col} IS NULL`]
    case 'notnull': return [`${col} IS NOT NULL`]
  }
}

/** Spalten einer Tabelle für die Anzeige: geschützt, binär, lang, Fremdschlüssel */
export function gridColumns(schema: Awaited<ReturnType<typeof loadSchema>>, name: string): DbGridColumn[] {
  const cols = requireTable(schema, name)
  const fkOf = new Map(schema.fks.filter(f => f.table === name).map(f => [f.column, f]))
  return cols.map(c => ({
    name: c.name,
    type: c.type,
    key: c.key,
    nullable: c.nullable,
    protected: c.protected,
    shape: BINARY_TYPES.test(c.dataType) ? 'binary' : LONG_TEXT_TYPES.test(c.dataType) ? 'long' : 'plain',
    ref: fkOf.has(c.name) ? { table: fkOf.get(c.name)!.refTable, column: fkOf.get(c.name)!.refColumn } : null,
  }))
}

/** SELECT-Liste: geschützte Spalten gar nicht lesen, BLOBs nur als Größe, lange Texte gekürzt */
function selectList(gridCols: readonly DbGridColumn[]): string[] {
  return gridCols.map((c) => {
    if (c.protected) return `NULL AS ${q(c.name)}`
    if (c.shape === 'binary') return `OCTET_LENGTH(${q(c.name)}) AS ${q(c.name)}`
    if (c.shape === 'long') return `SUBSTRING(${q(c.name)}, 1, ${DB_CONSOLE.cellMaxChars + 1}) AS ${q(c.name)}`
    return q(c.name)
  })
}

/** Eine Seite einer Tabelle: nur bekannte Spalten, geschützte gar nicht gelesen, BLOBs nur als Größe */
export async function loadRows(t: ReadTarget, name: string, query: DbRowsQuery, filters: readonly DbFilter[]): Promise<DbRowsResult> {
  const schema = await loadSchema(t)
  const gridCols = gridColumns(schema, name)
  const select = selectList(gridCols)
  const where: string[] = []
  const params: unknown[] = []
  const searchable = gridCols.filter(c => !c.protected && c.shape !== 'binary')
  const needle = query.q?.trim()
  if (needle) {
    where.push(`(${searchable.map(c => `CAST(${q(c.name)} AS CHAR) LIKE ?`).join(' OR ') || 'FALSE'})`)
    for (let i = 0; i < searchable.length; i++) params.push(`%${escapeLike(needle)}%`)
  }
  for (const f of filters) {
    const c = gridCols.find(x => x.name === f.column)
    if (!c || c.protected) throw new ServiceError(`Nach „${f.column}“ lässt sich nicht filtern.`, 400)
    const col = c.shape === 'binary' ? `OCTET_LENGTH(${q(c.name)})` : q(c.name)
    const [cond, ...vals] = filterSql(col, f)
    where.push(cond)
    params.push(...vals)
  }
  const pk = gridCols.filter(c => c.key === 'PRI').map(c => c.name)
  const sortCol = query.sort && gridCols.some(c => c.name === query.sort && !c.protected) ? query.sort : null
  const order = sortCol
    ? `${q(sortCol)} ${query.dir === 'desc' ? 'DESC' : 'ASC'}${pk.filter(p => p !== sortCol).map(p => `, ${q(p)}`).join('')}`
    : pk.map(p => q(p)).join(', ')
  const whereSql = where.length ? ` WHERE ${where.join(' AND ')}` : ''
  const offset = (query.page - 1) * query.size
  const statement = `SELECT ${select.join(', ')} FROM ${q(name)}${whereSql}${order ? ` ORDER BY ${order}` : ''} LIMIT ${query.size} OFFSET ${offset}`
  const t0 = performance.now()
  const [data, counted] = await Promise.all([
    runRead(t, statement, params),
    runRead(t, `SELECT COUNT(*) FROM ${q(name)}${whereSql}`, params),
  ])
  const rows = data.rows.map(r => r.map((v, i) => (gridCols[i]!.protected ? null : toCell(v))))
  const labels = await loadFkLabels(t, schema, gridCols, rows)
  return {
    table: name,
    area: areaOf(t, name),
    columns: gridCols,
    rows,
    labels,
    total: Number(counted.rows[0]?.[0] ?? 0),
    page: query.page,
    size: query.size,
    sort: sortCol,
    dir: query.dir,
    ms: Math.round(performance.now() - t0),
    statement: formatSql(statement, params),
  }
}

/** Namen für Fremdschlüssel einer Seite (Rang statt rank_id), je Spalte eine Abfrage */
async function loadFkLabels(t: ReadTarget, schema: Awaited<ReturnType<typeof loadSchema>>, cols: DbGridColumn[], rows: DbCell[][]) {
  const out: Record<string, Record<string, string>> = {}
  await Promise.all(cols.map(async (c, i) => {
    if (!c.ref) return
    const refCols = schema.columns.get(c.ref.table) ?? []
    const label = dbLabelColumn(refCols.filter(x => !x.protected && !BINARY_TYPES.test(x.dataType)).map(x => x.name))
    if (!label) return
    const values = [...new Set(rows.map(r => r[i]).filter((v): v is string | number => v !== null && typeof v !== 'boolean'))].slice(0, 200)
    if (!values.length) return
    const res = await runRead(t, `SELECT ${q(c.ref.column)}, ${q(label)} FROM ${q(c.ref.table)} WHERE ${q(c.ref.column)} IN (?)`, [values]).catch(() => null)
    if (!res) return
    out[c.name] = Object.fromEntries(res.rows.map(r => [String(r[0]), String(toCell(r[1]) ?? '')]))
  }))
  return out
}

/** Detail-Schublade: wie viele Zeilen anderer Tabellen auf diese Zeile zeigen (höchstens 15 Verweise) */
export async function loadIncomingCounts(t: ReadTarget, name: string, column: string, value: string) {
  const schema = await loadSchema(t)
  const cols = requireTable(schema, name)
  if (!cols.some(c => c.name === column)) throw new ServiceError('Diese Spalte gibt es nicht.', 400)
  const incoming = schema.fks.filter(f => f.refTable === name && f.refColumn === column).slice(0, 15)
  const counts = await Promise.all(incoming.map(async (f) => {
    const r = await runRead(t, `SELECT COUNT(*) FROM ${q(f.table)} WHERE ${q(f.column)} = ?`, [value]).catch(() => null)
    return { table: f.table, column: f.column, count: r ? Number(r.rows[0]?.[0] ?? 0) : null }
  }))
  return { refs: counts, more: schema.fks.filter(f => f.refTable === name && f.refColumn === column).length - incoming.length }
}

/* ---------- SQL-Konsole ---------- */

export const DbQueryInput = z.object({
  sql: z.string().max(DB_CONSOLE.sqlMaxChars + 100),
  mode: z.enum(['run', 'explain']).default('run'),
})

export interface DbQueryResult {
  ok: true
  kind: string
  columns: { name: string, protected: boolean }[]
  rows: DbCell[][]
  truncated: boolean
  ms: number
  logId: number
}

export type DbQueryRefusal = { ok: false, verdict: 'refused' | 'blocked' | 'error', reason: string, logId: number }

/** SQL-Konsole: prüfen, ausführen, protokollieren. Abgelehntes und Fehler kommen als Ergebnis zurück (mit Protokoll-Nr.) */
export async function runConsoleQuery(db: Db, t: ReadTarget, actor: Actor, input: z.infer<typeof DbQueryInput>): Promise<DbQueryResult | DbQueryRefusal> {
  const schema = await loadSchema(t)
  const protectedTables = new Set(schema.tables.filter(x => x.protected).map(x => x.name.toLowerCase()))
  const check = checkReadSql(input.sql, { protectedTables, structureInWriteMode: t.connection !== PORTAL_CONNECTION })
  if (!check.ok) {
    const logId = await logQuery(db, actor, { kind: check.verdict, statement: input.sql, note: check.reason, connection: t.connection })
    return { ok: false, verdict: check.verdict, reason: check.reason, logId }
  }
  if (input.mode === 'explain' && check.kind !== 'select') {
    const reason = 'Erklären geht nur für SELECT.'
    const logId = await logQuery(db, actor, { kind: 'refused', statement: input.sql, note: reason, connection: t.connection })
    return { ok: false, verdict: 'refused', reason, logId }
  }
  const statement = input.mode === 'explain' ? explainSql(check.sql) : check.sql
  const t0 = performance.now()
  try {
    const res = await runRead(t, statement)
    const ms = Math.round(performance.now() - t0)
    const columns = res.fields.map(f => ({ name: f.name, protected: isProtectedColumn(f.name) || (!!f.orgName && isProtectedColumn(f.orgName)) }))
    const truncated = check.cappedAt !== null && input.mode === 'run' && res.rows.length > check.cappedAt
    const rows = (truncated ? res.rows.slice(0, check.cappedAt!) : res.rows).map(r => r.map((v, i) => (columns[i]?.protected ? DB_PROTECTED_TEXT : toCell(v))))
    const logId = await logQuery(db, actor, { kind: input.mode === 'explain' ? 'explain' : 'read', statement: input.sql, rows: rows.length, durationMs: ms, connection: t.connection })
    return { ok: true, kind: check.kind, columns, rows, truncated, ms, logId }
  }
  catch (e) {
    const reason = e instanceof ServiceError ? e.message : dbErrorText(e)
    const logId = await logQuery(db, actor, { kind: 'error', statement: input.sql, note: reason, durationMs: Math.round(performance.now() - t0), connection: t.connection })
    return { ok: false, verdict: 'error', reason, logId }
  }
}

/* ---------- Protokoll ---------- */

export async function logQuery(db: Db, actor: Actor | null, e: { kind: DbLogKind, statement: string, tableName?: string, rows?: number, durationMs?: number, note?: string, connection?: DbConnectionKey }): Promise<number> {
  const [res] = await db.insert(s.dbQueryLog).values({
    at: new Date(),
    memberId: actor?.id ?? null,
    connection: e.connection ?? PORTAL_CONNECTION,
    kind: e.kind,
    statement: e.statement.slice(0, 60_000),
    tableName: e.tableName ?? null,
    rows: e.rows ?? null,
    durationMs: e.durationMs ?? null,
    note: e.note ? e.note.slice(0, 500) : null,
  })
  return Number((res as { insertId?: number }).insertId ?? 0)
}

export const DbLogQuery = z.object({
  kind: z.string().max(16).optional(),
  member: z.coerce.number().int().positive().optional(),
  q: z.string().max(200).optional(),
  before: z.coerce.number().int().positive().optional(),
})

const LOG_PAGE = 100

/** Protokoll, neueste zuerst, 100 je Seite (weiter mit `before` = kleinste gezeigte Nr.) */
export async function loadQueryLog(db: Db, query: z.infer<typeof DbLogQuery>) {
  const conds = []
  if (query.kind) conds.push(eq(s.dbQueryLog.kind, query.kind))
  if (query.member) conds.push(eq(s.dbQueryLog.memberId, query.member))
  if (query.before) conds.push(lt(s.dbQueryLog.id, query.before))
  if (query.q?.trim()) {
    const like = `%${escapeLike(query.q.trim())}%`
    conds.push(or(sql`${s.dbQueryLog.statement} LIKE ${like}`, sql`${s.dbQueryLog.note} LIKE ${like}`)!)
  }
  const where = conds.length ? sql.join(conds, sql` AND `) : undefined
  const rows = await db.select({
    id: s.dbQueryLog.id,
    at: s.dbQueryLog.at,
    memberId: s.dbQueryLog.memberId,
    callsign: s.member.callsign,
    connection: s.dbQueryLog.connection,
    kind: s.dbQueryLog.kind,
    statement: s.dbQueryLog.statement,
    tableName: s.dbQueryLog.tableName,
    rows: s.dbQueryLog.rows,
    durationMs: s.dbQueryLog.durationMs,
    note: s.dbQueryLog.note,
  }).from(s.dbQueryLog).leftJoin(s.member, eq(s.member.id, s.dbQueryLog.memberId)).where(where).orderBy(desc(s.dbQueryLog.id)).limit(LOG_PAGE + 1)
  const people = await db.selectDistinct({ id: s.member.id, callsign: s.member.callsign }).from(s.dbQueryLog).innerJoin(s.member, eq(s.member.id, s.dbQueryLog.memberId))
  return {
    entries: rows.slice(0, LOG_PAGE).map(r => ({ ...r, at: r.at.toISOString() })),
    more: rows.length > LOG_PAGE,
    people: people.sort((a, b) => a.callsign.localeCompare(b.callsign, 'de')),
  }
}

/** Tagesjob db:log-prune: Protokoll nach 180 Tagen löschen */
export async function pruneQueryLog(db: Db, now = new Date()): Promise<{ deleted: number, writes: number }> {
  const cutoff = new Date(now.getTime() - DB_CONSOLE.logKeepDays * 86_400_000)
  const [res] = await db.delete(s.dbQueryLog).where(lt(s.dbQueryLog.at, cutoff))
  const [w] = await db.delete(s.dbWriteLog).where(lt(s.dbWriteLog.at, cutoff))
  return { deleted: Number((res as { affectedRows?: number }).affectedRows ?? 0), writes: Number((w as { affectedRows?: number }).affectedRows ?? 0) }
}

/* ---------- Gespeicherte Abfragen ---------- */

export const DbSavedInput = z.object({
  name: z.string().trim().min(1).max(120),
  sql: z.string().trim().min(1).max(DB_CONSOLE.sqlMaxChars),
  shared: z.boolean().default(false),
})

/** Eigene und geteilte gespeicherte Abfragen */
export async function loadSavedQueries(db: Db, actor: Actor, connection: DbConnectionKey = 'portal') {
  const rows = await db.select({
    id: s.dbSavedQuery.id,
    name: s.dbSavedQuery.name,
    statement: s.dbSavedQuery.statement,
    shared: s.dbSavedQuery.shared,
    memberId: s.dbSavedQuery.memberId,
    callsign: s.member.callsign,
    updatedAt: s.dbSavedQuery.updatedAt,
  }).from(s.dbSavedQuery).leftJoin(s.member, eq(s.member.id, s.dbSavedQuery.memberId))
    .where(and(eq(s.dbSavedQuery.connection, connection), or(eq(s.dbSavedQuery.shared, true), eq(s.dbSavedQuery.memberId, actor.id))))
    .orderBy(s.dbSavedQuery.name)
  return rows.map(r => ({ ...r, mine: r.memberId === actor.id, updatedAt: r.updatedAt.toISOString() }))
}

export async function saveQuery(db: Db, actor: Actor, input: z.infer<typeof DbSavedInput>, id?: number, connection: DbConnectionKey = 'portal') {
  if (id) {
    const [row] = await db.select({ memberId: s.dbSavedQuery.memberId }).from(s.dbSavedQuery).where(eq(s.dbSavedQuery.id, id))
    if (!row) throw new ServiceError('Abfrage nicht gefunden.', 404)
    if (row.memberId !== actor.id) throw new ServiceError('Nur die eigene Abfrage lässt sich ändern.', 403)
    await db.update(s.dbSavedQuery).set({ name: input.name, statement: input.sql, shared: input.shared }).where(eq(s.dbSavedQuery.id, id))
    return { id }
  }
  const [res] = await db.insert(s.dbSavedQuery).values({ name: input.name, statement: input.sql, shared: input.shared, memberId: actor.id, connection })
  return { id: Number((res as { insertId?: number }).insertId) }
}

export async function deleteSavedQuery(db: Db, actor: Actor, id: number) {
  const [row] = await db.select({ memberId: s.dbSavedQuery.memberId }).from(s.dbSavedQuery).where(eq(s.dbSavedQuery.id, id))
  if (!row) throw new ServiceError('Abfrage nicht gefunden.', 404)
  if (row.memberId !== actor.id) throw new ServiceError('Nur die eigene Abfrage lässt sich löschen.', 403)
  await db.delete(s.dbSavedQuery).where(eq(s.dbSavedQuery.id, id))
  return { ok: true }
}

/* ---------- Kopf: Verbindung ---------- */

export async function loadConnectionInfo(t: ReadTarget) {
  const schema = await loadSchema(t)
  return {
    connection: t.connection,
    label: t.label,
    user: t.user,
    database: t.database,
    mode: t.mode,
    flavor: t.flavor,
    version: t.version,
    limits: { timeoutMs: DB_CONSOLE.timeoutMs, maxRows: DB_CONSOLE.maxRows, logKeepDays: DB_CONSOLE.logKeepDays },
    filterOps: DB_FILTER_OPS,
    tables: schema.tables,
    /** Für die Vervollständigung im Editor: Tabelle → Spalten (ohne geschützte) */
    completion: Object.fromEntries([...schema.columns].map(([tbl, cols]) => [tbl, cols.filter(c => !c.protected).map(c => c.name)])),
  }
}

/* ---------- Datensatz: alles zu einer Zeile ---------- */

export interface DbBundleGroup {
  table: string
  area: string
  /** Weg von der Wurzel, z. B. „participation.member_id“ oder „mission_slot.mission_id → participation.slot_id“ */
  via: string
  level: 1 | 2
  /** Ebene 1 mit ON DELETE CASCADE: gehört zur Wurzel */
  owned: boolean
  columns: DbGridColumn[]
  rows: DbCell[][]
  labels: Record<string, Record<string, string>>
  total: number
}
export interface DbBundle {
  root: { table: string, area: string, key: string, id: string, columns: DbGridColumn[], row: DbCell[], labels: Record<string, Record<string, string>>, label: string | null }
  groups: DbBundleGroup[]
  /** Verweise ohne Treffer (Tabelle.Spalte) */
  empty: string[]
  /** Tabellen über der Grenze, nicht geladen */
  skipped: string[]
  ms: number
  statements: number
}

export const DbBundleQuery = z.object({
  table: z.string().min(1).max(64),
  id: z.string().trim().min(1).max(64),
})

/**
 * Alles zu einer Zeile (z. B. Mitglied, Mission): die Zeile selbst, jede Tabelle, die per Fremdschlüssel auf sie zeigt
 * (Ebene 1), und für Tabellen, die ihr gehören (ON DELETE CASCADE, z. B. mission_slot), auch deren Verweise (Ebene 2).
 * Je Tabelle höchstens 100 Zeilen, insgesamt höchstens 60 Tabellen. Geschützte Spalten werden nicht gelesen.
 */
export async function loadBundle(t: ReadTarget, table: string, id: string): Promise<DbBundle> {
  const t0 = performance.now()
  const schema = await loadSchema(t)
  const rootCols = gridColumns(schema, table)
  const pk = rootCols.filter(c => c.key === 'PRI')
  if (pk.length !== 1) throw new ServiceError('Datensätze gehen nur für Tabellen mit einem einfachen Primärschlüssel.', 400)
  const key = pk[0]!.name
  let statements = 0
  const read = (sql: string, params: unknown[]) => {
    statements++
    return runRead(t, sql, params)
  }
  const rootRes = await read(`SELECT ${selectList(rootCols).join(', ')} FROM ${q(table)} WHERE ${q(key)} = ? LIMIT 1`, [id])
  const rootRow = rootRes.rows[0]
  if (!rootRow) throw new ServiceError(`In ${table} gibt es keine Zeile mit ${key} = ${id}.`, 404)
  const row = rootRow.map((v, i) => (rootCols[i]!.protected ? null : toCell(v)))
  const labelCol = dbLabelColumn(rootCols.filter(c => !c.protected && c.shape !== 'binary').map(c => c.name))
  const rootId = row[rootCols.findIndex(c => c.name === key)]

  const groups: DbBundleGroup[] = []
  const empty: string[] = []
  const skipped: string[] = []

  async function group(fkTable: string, column: string, values: readonly unknown[], via: string, level: 1 | 2, owned: boolean) {
    if (groups.length >= DB_CONSOLE.bundleGroups) {
      skipped.push(`${fkTable}.${column}`)
      return null
    }
    const cols = gridColumns(schema, fkTable)
    const cond = values.length === 1 ? `${q(column)} = ?` : `${q(column)} IN (?)`
    const param = values.length === 1 ? values[0] : values
    const fkPk = cols.filter(c => c.key === 'PRI').map(c => q(c.name)).join(', ')
    const data = await read(`SELECT ${selectList(cols).join(', ')} FROM ${q(fkTable)} WHERE ${cond}${fkPk ? ` ORDER BY ${fkPk}` : ''} LIMIT ${DB_CONSOLE.bundleRows}`, [param])
    // Zählen nur, wenn die Grenze erreicht ist
    const total = data.rows.length < DB_CONSOLE.bundleRows ? data.rows.length : Number((await read(`SELECT COUNT(*) FROM ${q(fkTable)} WHERE ${cond}`, [param])).rows[0]?.[0] ?? 0)
    if (!total) {
      empty.push(via)
      return null
    }
    const rows = data.rows.map(r => r.map((v, i) => (cols[i]!.protected ? null : toCell(v))))
    const g: DbBundleGroup = { table: fkTable, area: areaOf(t, fkTable), via, level, owned, columns: cols, rows, labels: await loadFkLabels(t, schema, cols, rows), total }
    groups.push(g)
    return g
  }

  // Ebene 1: alles, was auf die Wurzel zeigt
  const level1 = schema.fks.filter(f => f.refTable === table && f.refColumn === key)
  const owned: { fk: DbFk, key: string }[] = []
  const expand = DB_BUNDLE_EXPAND[table] ?? []
  // je drei Verweise gleichzeitig (so viele Verbindungen hat der Lese-Pool), Reihenfolge bleibt
  for (let i = 0; i < level1.length; i += 3) {
    await Promise.all(level1.slice(i, i + 3).map(async (f) => {
      const isOwned = f.table !== table && (f.onDelete === 'CASCADE' || expand.includes(f.table))
      const g = await group(f.table, f.column, [rootId], `${f.table}.${f.column}`, 1, isOwned)
      const childPk = schema.columns.get(f.table)?.filter(c => c.key === 'PRI') ?? []
      if (g && isOwned && childPk.length === 1) owned.push({ fk: f, key: childPk[0]!.name })
    }))
  }
  owned.sort((a, b) => level1.indexOf(a.fk) - level1.indexOf(b.fk))
  groups.sort((a, b) => a.level - b.level || level1.findIndex(f => f.table === a.table) - level1.findIndex(f => f.table === b.table))
  // Ebene 2: was auf die Zeilen zeigt, die der Wurzel gehören (alle Schlüssel, nicht nur die 100 gezeigten)
  for (const { fk, key: childKey } of owned) {
    const keys = await read(`SELECT ${q(childKey)} FROM ${q(fk.table)} WHERE ${q(fk.column)} = ? LIMIT ${DB_CONSOLE.bundleKeys}`, [rootId])
    const values = keys.rows.map(r => r[0])
    if (!values.length) continue
    for (const f of schema.fks.filter(x => x.refTable === fk.table && x.refColumn === childKey && x.table !== table)) {
      await group(f.table, f.column, values, `${fk.table}.${fk.column} → ${f.table}.${f.column}`, 2, false)
    }
  }

  return {
    root: {
      table,
      area: areaOf(t, table),
      key,
      id: String(rootId),
      columns: rootCols,
      row,
      labels: await loadFkLabels(t, schema, rootCols, [row]),
      label: labelCol ? String(row[rootCols.findIndex(c => c.name === labelCol)] ?? '') || null : null,
    },
    groups,
    empty,
    skipped,
    ms: Math.round(performance.now() - t0),
    statements,
  }
}

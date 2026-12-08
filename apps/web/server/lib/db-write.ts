/**
 * Entwicklerportal › 06 Datenbank, Stufe 2: Schreiben. Nur Personen auf der Freigabeliste (setting dev.dbWriters,
 * im Entwicklerportal pflegbar), nur im Schreibmodus (15 Minuten, mit Grund). Jede Änderung läuft erst als Probelauf
 * (in einer Transaktion ausgeführt und zurückgerollt), dann auf Knopfdruck echt; ab 100 Zeilen oder ohne WHERE muss
 * der Tabellenname eingetippt werden. Mehr als 1.000 Zeilen auf einmal nur per Migration. Vorher/Nachher landet in
 * db_write_log, daraus „Rückgängig“ (nur wenn die Zeilen seither niemand geändert hat). Struktur bleibt gesperrt.
 *
 * Verbindung: Portal = der Portal-Benutzer aus NUXT_DATABASE_URL, Arma 3 = die im Portal hinterlegten Zugangsdaten
 * (je ein eigener kleiner Pool). Das Protokoll steht immer in der Portal-Datenbank: beim Portal in derselben
 * Transaktion, bei Arma direkt nach dem COMMIT (zwei Datenbanken, daher nicht in einem Schritt). Die Textprüfung lässt
 * nur einfache UPDATE/DELETE/INSERT auf eine Tabelle durch; DDL ist schon dort gesperrt.
 */
import { createDb, desc, eq, inArray, schema as s } from '@eudef/db'
import { checkWriteSql, DB_CONSOLE, DB_WRITE, type DbCell, dbWriteNeedsConfirm, type DbWriteKind } from '@eudef/domain'
import { z } from 'zod'
import { type DbColumn, dbErrorText, loadSchema, logQuery, q, toCell, useReadTarget } from './db-console.ts'
import { connectionUrls, DbConnectionParam, type DbConnectionKey, dbWritersKey, loadWriterIds, PORTAL_KEY } from './db-connections.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

type Pool = ReturnType<typeof createDb>['pool']
type Conn = Awaited<ReturnType<Pool['getConnection']>>
type Row = Record<string, unknown>

/* ---------- Freigabe und Schreibmodus ---------- */

const WRITERS_KEY = dbWritersKey
const modeKey = (memberId: number) => `dev.dbWriteMode.${memberId}`

async function settingValue(db: Db, key: string): Promise<unknown> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, key))
  return row?.value ?? null
}
async function putSetting(db: Db, actorId: number, key: string, value: unknown) {
  await db.insert(s.setting).values({ key, value, updatedById: actorId }).onDuplicateKeyUpdate({ set: { value, updatedById: actorId } })
}

export { loadWriterIds }

export interface WriteMode { until: string, reason: string }

async function loadMode(db: Db, memberId: number, now: Date): Promise<WriteMode | null> {
  const v = await settingValue(db, modeKey(memberId)) as Partial<WriteMode> | null
  return v?.until && Date.parse(v.until) > now.getTime() ? { until: v.until, reason: String(v.reason ?? '') } : null
}

/** Stand für die Seite: darf ich schreiben, läuft mein Schreibmodus, wer steht auf der Liste, wen kann man hinzufügen */
export async function loadWriteAccess(db: Db, actor: Actor, now = new Date()) {
  const ids = await loadWriterIds(db)
  const supers = await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(eq(s.member.isSuperuser, true)).orderBy(s.member.callsign)
  const writer = ids.includes(actor.id)
  return {
    writer,
    mode: writer ? await loadMode(db, actor.id, now) : null,
    writers: supers.filter(m => ids.includes(m.id)),
    /** Liste ändern: wer drauf steht; ist sie leer, jeder Superuser (der Erste trägt sich ein) */
    canManage: writer || ids.length === 0,
    candidates: supers,
    limits: { maxRows: DB_WRITE.maxRows, confirmFrom: DB_WRITE.confirmFrom, modeMinutes: DB_WRITE.modeMinutes },
  }
}

export const DbWritersInput = z.object({ ids: z.array(z.number().int().positive()).max(50) })

export async function saveWriters(db: Db, actor: Actor, input: z.infer<typeof DbWritersInput>) {
  const current = await loadWriterIds(db)
  if (current.length && !current.includes(actor.id)) throw new ServiceError('Die Liste ändern nur Personen, die selbst schreiben dürfen.', 403)
  const ids = [...new Set(input.ids)]
  if (ids.length) {
    const supers = await db.select({ id: s.member.id }).from(s.member).where(inArray(s.member.id, ids))
    const superIds = new Set((await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.isSuperuser, true))).map(m => m.id))
    if (supers.length !== ids.length || ids.some(i => !superIds.has(i))) throw new ServiceError('Schreiben dürfen nur Superuser.', 400)
  }
  await putSetting(db, actor.id, WRITERS_KEY, { ids })
  // Wer von der Liste fliegt, verliert auch einen laufenden Schreibmodus
  for (const gone of current.filter(i => !ids.includes(i))) await db.delete(s.setting).where(eq(s.setting.key, modeKey(gone)))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'db.writers', entity: 'setting', entityId: WRITERS_KEY, data: { before: current, after: ids } })
  return { ids }
}

export const DbWriteModeInput = z.object({ reason: z.string().trim().min(DB_WRITE.reasonMin, 'Bitte kurz sagen, wozu.').max(DB_WRITE.reasonMax) })

export async function startWriteMode(db: Db, actor: Actor, input: z.infer<typeof DbWriteModeInput>, now = new Date()): Promise<WriteMode> {
  if (!(await loadWriterIds(db)).includes(actor.id)) throw new ServiceError('Du stehst nicht auf der Liste derer, die schreiben dürfen.', 403)
  const mode = { until: new Date(now.getTime() + DB_WRITE.modeMinutes * 60_000).toISOString(), reason: input.reason }
  await putSetting(db, actor.id, modeKey(actor.id), mode)
  await logQuery(db, actor, { kind: 'write', statement: `Schreibmodus an (${DB_WRITE.modeMinutes} min)`, note: input.reason })
  return mode
}

export async function endWriteMode(db: Db, actor: Actor) {
  await db.delete(s.setting).where(eq(s.setting.key, modeKey(actor.id)))
}

async function requireWriteMode(db: Db, actor: Actor, now: Date): Promise<WriteMode> {
  if (!(await loadWriterIds(db)).includes(actor.id)) throw new ServiceError('Du stehst nicht auf der Liste derer, die schreiben dürfen.', 403)
  const mode = await loadMode(db, actor.id, now)
  if (!mode) throw new ServiceError('Der Schreibmodus ist aus oder abgelaufen. Bitte neu starten.', 409)
  return mode
}

/* ---------- Verbindung ---------- */

const writePools = new Map<DbConnectionKey, { url: string, pool: Pool }>()

/** Schreib-Pool je Verbindung; ändern sich die Zugangsdaten, kommt ein neuer */
async function useWritePool(connection: DbConnectionKey): Promise<{ pool: Pool }> {
  const cfg = useRuntimeConfig()
  const urls = await connectionUrls(useDb(), connection, { url: String(cfg.databaseUrl), roUrl: String(cfg.databaseRoUrl ?? '') }, String(cfg.secretKey ?? ''))
  if (!urls) throw new ServiceError(`Die Verbindung „${connection}“ ist nicht eingerichtet oder wurde entfernt (Reiter „Verbindungen“).`, 400)
  const known = writePools.get(connection)
  if (known?.url === urls.writeUrl) return known
  if (known) void known.pool.end().catch(() => {})
  const { pool } = createDb({ url: urls.writeUrl, connectionLimit: 2 })
  const next = { url: urls.writeUrl, pool }
  writePools.set(connection, next)
  return next
}

/** Schreib-Pool einer Verbindung schließen (nach Ändern oder Entfernen im Reiter „Verbindungen“) */
export function forgetWritePool(connection: DbConnectionKey) {
  const known = writePools.get(connection)
  writePools.delete(connection)
  if (known) void known.pool.end().catch(() => {})
}

/** Eine Transaktion mit Zeitlimit (KILL QUERY nach 10 s); `fn` entscheidet über COMMIT, sonst ROLLBACK */
async function inTransaction<T>(connection: DbConnectionKey, fn: (conn: Conn) => Promise<{ commit: boolean, value: T }>): Promise<T> {
  const wp = await useWritePool(connection)
  const conn: Conn = await wp.pool.getConnection()
  let timer: ReturnType<typeof setTimeout> | undefined
  let killed = false
  let done = false
  try {
    await conn.query('START TRANSACTION')
    timer = setTimeout(() => {
      killed = true
      wp.pool.query(`KILL QUERY ${Number(conn.threadId)}`).catch(() => {})
    }, DB_CONSOLE.timeoutMs)
    const { commit, value } = await fn(conn)
    await conn.query(commit ? 'COMMIT' : 'ROLLBACK')
    done = true
    return value
  }
  catch (e) {
    if (e instanceof ServiceError) throw e
    if (killed) throw new ServiceError(`Zeitlimit von ${DB_CONSOLE.timeoutMs / 1000} s überschritten, nichts geändert.`, 400)
    throw new ServiceError(dbErrorText(e), 400)
  }
  finally {
    clearTimeout(timer)
    if (!done) await conn.query('ROLLBACK').catch(() => {})
    conn.release()
  }
}

async function rowsOf(conn: Conn, statement: string, values: unknown[] = []): Promise<Row[]> {
  const [rows] = await conn.query({ sql: statement, values, dateStrings: true }) as unknown as [Row[]]
  return Array.isArray(rows) ? rows : []
}

/* ---------- Werte ---------- */

/** Für db_write_log: Binärdaten als { $b64 }, Zahlen groß als Text, Rest wie geliefert (Zeiten als Text) */
function snap(v: unknown): unknown {
  if (Buffer.isBuffer(v)) return { $b64: v.toString('base64') }
  if (typeof v === 'bigint') return v.toString()
  return v
}
function snapRow(r: Row): Row {
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, snap(v)]))
}
/** Zurück in einen Parameter für die Datenbank */
function unsnap(v: unknown, col: DbColumn | undefined): unknown {
  if (v && typeof v === 'object' && '$b64' in (v as object)) return Buffer.from(String((v as { $b64: string }).$b64), 'base64')
  if (col?.dataType === 'json' && v !== null && typeof v === 'object') return JSON.stringify(v)
  return v
}
/** Vergleich unabhängig von der Reihenfolge der Schlüssel (JSON-Spalten sortiert die Datenbank selbst um) */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${stable((v as Row)[k])}`).join(',')}}`
  return JSON.stringify(v ?? null)
}
const sameRow = (a: Row, b: Row) => stable(a) === stable(b)

/** Für die Seite: geschützte Spalten leer, Binärdaten als Größe, JSON als Text */
function viewRow(cols: readonly DbColumn[], r: Row): DbCell[] {
  return cols.map((c) => {
    if (c.protected) return null
    const v = r[c.name]
    if (v && typeof v === 'object' && '$b64' in (v as object)) return `‹binär ${Buffer.from(String((v as { $b64: string }).$b64), 'base64').length} B›`
    if (v !== null && typeof v === 'object' && !Buffer.isBuffer(v)) return JSON.stringify(v)
    return toCell(Buffer.isBuffer(v) ? v : v)
  })
}

interface TableMeta { name: string, columns: DbColumn[], key: string[], autoKey: boolean }

async function tableMeta(connection: DbConnectionKey, name: string): Promise<TableMeta> {
  const schema = await loadSchema(await useReadTarget(connection))
  const real = schema.tables.find(t => t.name === name) ?? schema.tables.find(t => t.name.toLowerCase() === name.toLowerCase())
  if (!real) throw new ServiceError(`Die Tabelle ${name} gibt es nicht.`, 404)
  const columns = schema.columns.get(real.name) ?? []
  const key = columns.filter(c => c.key === 'PRI').map(c => c.name)
  if (!key.length) throw new ServiceError(`${real.name} hat keinen Primärschlüssel; Änderungen ließen sich nicht rückgängig machen.`, 400)
  return { name: real.name, columns, key, autoKey: key.length === 1 && /auto_increment/i.test(columns.find(c => c.name === key[0])?.extra ?? '') }
}

/** WHERE-Teil für eine Liste von Schlüsseln */
function keyWhere(meta: TableMeta, rows: readonly Row[]): { where: string, values: unknown[] } {
  if (meta.key.length === 1) return { where: `${q(meta.key[0]!)} IN (?)`, values: [rows.map(r => unsnap(r[meta.key[0]!], undefined))] }
  return {
    where: `(${meta.key.map(q).join(', ')}) IN (${rows.map(() => `(${meta.key.map(() => '?').join(', ')})`).join(', ')})`,
    values: rows.flatMap(r => meta.key.map(k => unsnap(r[k], undefined))),
  }
}
const keyOf = (meta: TableMeta, r: Row) => JSON.stringify(meta.key.map(k => r[k]))

interface WriteLogEntry { at: Date, memberId: number, connection: DbConnectionKey, table: string, kind: string, statement: string, reason: string, rows: number, key: string[], before: Row[], after: Row[], undoOf?: number }

async function insertWriteLog(exec: Conn | Pool, e: WriteLogEntry): Promise<number> {
  const [res] = await (exec as Conn).query(
    'INSERT INTO `db_write_log` (`at`, `member_id`, `connection`, `table_name`, `kind`, `statement`, `reason`, `rows`, `key_columns`, `before`, `after`, `undo_of`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [e.at, e.memberId, e.connection, e.table, e.kind, e.statement, e.reason.slice(0, 300), e.rows, JSON.stringify(e.key), JSON.stringify(e.before), JSON.stringify(e.after), e.undoOf ?? null],
  ) as unknown as [{ insertId: number }]
  return Number(res.insertId)
}

/**
 * Protokoll der Änderung. Portal: in derselben Transaktion (geht die Änderung durch, steht sie auch drin).
 * Andere Verbindungen: null hier, `writeLogAfter` trägt sie nach dem COMMIT in die Portal-Datenbank ein.
 */
async function writeLogInTx(conn: Conn, e: WriteLogEntry): Promise<number | null> {
  return e.connection === PORTAL_KEY ? insertWriteLog(conn, e) : null
}
async function writeLogAfter(e: WriteLogEntry, id: number | null): Promise<number> {
  if (id !== null) return id
  return insertWriteLog((await useWritePool(PORTAL_KEY)).pool, e)
}

/* ---------- Ändern per SQL ---------- */

export const DbWriteInput = z.object({
  sql: z.string().min(1).max(DB_CONSOLE.sqlMaxChars),
  dryRun: z.boolean().default(true),
  /** Zeilenzahl aus dem Probelauf: weicht sie ab, wird nichts geändert */
  expect: z.number().int().min(0).optional(),
  /** Eingetippter Tabellenname, wenn verlangt */
  confirm: z.string().max(64).optional(),
})

export interface DbWritePreview {
  columns: { name: string, protected: boolean }[]
  /** je Zeile davor und danach (gekürzt auf 50), null = gab es nicht */
  rows: { before: DbCell[] | null, after: DbCell[] | null }[]
  /** Spalten, die sich in mindestens einer Zeile ändern */
  changed: string[]
}
export type DbWriteResult
  = | { ok: true, dryRun: boolean, kind: DbWriteKind, table: string, rows: number, needsConfirm: boolean, preview: DbWritePreview, writeId: number | null, ms: number }
    | { ok: false, verdict: 'refused' | 'blocked' | 'error', reason: string }

function preview(meta: TableMeta, before: readonly Row[], after: readonly Row[]): DbWritePreview {
  const afterByKey = new Map(after.map(r => [keyOf(meta, r), r]))
  const beforeKeys = new Set(before.map(r => keyOf(meta, r)))
  const pairs = [
    ...before.map(b => ({ b, a: afterByKey.get(keyOf(meta, b)) ?? null })),
    ...after.filter(a => !beforeKeys.has(keyOf(meta, a))).map(a => ({ b: null as Row | null, a })),
  ]
  const changed = meta.columns.filter(c => !c.protected && pairs.some(p => !p.a || !p.b || JSON.stringify(p.a[c.name]) !== JSON.stringify(p.b[c.name]))).map(c => c.name)
  return {
    columns: meta.columns.map(c => ({ name: c.name, protected: c.protected })),
    rows: pairs.slice(0, 50).map(p => ({ before: p.b ? viewRow(meta.columns, p.b) : null, after: p.a ? viewRow(meta.columns, p.a) : null })),
    changed,
  }
}

/** Probelauf oder echte Änderung einer UPDATE/DELETE/INSERT-Anweisung */
export async function runWrite(db: Db, actor: Actor, input: z.infer<typeof DbWriteInput>, now = new Date(), connection: DbConnectionKey = 'portal'): Promise<DbWriteResult> {
  const mode = await requireWriteMode(db, actor, now)
  const check = checkWriteSql(input.sql)
  if (!check.ok) {
    await logQuery(db, actor, { kind: check.verdict, statement: input.sql, note: check.reason, connection })
    return { ok: false, verdict: check.verdict, reason: check.reason }
  }
  const meta = await tableMeta(connection, check.table)
  if (check.kind === 'insert' && !meta.autoKey) {
    return { ok: false, verdict: 'refused', reason: `INSERT nur in Tabellen mit automatischer ID; ${meta.name} hat ${meta.key.join(', ')} als Schlüssel.` }
  }
  const t0 = performance.now()
  try {
    const out = await inTransaction(connection, async (conn) => {
      let before: Row[] = []
      if (check.kind !== 'insert') {
        const hasLimit = /\bLIMIT\b/i.test(check.tail)
        before = (await rowsOf(conn, `SELECT * FROM ${q(meta.name)}${check.tail ? ` ${check.tail}` : ''}${hasLimit ? '' : ` LIMIT ${DB_WRITE.maxRows + 1}`} FOR UPDATE`)).map(snapRow)
        if (before.length > DB_WRITE.maxRows) throw new ServiceError(`Mehr als ${DB_WRITE.maxRows} Zeilen auf einmal gehen nur per Migration.`, 400)
      }
      const [res] = await conn.query(check.sql) as unknown as [{ affectedRows?: number, insertId?: number }]
      let after: Row[] = []
      let rows = before.length
      if (check.kind === 'update' && before.length) {
        const kw = keyWhere(meta, before)
        after = (await rowsOf(conn, `SELECT * FROM ${q(meta.name)} WHERE ${kw.where}`, kw.values)).map(snapRow)
      }
      if (check.kind === 'insert') {
        rows = Number(res.affectedRows ?? 0)
        if (rows > DB_WRITE.maxRows) throw new ServiceError(`Mehr als ${DB_WRITE.maxRows} Zeilen auf einmal gehen nur per Migration.`, 400)
        const first = Number(res.insertId ?? 0)
        after = rows ? (await rowsOf(conn, `SELECT * FROM ${q(meta.name)} WHERE ${q(meta.key[0]!)} BETWEEN ? AND ? ORDER BY ${q(meta.key[0]!)}`, [first, first + rows - 1])).map(snapRow) : []
      }
      const needsConfirm = dbWriteNeedsConfirm(check, rows)
      if (input.dryRun) return { commit: false, value: { rows, before, after, needsConfirm, log: null as WriteLogEntry | null, writeId: null as number | null } }
      if (input.expect === undefined || input.expect !== rows) {
        throw new ServiceError(`Seit dem Probelauf hat sich etwas geändert (jetzt ${rows} statt ${input.expect ?? '?'} Zeilen). Bitte erneut prüfen.`, 409)
      }
      if (needsConfirm && input.confirm?.trim() !== meta.name) throw new ServiceError(`Zum Bestätigen bitte „${meta.name}“ eintippen.`, 400)
      const log: WriteLogEntry = { at: now, memberId: actor.id, connection, table: meta.name, kind: check.kind, statement: check.sql, reason: mode.reason, rows, key: meta.key, before, after }
      return { commit: true, value: { rows, before, after, needsConfirm, log: log as WriteLogEntry | null, writeId: await writeLogInTx(conn, log) } }
    })
    if (out.log) out.writeId = await writeLogAfter(out.log, out.writeId)
    const ms = Math.round(performance.now() - t0)
    await logQuery(db, actor, { kind: input.dryRun ? 'dryrun' : 'write', statement: check.sql, tableName: meta.name, rows: out.rows, durationMs: ms, note: input.dryRun ? undefined : `Änderung #${out.writeId} · ${mode.reason}`, connection })
    return { ok: true, dryRun: input.dryRun, kind: check.kind, table: meta.name, rows: out.rows, needsConfirm: out.needsConfirm, preview: preview(meta, out.before, out.after), writeId: out.writeId, ms }
  }
  catch (e) {
    const reason = e instanceof ServiceError ? e.message : dbErrorText(e)
    await logQuery(db, actor, { kind: 'error', statement: check.sql, tableName: meta.name, note: reason, connection })
    if (e instanceof ServiceError && e.status === 409) throw e
    return { ok: false, verdict: 'error', reason }
  }
}

/* ---------- Ändern im Datagrid ---------- */

const CellValue = z.union([z.string().max(65_535), z.number(), z.boolean(), z.null()])
export const DbEditInput = z.object({
  table: z.string().min(1).max(64),
  changes: z.array(z.object({
    /** Primärschlüssel der Zeile */
    key: z.record(z.string(), CellValue),
    /** neue Werte */
    set: z.record(z.string(), CellValue),
    /** Werte, wie sie im Grid standen (Prüfung: hat sie seither jemand geändert?) */
    old: z.record(z.string(), CellValue),
  })).min(1).max(50),
})

/** ISO-Zeit aus dem Grid (2026-12-07T22:30:19.000Z) in die Schreibweise der Datenbank */
function dbValue(v: string | number | boolean | null, col: DbColumn): unknown {
  if (typeof v === 'string' && /^(datetime|timestamp)$/.test(col.dataType) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(v)) {
    return v.replace('T', ' ').replace('Z', '')
  }
  return v
}

/** Einzelne Felder ändern (Seitenfeld im Datagrid): je Zeile UPDATE … WHERE Schlüssel, nur wenn die alten Werte noch stimmen */
export async function editRows(db: Db, actor: Actor, input: z.infer<typeof DbEditInput>, now = new Date(), connection: DbConnectionKey = 'portal') {
  const mode = await requireWriteMode(db, actor, now)
  const meta = await tableMeta(connection, input.table)
  const colOf = new Map(meta.columns.map(c => [c.name, c]))
  for (const ch of input.changes) {
    for (const k of meta.key) if (!(k in ch.key)) throw new ServiceError(`Schlüssel ${k} fehlt.`, 400)
    for (const name of [...Object.keys(ch.set), ...Object.keys(ch.old)]) {
      const c = colOf.get(name)
      if (!c) throw new ServiceError(`Spalte ${name} gibt es nicht.`, 400)
      if (c.protected) throw new ServiceError(`Die Spalte „${name}“ ist geschützt.`, 400)
      if (/blob|binary/i.test(c.dataType)) throw new ServiceError(`Binärdaten (${name}) lassen sich hier nicht ändern.`, 400)
    }
    if (!Object.keys(ch.set).length) throw new ServiceError('Nichts geändert.', 400)
  }
  const statements: string[] = []
  const t0 = performance.now()
  const out = await inTransaction(connection, async (conn) => {
    const before: Row[] = []
    const after: Row[] = []
    for (const ch of input.changes) {
      const keyCond = meta.key.map(k => `${q(k)} = ?`).join(' AND ')
      const keyVals = meta.key.map(k => dbValue(ch.key[k]!, colOf.get(k)!))
      const oldCond = Object.keys(ch.old).map(c => `${q(c)} <=> ?`).join(' AND ')
      const oldVals = Object.entries(ch.old).map(([c, v]) => dbValue(v, colOf.get(c)!))
      const [row] = await rowsOf(conn, `SELECT * FROM ${q(meta.name)} WHERE ${keyCond} FOR UPDATE`, keyVals)
      if (!row) throw new ServiceError('Die Zeile gibt es nicht mehr.', 409)
      // Lange Texte zeigt das Grid gekürzt: der Vergleich nimmt dann nur den Anfang
      const still = oldCond ? await rowsOf(conn, `SELECT 1 FROM ${q(meta.name)} WHERE ${keyCond} AND ${oldCond}`, [...keyVals, ...oldVals]) : [{}]
      if (!still.length) throw new ServiceError('Jemand hat die Zeile inzwischen geändert. Bitte neu laden.', 409)
      const setSql = Object.keys(ch.set).map(c => `${q(c)} = ?`).join(', ')
      const setVals = Object.entries(ch.set).map(([c, v]) => dbValue(v, colOf.get(c)!))
      statements.push(formatStatement(`UPDATE ${q(meta.name)} SET ${setSql} WHERE ${keyCond}`, [...setVals, ...keyVals]))
      await conn.query(`UPDATE ${q(meta.name)} SET ${setSql} WHERE ${keyCond}`, [...setVals, ...keyVals])
      const [now2] = await rowsOf(conn, `SELECT * FROM ${q(meta.name)} WHERE ${keyCond}`, keyVals)
      before.push(snapRow(row))
      after.push(snapRow(now2!))
    }
    const log: WriteLogEntry = { at: now, memberId: actor.id, connection, table: meta.name, kind: 'edit', statement: statements.join(';\n'), reason: mode.reason, rows: before.length, key: meta.key, before, after }
    return { commit: true, value: { log, writeId: await writeLogInTx(conn, log), before, after } }
  })
  const writeId = await writeLogAfter(out.log, out.writeId)
  const ms = Math.round(performance.now() - t0)
  await logQuery(db, actor, { kind: 'write', statement: statements.join(';\n'), tableName: meta.name, rows: out.before.length, durationMs: ms, note: `Änderung #${writeId} (Datagrid) · ${mode.reason}`, connection })
  return { writeId, rows: out.before.length, preview: preview(meta, out.before, out.after) }
}

function formatStatement(statement: string, values: unknown[]): string {
  let i = 0
  return statement.replace(/\?/g, () => {
    const v = values[i++]
    return v === null || v === undefined ? 'NULL' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, '\'\'')}'`
  })
}

/* ---------- Rückgängig ---------- */

/** Eine Änderung zurücknehmen, wenn die Zeilen seither unverändert sind (sonst nichts tun und sagen, warum) */
export async function undoWrite(db: Db, actor: Actor, id: number, now = new Date()) {
  const mode = await requireWriteMode(db, actor, now)
  const [w] = await db.select().from(s.dbWriteLog).where(eq(s.dbWriteLog.id, id))
  if (!w) throw new ServiceError('Diese Änderung gibt es nicht.', 404)
  if (w.undoneAt) throw new ServiceError('Diese Änderung ist schon zurückgenommen.', 409)
  if (w.kind === 'undo') throw new ServiceError('Eine Rücknahme lässt sich nicht zurücknehmen; bitte neu ändern.', 400)
  const connection = DbConnectionParam.parse(w.connection)
  const meta = await tableMeta(connection, w.tableName)
  if (JSON.stringify(meta.key) !== JSON.stringify(w.keyColumns)) throw new ServiceError('Der Schlüssel der Tabelle hat sich seither geändert.', 409)
  const colOf = new Map(meta.columns.map(c => [c.name, c]))
  const before = w.before as Row[]
  const after = w.after as Row[]
  const t0 = performance.now()
  const result = await inTransaction(connection, async (conn) => {
    const expected = w.kind === 'delete' ? [] : after
    const keys = w.kind === 'delete' ? before : after
    if (keys.length) {
      const kw = keyWhere(meta, keys)
      const current = (await rowsOf(conn, `SELECT * FROM ${q(meta.name)} WHERE ${kw.where} FOR UPDATE`, kw.values)).map(snapRow)
      const byKey = new Map(current.map(r => [keyOf(meta, r), r]))
      if (w.kind === 'delete') {
        if (current.length) throw new ServiceError(`${current.length} der gelöschten Zeilen gibt es inzwischen wieder (gleicher Schlüssel). Nichts geändert.`, 409)
      }
      else {
        const moved = expected.filter(r => !byKey.has(keyOf(meta, r)) || !sameRow(byKey.get(keyOf(meta, r))!, r)).length
        if (moved) throw new ServiceError(`${moved} ${moved === 1 ? 'Zeile wurde' : 'Zeilen wurden'} seither geändert oder gelöscht. Nichts zurückgenommen.`, 409)
      }
    }
    if (w.kind === 'insert' && after.length) {
      const kw = keyWhere(meta, after)
      await conn.query(`DELETE FROM ${q(meta.name)} WHERE ${kw.where}`, kw.values)
    }
    if (w.kind === 'delete') {
      for (const r of before) {
        const cols = meta.columns.filter(c => c.name in r)
        await conn.query(`INSERT INTO ${q(meta.name)} (${cols.map(c => q(c.name)).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map(c => unsnap(r[c.name], c)))
      }
    }
    if (w.kind === 'update' || w.kind === 'edit') {
      for (const r of before) {
        const cols = meta.columns.filter(c => c.name in r && !meta.key.includes(c.name))
        const keyCond = meta.key.map(k => `${q(k)} = ?`).join(' AND ')
        await conn.query(`UPDATE ${q(meta.name)} SET ${cols.map(c => `${q(c.name)} = ?`).join(', ')} WHERE ${keyCond}`, [...cols.map(c => unsnap(r[c.name], colOf.get(c.name))), ...meta.key.map(k => unsnap(r[k], undefined))])
      }
    }
    const log: WriteLogEntry = { at: now, memberId: actor.id, connection, table: meta.name, kind: 'undo', statement: `Rückgängig: Änderung #${w.id}`, reason: mode.reason, rows: w.rows, key: meta.key, before: after, after: before, undoOf: w.id }
    const undoId = await writeLogInTx(conn, log)
    if (undoId !== null) await conn.query('UPDATE `db_write_log` SET `undone_at` = ?, `undone_by_id` = ? WHERE `id` = ?', [now, actor.id, w.id])
    return { commit: true, value: { log, undoId } }
  })
  let undoId = result.undoId
  if (undoId === null) {
    undoId = await writeLogAfter(result.log, null)
    await db.update(s.dbWriteLog).set({ undoneAt: now, undoneById: actor.id }).where(eq(s.dbWriteLog.id, w.id))
  }
  await logQuery(db, actor, { kind: 'undo', statement: `Rückgängig: Änderung #${w.id} (${w.kind} ${meta.name})`, tableName: meta.name, rows: w.rows, durationMs: Math.round(performance.now() - t0), note: mode.reason, connection })
  return { undoId, rows: w.rows }
}

/* ---------- Liste der Änderungen ---------- */

export async function loadWrites(db: Db, actor: Actor, now = new Date()) {
  const rows = await db.select({
    id: s.dbWriteLog.id,
    at: s.dbWriteLog.at,
    memberId: s.dbWriteLog.memberId,
    connection: s.dbWriteLog.connection,
    table: s.dbWriteLog.tableName,
    kind: s.dbWriteLog.kind,
    statement: s.dbWriteLog.statement,
    reason: s.dbWriteLog.reason,
    rows: s.dbWriteLog.rows,
    undoOf: s.dbWriteLog.undoOf,
    undoneAt: s.dbWriteLog.undoneAt,
    undoneById: s.dbWriteLog.undoneById,
  }).from(s.dbWriteLog).orderBy(desc(s.dbWriteLog.id)).limit(50)
  const ids = [...new Set(rows.flatMap(r => [r.memberId, r.undoneById]).filter((n): n is number => !!n))]
  const names = new Map(ids.length ? (await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, ids))).map(m => [m.id, m.callsign]) : [])
  const access = await loadWriteAccess(db, actor, now)
  return rows.map(r => ({
    ...r,
    at: r.at.toISOString(),
    undoneAt: r.undoneAt?.toISOString() ?? null,
    callsign: r.memberId ? names.get(r.memberId) ?? null : null,
    undoneBy: r.undoneById ? names.get(r.undoneById) ?? null : null,
    canUndo: !!access.mode && !r.undoneAt && r.kind !== 'undo',
  }))
}

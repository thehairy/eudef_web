/**
 * Arsenal-Seite, Reiter Waffenklassen, Spieler-Items, Nutzer und Import: liest und schreibt direkt in der Arma-DB
 * (für die Waffenklassen ist sie die Quelle, Entscheidung 09.12.2026). Das Portal löscht echt; created_by/updated_by
 * bekommen den Rufnamen, die Zeiten setzt die Datenbank (BUG-21). NocoDB-Reste (nc_order, __nc_deleted, *_backup_*)
 * liest und schreibt es seit 15.12.2026 nicht. Jede Änderung landet im Protokoll des Portals (audit_log, entity „arma“).
 * Fällt die Arma-DB aus, antworten Lesen und Schreiben mit 502 und lesbarer Meldung; die Seite zeigt das als Hinweis.
 */
import { eq, schema as s } from '@eudef/db'
import {
  ARMA_CLASSNAME, ARSENAL_CLASSES, ARSENAL_CUSTOM_RANK_COLUMN, ARSENAL_MAX_RANK_NUMBER, ARSENAL_MAX_STAGE, ARSENAL_SP_PLAYER, type ArsenalClassKey,
  type ArsenalImportEntry, type ArsenalSettings, arsenalTable, arsenalUserTable, armaSetupPlan, isArmaStampColumn, isArsenalClassKey, isNocoDbColumn,
  planArsenalImport,
} from '@eudef/domain'
import { armaErrorText, armaExec, armaId as q, type ArmaPool, armaRows, armaUserColumns, inspectArma, runArmaSetup } from './arma-sync.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { weaponClassList } from './weapon-classes.ts'

/** Verbindung zur Arma-DB mit den Einstellungen (Routen: requirePool aus lib/arsenal-admin.ts) */
export interface ArmaCtx {
  settings: ArsenalSettings
  pool: ArmaPool
}

/** Spalten, die das Portal selbst kennt; alles andere außer angelegt/geändert und NocoDB-Resten sind Zusatzspalten */
const KNOWN = new Set(['id', 'Bezeichnung', 'Klassenname', 'Stufe'])
const TEXT_TYPES = new Set(['char', 'varchar', 'tinytext', 'text', 'mediumtext', 'longtext'])
const INT_TYPES = new Set(['tinyint', 'smallint', 'mediumint', 'int', 'bigint'])
const NUM_TYPES = new Set([...INT_TYPES, 'decimal', 'float', 'double'])
export const ARSENAL_PAGE_SIZE = 100

export interface ExtraColumn {
  name: string
  type: 'text' | 'number' | 'enum' | 'other'
  options?: string[]
  nullable: boolean
}

export interface ClassRow {
  key: ArsenalClassKey
  id: number
  klassenname: string | null
  bezeichnung: string | null
  stufe: number
  createdBy: string | null
  updatedBy: string | null
  updatedAt: string | null
  extra: Record<string, string | number | null>
  /** Gleicher Klassenname auch in diesen Waffenklassen */
  alsoIn: ArsenalClassKey[]
}

/** Fehler der Arma-DB als 502 mit lesbarer Meldung; ServiceError bleibt */
async function arma<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  }
  catch (e) {
    if (e instanceof ServiceError) throw e
    const code = (e as { code?: string }).code
    if (code === 'ER_DUP_ENTRY') throw new ServiceError('Diesen Klassennamen gibt es in dieser Tabelle schon.', 409)
    throw new ServiceError(armaErrorText(e), 502)
  }
}

const tableOf = (settings: ArsenalSettings, key: ArsenalClassKey) => arsenalTable(settings.prefix, key)
const labelOf = (key: ArsenalClassKey) => ARSENAL_CLASSES.find(c => c.key === key)!.label
const like = (v: string) => `%${v.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')}%`
const str = (v: unknown) => (v === null || v === undefined ? null : String(v))
const when = (v: unknown) => (v instanceof Date ? v.toISOString() : str(v))

async function audit(db: Db, actor: Actor, action: string, table: string, data: Record<string, unknown>) {
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity: 'arma', entityId: table.slice(0, 64), data })
}

function extraColumnsOf(info: { columns: { name: string, dataType: string, columnType: string, nullable: boolean }[] }): ExtraColumn[] {
  return info.columns.filter(c => !KNOWN.has(c.name) && !isArmaStampColumn(c.name) && !isNocoDbColumn(c.name)).map((c) => {
    if (c.dataType === 'enum') return { name: c.name, type: 'enum', options: [...c.columnType.matchAll(/'((?:[^']|'')*)'/g)].map(m => m[1]!.replaceAll('\'\'', '\'')), nullable: c.nullable }
    return { name: c.name, type: TEXT_TYPES.has(c.dataType) ? 'text' : NUM_TYPES.has(c.dataType) ? 'number' : 'other', nullable: c.nullable }
  })
}

interface ColInfo { name: string, dataType: string, columnType: string, nullable: boolean }

/** Spalten der Waffenklassen-Tabellen mit einer Abfrage (ohne Duplikat-Zählung wie bei „Tabellen einrichten“) */
async function classColumns(pool: ArmaPool, settings: ArsenalSettings): Promise<Map<string, ColInfo[]>> {
  const names = ARSENAL_CLASSES.map(c => tableOf(settings, c.key))
  const rows = await armaRows<{ t: string, c: string, d: string, ct: string, n: string }>(pool,
    'SELECT TABLE_NAME AS t, COLUMN_NAME AS c, DATA_TYPE AS d, COLUMN_TYPE AS ct, IS_NULLABLE AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (?) ORDER BY TABLE_NAME, ORDINAL_POSITION', [names])
  const out = new Map<string, ColInfo[]>()
  for (const r of rows) out.set(r.t, [...(out.get(r.t) ?? []), { name: r.c, dataType: String(r.d).toLowerCase(), columnType: String(r.ct), nullable: r.n === 'YES' }])
  return out
}

async function columnsOfTable(pool: ArmaPool, table: string): Promise<string[] | null> {
  const rows = await armaRows<{ c: string }>(pool, 'SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [table])
  return rows.length ? rows.map(r => r.c) : null
}

/** Stand der Waffenklassen-Tabellen: vorhanden, bereit (Klassenname + Stufe), Zusatzspalten; mit counts auch die Anzahl Zeilen */
async function classInfo(pool: ArmaPool, settings: ArsenalSettings, counts = false) {
  const cols = await classColumns(pool, settings)
  return Promise.all(ARSENAL_CLASSES.map(async (c) => {
    const table = tableOf(settings, c.key)
    const t = cols.get(table)
    const has = (n: string) => !!t?.some(x => x.name === n)
    const ready = has('Klassenname') && has('Stufe')
    const count = t && counts ? Number((await armaRows<{ n: number }>(pool, `SELECT COUNT(*) AS n FROM ${q(table)}`))[0]?.n ?? 0) : 0
    return { key: c.key, label: c.label, table, exists: !!t, ready, count, extra: t ? extraColumnsOf({ columns: t }) : [], hasCreatedBy: has('created_by'), hasUpdatedBy: has('updated_by') }
  }))
}
type ClassInfo = Awaited<ReturnType<typeof classInfo>>[number]
/** created_by/updated_by mit Rufnamen, soweit die Tabelle sie hat */
const stampsOf = (c: Pick<ClassInfo, 'hasCreatedBy' | 'hasUpdatedBy'>, who: string): [string, string][] =>
  [...(c.hasCreatedBy ? [['created_by', who] as [string, string]] : []), ...(c.hasUpdatedBy ? [['updated_by', who] as [string, string]] : [])]

export async function arsenalClassOverview(db: Db, ctx: ArmaCtx) {
  const { settings, pool } = ctx
  return arma(async () => ({ classes: (await classInfo(pool, settings, true)).map(({ key, label, exists, ready, count }) => ({ key, label, exists, ready, count })) }))
}

function rowOf(key: ArsenalClassKey, r: Record<string, unknown>, extra: ExtraColumn[]): ClassRow {
  return {
    key,
    id: Number(r.id),
    klassenname: str(r.Klassenname),
    bezeichnung: str(r.Bezeichnung),
    stufe: Number(r.Stufe ?? 0),
    createdBy: str(r.created_by),
    updatedBy: str(r.updated_by),
    updatedAt: when(r.updated_at ?? r.created_at),
    extra: Object.fromEntries(extra.map(c => [c.name, r[c.name] === null || r[c.name] === undefined ? null : (typeof r[c.name] === 'number' ? r[c.name] as number : (r[c.name] instanceof Date ? (r[c.name] as Date).toISOString() : String(r[c.name])))])),
    alsoIn: [],
  }
}

/** Wo dieselben Klassennamen noch stehen (Hinweis „auch in …“) */
async function markAlsoIn(pool: ArmaPool, classes: ClassInfo[], rows: ClassRow[]) {
  const names = [...new Set(rows.map(r => r.klassenname).filter((n): n is string => !!n))]
  if (!names.length) return
  for (const c of classes.filter(x => x.ready)) {
    const hits = await armaRows<{ k: string }>(pool, `SELECT Klassenname AS k FROM ${q(c.table)} WHERE Klassenname IN (?)`, [names])
    const set = new Set(hits.map(h => String(h.k).toLowerCase()))
    for (const r of rows) {
      if (r.key !== c.key && r.klassenname && set.has(r.klassenname.toLowerCase())) r.alsoIn.push(c.key)
    }
  }
}

export interface ClassQuery {
  q?: string
  stage?: number | null
  page?: number
}

/** Zeilen einer Waffenklasse (Suche, Stufe, Seite) oder Suche in allen Waffenklassen (key null, höchstens 200 Treffer) */
export async function listClassRows(db: Db, ctx: ArmaCtx, key: ArsenalClassKey | null, query: ClassQuery) {
  const { settings, pool } = ctx
  return arma(async () => {
    const classes = await classInfo(pool, settings)
    const term = query.q?.trim() ?? ''
    const stage = query.stage ?? null
    const conds: string[] = []
    const params: unknown[] = []
    if (term) {
      conds.push('(Klassenname LIKE ? OR Bezeichnung LIKE ?)')
      params.push(like(term), like(term))
    }
    if (stage !== null) {
      conds.push('Stufe = ?')
      params.push(stage)
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''

    if (!key) {
      if (!term && stage === null) return { key: null, extra: [] as ExtraColumn[], rows: [] as ClassRow[], total: 0, page: 1, pageSize: 200 }
      const rows: ClassRow[] = []
      for (const c of classes.filter(x => x.ready)) {
        const found = await armaRows(pool, `SELECT * FROM ${q(c.table)} ${where} ORDER BY Stufe, Klassenname LIMIT 200`, params)
        rows.push(...found.map(r => rowOf(c.key, r, [])))
      }
      const page = rows.slice(0, 200)
      await markAlsoIn(pool, classes, page)
      return { key: null, extra: [] as ExtraColumn[], rows: page, total: rows.length, page: 1, pageSize: 200 }
    }

    const c = classes.find(x => x.key === key)!
    if (!c.ready) throw new ServiceError(`Die Tabelle ${c.table} ist nicht eingerichtet (Reiter Verbindung & Abgleich).`, 409)
    const page = Math.max(1, Math.floor(query.page ?? 1))
    const [{ n } = { n: 0 }] = await armaRows<{ n: number }>(pool, `SELECT COUNT(*) AS n FROM ${q(c.table)} ${where}`, params)
    const found = await armaRows(pool, `SELECT * FROM ${q(c.table)} ${where} ORDER BY Stufe, Klassenname, id LIMIT ? OFFSET ?`, [...params, ARSENAL_PAGE_SIZE, (page - 1) * ARSENAL_PAGE_SIZE])
    const rows = found.map(r => rowOf(c.key, r, c.extra))
    await markAlsoIn(pool, classes, rows)
    return { key, extra: c.extra, rows, total: Number(n), page, pageSize: ARSENAL_PAGE_SIZE }
  })
}

export interface ClassRowInput {
  klassenname: string
  bezeichnung?: string | null
  stufe: number
  extra?: Record<string, string | number | null>
}

function checkRow(r: { klassenname?: string, stufe?: number }) {
  if (r.klassenname !== undefined && !ARMA_CLASSNAME.test(r.klassenname)) throw new ServiceError(`„${r.klassenname}“ ist kein gültiger Klassenname (Buchstaben, Ziffern, _ . -).`, 400)
  if (r.stufe !== undefined && (!Number.isInteger(r.stufe) || r.stufe < 0 || r.stufe > ARSENAL_MAX_STAGE)) throw new ServiceError('Stufe: ganze Zahl von 0 bis 7.', 400)
}

/** Zusatzspalten: nur bekannte, Werte passend zum Typ */
function extraValues(cols: ExtraColumn[], extra: Record<string, string | number | null> | undefined): [string, string | number | null][] {
  if (!extra) return []
  return Object.entries(extra).map(([name, v]) => {
    const col = cols.find(c => c.name === name)
    if (!col || col.type === 'other') throw new ServiceError(`Die Spalte „${name}“ lässt sich hier nicht bearbeiten.`, 400)
    if (v === null || v === '') {
      if (!col.nullable) throw new ServiceError(`Die Spalte „${name}“ darf nicht leer sein.`, 400)
      return [name, null]
    }
    if (col.type === 'number' && !Number.isFinite(Number(v))) throw new ServiceError(`Die Spalte „${name}“ braucht eine Zahl.`, 400)
    if (col.type === 'enum' && !col.options!.includes(String(v))) throw new ServiceError(`Die Spalte „${name}“ erlaubt nur: ${col.options!.join(', ')}.`, 400)
    return [name, col.type === 'number' ? Number(v) : String(v)]
  })
}

async function classOrFail(pool: ArmaPool, settings: ArsenalSettings, key: ArsenalClassKey) {
  const c = (await classInfo(pool, settings)).find(x => x.key === key)!
  if (!c.ready) throw new ServiceError(`Die Tabelle ${c.table} ist nicht eingerichtet (Reiter Verbindung & Abgleich).`, 409)
  return c
}

/** Zeilen hinzufügen (eine oder viele); schon vorhandene Klassennamen werden übersprungen */
export async function addClassRows(db: Db, ctx: ArmaCtx, actor: Actor, key: ArsenalClassKey, rows: ClassRowInput[]) {
  for (const r of rows) checkRow(r)
  const { settings, pool } = ctx
  return arma(async () => {
    const c = await classOrFail(pool, settings, key)
    const names = rows.map(r => r.klassenname)
    const existing = names.length ? await armaRows<{ k: string }>(pool, `SELECT Klassenname AS k FROM ${q(c.table)} WHERE Klassenname IN (?)`, [names]) : []
    const taken = new Set(existing.map(e => String(e.k).toLowerCase()))
    const added: string[] = []
    const skipped: string[] = []
    for (const r of rows) {
      if (taken.has(r.klassenname.toLowerCase())) {
        skipped.push(r.klassenname)
        continue
      }
      const extra = extraValues(c.extra, r.extra)
      const by = stampsOf(c, actor.callsign)
      const cols = ['Klassenname', 'Bezeichnung', 'Stufe', ...by.map(([n]) => n), ...extra.map(([n]) => n)]
      const vals = [r.klassenname, r.bezeichnung?.trim() || null, r.stufe, ...by.map(([, v]) => v), ...extra.map(([, v]) => v)]
      await armaExec(pool, `INSERT INTO ${q(c.table)} (${cols.map(q).join(', ')}) VALUES (?)`, [vals])
      taken.add(r.klassenname.toLowerCase())
      added.push(r.klassenname)
    }
    if (added.length) await audit(db, actor, 'arsenal.row.add', c.table, { added: added.slice(0, 200), count: added.length })
    return { added: added.length, skipped }
  })
}

export interface ClassRowPatch {
  klassenname?: string
  bezeichnung?: string | null
  stufe?: number
  extra?: Record<string, string | number | null>
  /** In eine andere Waffenklasse verschieben */
  moveTo?: ArsenalClassKey
}

/** Zeile ändern oder in eine andere Waffenklasse verschieben */
export async function updateClassRow(db: Db, ctx: ArmaCtx, actor: Actor, key: ArsenalClassKey, id: number, patch: ClassRowPatch) {
  checkRow(patch)
  const { settings, pool } = ctx
  return arma(async () => {
    const c = await classOrFail(pool, settings, key)
    const [before] = await armaRows(pool, `SELECT * FROM ${q(c.table)} WHERE id = ?`, [id])
    if (!before) throw new ServiceError('Diese Zeile gibt es nicht mehr. Bitte neu laden.', 404)
    const name = patch.klassenname ?? str(before.Klassenname)
    if (patch.klassenname !== undefined && patch.klassenname.toLowerCase() !== String(before.Klassenname ?? '').toLowerCase()) {
      const dup = await armaRows(pool, `SELECT id FROM ${q(c.table)} WHERE Klassenname = ? AND id <> ?`, [patch.klassenname, id])
      if (dup.length) throw new ServiceError(`„${patch.klassenname}“ gibt es in ${labelOf(key)} schon.`, 409)
    }

    if (patch.moveTo && patch.moveTo !== key) {
      const target = await classOrFail(pool, settings, patch.moveTo)
      if (name) {
        const dup = await armaRows(pool, `SELECT id FROM ${q(target.table)} WHERE Klassenname = ?`, [name])
        if (dup.length) throw new ServiceError(`„${name}“ gibt es in ${labelOf(patch.moveTo)} schon.`, 409)
      }
      // gleichnamige Zusatzspalten ziehen mit um
      const common = target.extra.filter(t => c.extra.some(x => x.name === t.name)).map(t => t.name)
      // angelegt von bleibt beim Umzug, geändert von = wer verschiebt
      const by = stampsOf(target, actor.callsign).map(([n, v]): [string, string] => [n, n === 'created_by' ? (str(before.created_by) ?? v) : v])
      const cols = ['Klassenname', 'Bezeichnung', 'Stufe', ...by.map(([n]) => n), ...common]
      const vals = [name, patch.bezeichnung !== undefined ? (patch.bezeichnung?.trim() || null) : str(before.Bezeichnung), patch.stufe ?? Number(before.Stufe ?? 0), ...by.map(([, v]) => v), ...common.map(n => before[n] ?? null)]
      const conn = await pool.getConnection()
      try {
        await conn.beginTransaction()
        const [ins] = await conn.query(`INSERT INTO ${q(target.table)} (${cols.map(q).join(', ')}) VALUES (?)`, [vals])
        await conn.query(`DELETE FROM ${q(c.table)} WHERE id = ?`, [id])
        await conn.commit()
        await audit(db, actor, 'arsenal.row.move', c.table, { id, klassenname: name, to: target.table, newId: (ins as { insertId: number }).insertId })
        return { moved: true, key: patch.moveTo, id: (ins as { insertId: number }).insertId }
      }
      catch (e) {
        await conn.rollback().catch(() => {})
        throw e
      }
      finally {
        conn.release()
      }
    }

    const sets: string[] = []
    const vals: unknown[] = []
    if (patch.klassenname !== undefined) {
      sets.push('Klassenname = ?')
      vals.push(patch.klassenname)
    }
    if (patch.bezeichnung !== undefined) {
      sets.push('Bezeichnung = ?')
      vals.push(patch.bezeichnung?.trim() || null)
    }
    if (patch.stufe !== undefined) {
      sets.push('Stufe = ?')
      vals.push(patch.stufe)
    }
    for (const [n, v] of extraValues(c.extra, patch.extra)) {
      sets.push(`${q(n)} = ?`)
      vals.push(v)
    }
    if (!sets.length) return { moved: false, key, id }
    if (c.hasUpdatedBy) {
      sets.push('updated_by = ?')
      vals.push(actor.callsign)
    }
    await armaExec(pool, `UPDATE ${q(c.table)} SET ${sets.join(', ')} WHERE id = ?`, [...vals, id])
    const changed = Object.fromEntries(Object.entries({ klassenname: patch.klassenname, bezeichnung: patch.bezeichnung, stufe: patch.stufe, extra: patch.extra }).filter(([, v]) => v !== undefined))
    await audit(db, actor, 'arsenal.row.edit', c.table, { id, klassenname: str(before.Klassenname), before: { klassenname: str(before.Klassenname), bezeichnung: str(before.Bezeichnung), stufe: Number(before.Stufe ?? 0) }, changed })
    return { moved: false, key, id }
  })
}

export async function deleteClassRow(db: Db, ctx: ArmaCtx, actor: Actor, key: ArsenalClassKey, id: number) {
  const { settings, pool } = ctx
  return arma(async () => {
    const c = await classOrFail(pool, settings, key)
    const [before] = await armaRows(pool, `SELECT Klassenname, Bezeichnung, Stufe FROM ${q(c.table)} WHERE id = ?`, [id])
    if (!before) throw new ServiceError('Diese Zeile gibt es nicht mehr. Bitte neu laden.', 404)
    await armaExec(pool, `DELETE FROM ${q(c.table)} WHERE id = ?`, [id])
    await audit(db, actor, 'arsenal.row.delete', c.table, { id, klassenname: str(before.Klassenname), bezeichnung: str(before.Bezeichnung), stufe: Number(before.Stufe ?? 0) })
    return { deleted: true }
  })
}

/* ------------------------------------------------------------------ Spieler-Items */

export type PlayerScope = 'alle' | 'nur' | 'ausser'

export interface PlayerItemRow {
  id: number
  steamId: string
  spieler: string | null
  member: { id: number, callsign: string } | null
  klassenname: string
  bezeichnung: string | null
  scope: PlayerScope
  classes: string[]
  immerErlaubt: boolean
  gueltigBis: string | null
  expired: boolean
  herkunft: string
  createdBy: string | null
  createdAt: string | null
}

const listOf = (v: unknown) => String(v ?? '').split(/[\s,;]+/).map(x => x.trim()).filter(Boolean)

async function steamMembers(db: Db) {
  const rows = await db.select({ id: s.member.id, callsign: s.member.callsign, steamId: s.externalIdentity.externalId, dischargedOn: s.member.dischargedOn })
    .from(s.externalIdentity).innerJoin(s.member, eq(s.member.id, s.externalIdentity.memberId)).where(eq(s.externalIdentity.provider, 'steam'))
  return rows.sort((a, b) => a.callsign.localeCompare(b.callsign, 'de'))
}

async function playerTableInfo(pool: ArmaPool, settings: ArsenalSettings) {
  const table = arsenalTable(settings.prefix, 'Spieler')
  const cols = await columnsOfTable(pool, table)
  if (!cols?.includes('SteamID') || !cols.includes('Klassenname') || !cols.includes('Herkunft')) {
    throw new ServiceError(`Die Tabelle ${table} ist nicht eingerichtet (Reiter Verbindung & Abgleich).`, 409)
  }
  return { table, hasCreatedBy: cols.includes('created_by'), hasUpdatedBy: cols.includes('updated_by') }
}
async function playerTable(pool: ArmaPool, settings: ArsenalSettings) {
  return (await playerTableInfo(pool, settings)).table
}

export async function listPlayerItems(db: Db, ctx: ArmaCtx, opts: { q?: string, expired?: boolean }, now = new Date()) {
  const { settings, pool } = ctx
  return arma(async () => {
    const table = await playerTable(pool, settings)
    const members = await steamMembers(db)
    const bySteam = new Map(members.map(m => [m.steamId, m]))
    const raw = await armaRows(pool, `SELECT * FROM ${q(table)} ORDER BY Spieler, Klassenname, id LIMIT 2000`)
    const term = opts.q?.trim().toLowerCase() ?? ''
    const rows: PlayerItemRow[] = raw.map((r) => {
      const steamId = String(r.SteamID ?? '')
      const m = bySteam.get(steamId)
      const until = r.Gueltig_bis instanceof Date ? r.Gueltig_bis : r.Gueltig_bis ? new Date(String(r.Gueltig_bis)) : null
      const nur = listOf(r.Nur_Waffenklassen)
      const ausser = listOf(r.Ausser_Waffenklassen)
      const scope: PlayerScope = Number(r.Alle ?? 0) === 1 || (!nur.length && !ausser.length) ? 'alle' : nur.length ? 'nur' : 'ausser'
      return {
        id: Number(r.id),
        steamId,
        spieler: str(r.Spieler),
        member: m ? { id: m.id, callsign: m.callsign } : null,
        klassenname: String(r.Klassenname ?? ''),
        bezeichnung: str(r.Bezeichnung),
        scope,
        classes: scope === 'nur' ? nur : scope === 'ausser' ? ausser : [],
        immerErlaubt: Number(r.Immer_erlaubt ?? 0) === 1,
        gueltigBis: until ? until.toISOString() : null,
        expired: !!until && until.getTime() < now.getTime(),
        herkunft: String(r.Herkunft ?? ''),
        createdBy: str(r.created_by),
        createdAt: when(r.created_at),
      }
    }).filter(r => (opts.expired || !r.expired) && (!term || [r.steamId, r.spieler, r.member?.callsign, r.klassenname, r.bezeichnung].some(v => v?.toLowerCase().includes(term))))
    return {
      rows,
      pools: (await weaponClassList(db, null, { pool, settings })).classes,
      members: members.filter(m => !m.dischargedOn).map(m => ({ id: m.id, callsign: m.callsign, steamId: m.steamId })),
    }
  })
}

export interface PlayerItemInput {
  memberId?: number
  steamId?: string
  klassenname: string
  bezeichnung?: string | null
  scope: PlayerScope
  classes?: string[]
  immerErlaubt?: boolean
  gueltigBis?: string | null
}

/** Limitierung prüfen: Waffenklassen aus der aktuellen Liste (alte Struktur: die festen zehn) oder schon gespeicherte */
function scopeColumns(scope: PlayerScope, classes: string[] = [], pools: readonly string[], kept: readonly string[] = []) {
  const list = [...new Set(classes)]
  const known = new Set([...pools, ...kept].map(c => c.toLowerCase()))
  const bad = list.find(c => !known.has(c.toLowerCase()))
  if (bad) throw new ServiceError(`Unbekannte Waffenklasse „${bad}“. Erlaubt: ${pools.join(', ')}.`, 400)
  if (scope !== 'alle' && !list.length) throw new ServiceError('Bitte mindestens eine Waffenklasse wählen.', 400)
  return {
    Alle: scope === 'alle' ? 1 : 0,
    Nur_Waffenklassen: scope === 'nur' ? list.join(',') : null,
    Ausser_Waffenklassen: scope === 'ausser' ? list.join(',') : null,
  }
}

const untilOf = (v: string | null | undefined) => {
  if (!v) return null
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T23:59:59` : v)
  if (Number.isNaN(d.getTime())) throw new ServiceError('Gültig bis: kein gültiges Datum.', 400)
  return d
}

/** Spieler-Item von Hand vergeben (Herkunft „Vergeben“) */
export async function grantPlayerItem(db: Db, ctx: ArmaCtx, actor: Actor, input: PlayerItemInput) {
  checkRow({ klassenname: input.klassenname })
  let steamId = input.steamId?.trim() ?? ''
  let spieler: string | null = null
  if (input.memberId) {
    const m = (await steamMembers(db)).find(x => x.id === input.memberId)
    if (!m) throw new ServiceError('Dieses Mitglied hat kein Steam-Konto verknüpft.', 400)
    steamId = m.steamId
    spieler = m.callsign
  }
  if (!/^\d{17}$/.test(steamId)) throw new ServiceError('Bitte ein Mitglied mit Steam-Verknüpfung wählen oder eine SteamID64 (17 Ziffern) angeben.', 400)
  const until = untilOf(input.gueltigBis)
  const { settings, pool } = ctx
  return arma(async () => {
    const scope = scopeColumns(input.scope, input.classes, (await weaponClassList(db, null, { pool, settings })).classes)
    const info = await playerTableInfo(pool, settings)
    const { table } = info
    const dup = await armaRows(pool, `SELECT id FROM ${q(table)} WHERE SteamID = ? AND Klassenname = ?`, [steamId, input.klassenname])
    if (dup.length) throw new ServiceError(`„${input.klassenname}“ hat diese SteamID schon.`, 409)
    const by = stampsOf(info, actor.callsign)
    const r = await armaExec(pool, `INSERT INTO ${q(table)} (SteamID, Spieler, Bezeichnung, Klassenname, Alle, Nur_Waffenklassen, Ausser_Waffenklassen, Immer_erlaubt, Gueltig_bis, Herkunft${by.map(([n]) => `, ${n}`).join('')}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Vergeben'${by.map(() => ', ?').join('')})`,
      [steamId, spieler, input.bezeichnung?.trim() || null, input.klassenname, scope.Alle, scope.Nur_Waffenklassen, scope.Ausser_Waffenklassen, input.immerErlaubt ? 1 : 0, until, ...by.map(([, v]) => v)])
    await audit(db, actor, 'arsenal.player.grant', table, { id: r.insertId, steamId, memberId: input.memberId ?? null, klassenname: input.klassenname, ...scope, immerErlaubt: !!input.immerErlaubt, gueltigBis: until?.toISOString() ?? null })
    return { id: r.insertId }
  })
}

export interface PlayerItemPatch {
  bezeichnung?: string | null
  scope?: PlayerScope
  classes?: string[]
  immerErlaubt?: boolean
  gueltigBis?: string | null
}

export async function updatePlayerItem(db: Db, ctx: ArmaCtx, actor: Actor, id: number, patch: PlayerItemPatch) {
  const { settings, pool } = ctx
  return arma(async () => {
    const info = await playerTableInfo(pool, settings)
    const { table } = info
    const [before] = await armaRows(pool, `SELECT * FROM ${q(table)} WHERE id = ?`, [id])
    if (!before) throw new ServiceError('Diesen Eintrag gibt es nicht mehr. Bitte neu laden.', 404)
    const sets: string[] = []
    const vals: unknown[] = []
    if (patch.bezeichnung !== undefined) {
      sets.push('Bezeichnung = ?')
      vals.push(patch.bezeichnung?.trim() || null)
    }
    if (patch.scope !== undefined) {
      const sc = scopeColumns(patch.scope, patch.classes, (await weaponClassList(db, null, { pool, settings })).classes, [...listOf(before.Nur_Waffenklassen), ...listOf(before.Ausser_Waffenklassen)])
      sets.push('Alle = ?', 'Nur_Waffenklassen = ?', 'Ausser_Waffenklassen = ?')
      vals.push(sc.Alle, sc.Nur_Waffenklassen, sc.Ausser_Waffenklassen)
    }
    if (patch.immerErlaubt !== undefined) {
      sets.push('Immer_erlaubt = ?')
      vals.push(patch.immerErlaubt ? 1 : 0)
    }
    if (patch.gueltigBis !== undefined) {
      sets.push('Gueltig_bis = ?')
      vals.push(untilOf(patch.gueltigBis))
    }
    if (!sets.length) return { id }
    if (info.hasUpdatedBy) {
      sets.push('updated_by = ?')
      vals.push(actor.callsign)
    }
    await armaExec(pool, `UPDATE ${q(table)} SET ${sets.join(', ')} WHERE id = ?`, [...vals, id])
    await audit(db, actor, 'arsenal.player.edit', table, { id, steamId: str(before.SteamID), klassenname: str(before.Klassenname), changed: patch })
    return { id }
  })
}

export async function revokePlayerItem(db: Db, ctx: ArmaCtx, actor: Actor, id: number) {
  const { settings, pool } = ctx
  return arma(async () => {
    const table = await playerTable(pool, settings)
    const [before] = await armaRows(pool, `SELECT SteamID, Klassenname, Herkunft, Portal_Ref FROM ${q(table)} WHERE id = ?`, [id])
    if (!before) throw new ServiceError('Diesen Eintrag gibt es nicht mehr. Bitte neu laden.', 404)
    await armaExec(pool, `DELETE FROM ${q(table)} WHERE id = ?`, [id])
    await audit(db, actor, 'arsenal.player.revoke', table, { id, steamId: str(before.SteamID), klassenname: str(before.Klassenname), herkunft: str(before.Herkunft), portalRef: str(before.Portal_Ref) })
    return { deleted: true }
  })
}

/* ------------------------------------------------------------------ Nutzertabelle */

export async function listArmaUsers(db: Db, ctx: ArmaCtx, opts: { q?: string }) {
  const { settings, pool } = ctx
  return arma(async () => {
    const table = arsenalUserTable(settings.prefix)
    const info = await armaUserColumns(pool, table)
    if (!info) throw new ServiceError(`Die Tabelle ${table} gibt es nicht.`, 409)
    const has = (c: string) => info.names.includes(c)
    const flag = info.customKind === 'flag'
    const raw = await armaRows(pool, `SELECT * FROM ${q(table)} ORDER BY ${has('Name') ? 'Name, ' : ''}id LIMIT 2000`)
    const members = await steamMembers(db)
    const bySteam = new Map(members.map(m => [m.steamId, m]))
    const mirrored = new Set((await db.select({ steamId: s.armaPlayer.steamId }).from(s.armaPlayer)).map(r => r.steamId))
    const term = opts.q?.trim().toLowerCase() ?? ''
    const rows = raw.map((r) => {
      const steamId = String(r.SteamID ?? '')
      const m = bySteam.get(steamId)
      return {
        id: Number(r.id),
        steamId,
        name: str(r.Name),
        rang: str(r.Rang),
        rangZahl: has('Rang_Zahl') ? Number(r.Rang_Zahl ?? 0) : null,
        /** Haken Rang_Zahl_Custom: Rang_Zahl steht von Hand, der Abgleich lässt sie stehen */
        custom: flag && Number(r[ARSENAL_CUSTOM_RANK_COLUMN] ?? 0) !== 0,
        letzterLogin: when(r.Letzter_Login),
        member: m ? { id: m.id, callsign: m.callsign } : null,
        portal: mirrored.has(steamId),
        sp: steamId === ARSENAL_SP_PLAYER,
      }
    }).filter(r => !term || [r.steamId, r.name, r.rang, r.member?.callsign].some(v => v?.toLowerCase().includes(term)))
    // customKind: 'flag' = Haken da (Rang_Zahl bearbeitbar), 'number'/'text'/'other' = alte Spalte, „Tabellen einrichten“ wandelt um
    return { rows, ready: has('Rang_Zahl'), customKind: info.customKind }
  })
}

export interface UserRankPatch {
  /** Rang_Zahl 0–20 von Hand; setzt den Haken mit, wenn custom fehlt */
  rangZahl?: number
  /** Haken Rang_Zahl_Custom; false = Portal-Rang gilt wieder (der nächste Abgleich schreibt ihn) */
  custom?: boolean
}

/**
 * Neue Struktur (Wunsch 15.12.2026): Rang_Zahl einer Zeile von Hand setzen und/oder den Haken Rang_Zahl_Custom.
 * Mit Haken ändert kein Abgleich Rang_Zahl. Haken weg: Spiegel der SteamID als veraltet markieren, damit der nächste
 * Abgleich (jede Minute) den Portal-Rang zurückschreibt; ohne Portal-Konto setzt der nächtliche Abgleich auf 0.
 */
export async function setUserRank(db: Db, ctx: ArmaCtx, actor: Actor, id: number, patch: UserRankPatch) {
  const { rangZahl } = patch
  if (rangZahl !== undefined && (!Number.isInteger(rangZahl) || rangZahl < 0 || rangZahl > ARSENAL_MAX_RANK_NUMBER)) throw new ServiceError(`Rang_Zahl: ganze Zahl von 0 bis ${ARSENAL_MAX_RANK_NUMBER}.`, 400)
  const custom = patch.custom ?? (rangZahl !== undefined ? true : undefined)
  if (rangZahl === undefined && custom === undefined) throw new ServiceError('Nichts zu ändern.', 400)
  const { settings, pool } = ctx
  return arma(async () => {
    const table = arsenalUserTable(settings.prefix)
    const info = await armaUserColumns(pool, table)
    if (info?.customKind !== 'flag') throw new ServiceError(`${ARSENAL_CUSTOM_RANK_COLUMN} ist noch kein Haken (Reiter Verbindung & Abgleich › Tabellen einrichten).`, 409)
    const C = q(ARSENAL_CUSTOM_RANK_COLUMN)
    const [before] = await armaRows(pool, `SELECT SteamID, Rang_Zahl, ${C} AS c FROM ${q(table)} WHERE id = ?`, [id])
    if (!before) throw new ServiceError('Diese Zeile gibt es nicht mehr. Bitte neu laden.', 404)
    if (String(before.SteamID ?? '') === ARSENAL_SP_PLAYER) throw new ServiceError(`${ARSENAL_SP_PLAYER} bitte über das eigene Feld ändern.`, 400)
    const sets: string[] = []
    const vals: unknown[] = []
    if (rangZahl !== undefined) {
      sets.push('Rang_Zahl = ?')
      vals.push(rangZahl)
    }
    if (custom !== undefined) {
      sets.push(`${C} = ?`)
      vals.push(custom ? 1 : 0)
    }
    if (info.names.includes('updated_by')) {
      sets.push('updated_by = ?')
      vals.push(actor.callsign)
    }
    await armaExec(pool, `UPDATE ${q(table)} SET ${sets.join(', ')} WHERE id = ?`, [...vals, id])
    const wasCustom = Number(before.c ?? 0) !== 0
    const steamId = String(before.SteamID ?? '')
    if (custom === false && wasCustom && steamId) await db.update(s.armaPlayer).set({ rangZahl: -1 }).where(eq(s.armaPlayer.steamId, steamId))
    const after = { rangZahl: rangZahl ?? Number(before.Rang_Zahl ?? 0), custom: custom ?? wasCustom }
    await audit(db, actor, 'arsenal.user.rank', table, { id, before: { rangZahl: Number(before.Rang_Zahl ?? 0), custom: wasCustom }, after })
    return { id, ...after }
  })
}

/** Rang_Zahl der Zeile _SP_PLAYER_ (Editor, Einzelspieler); andere Zeilen pflegt der Abgleich */
export async function setSpPlayerRank(db: Db, ctx: ArmaCtx, actor: Actor, rangZahl: number) {
  if (!Number.isInteger(rangZahl) || rangZahl < 0 || rangZahl > ARSENAL_MAX_RANK_NUMBER) throw new ServiceError(`Rang_Zahl: ganze Zahl von 0 bis ${ARSENAL_MAX_RANK_NUMBER}.`, 400)
  const { settings, pool } = ctx
  return arma(async () => {
    const table = arsenalUserTable(settings.prefix)
    const r = await armaExec(pool, `UPDATE ${q(table)} SET Rang_Zahl = ? WHERE SteamID = ?`, [rangZahl, ARSENAL_SP_PLAYER])
    if (!r.affectedRows) await armaExec(pool, `INSERT INTO ${q(table)} (SteamID, Name, Rang_Zahl) VALUES (?, 'Einzelspieler', ?)`, [ARSENAL_SP_PLAYER, rangZahl])
    await audit(db, actor, 'arsenal.sp', table, { rangZahl })
    return { rangZahl }
  })
}

/* ------------------------------------------------------------------ Import aus dem Arsenal-Script */

export interface ImportInput {
  entries: Pick<ArsenalImportEntry, 'key' | 'stage' | 'klassenname'>[]
  /** Diese Waffenklassen werden geleert und neu gefüllt */
  classes: ArsenalClassKey[]
}

/**
 * Import (Superuser, nach Sicherung): je gewählter Waffenklasse Tabelle leeren und neu füllen (Entscheidung D10:
 * DMR/Allgemein sind Testdaten). Doppelte werden zusammengeführt (niedrigste Stufe), created_by „Import SQF“.
 * Danach „Tabellen einrichten“ für noch fehlende eindeutige Schlüssel.
 */
export async function importArsenal(db: Db, ctx: ArmaCtx, actor: Actor, input: ImportInput) {
  for (const e of input.entries) {
    if (!isArsenalClassKey(e.key)) throw new ServiceError('Unbekannte Waffenklasse im Import.', 400)
    checkRow({ klassenname: e.klassenname, stufe: e.stage })
  }
  const keys = [...new Set(input.classes)]
  if (!keys.length) throw new ServiceError('Bitte mindestens eine Waffenklasse wählen.', 400)
  const plan = planArsenalImport(input.entries.filter(e => keys.includes(e.key)))
  const { settings, pool } = ctx
  return arma(async () => {
    const classes = await classInfo(pool, settings)
    const notReady = classes.filter(c => keys.includes(c.key) && !c.ready)
    if (notReady.length) throw new ServiceError(`Erst „Tabellen einrichten“: ${notReady.map(c => c.label).join(', ')} fehlt.`, 409)
    const result: { key: ArsenalClassKey, deleted: number, inserted: number }[] = []
    const conn = await pool.getConnection()
    try {
      await conn.beginTransaction()
      for (const key of keys) {
        const c = classes.find(x => x.key === key)!
        const rows = plan.find(p => p.key === key)!.rows
        const [del] = await conn.query(`DELETE FROM ${q(c.table)}`)
        for (let i = 0; i < rows.length; i += 200) {
          const by = stampsOf(c, 'Import SQF')
          const chunk = rows.slice(i, i + 200).map(r => [r.klassenname, r.stage, ...by.map(([, v]) => v)])
          await conn.query(`INSERT INTO ${q(c.table)} (Klassenname, Stufe${by.map(([n]) => `, ${n}`).join('')}) VALUES ?`, [chunk])
        }
        result.push({ key, deleted: (del as { affectedRows: number }).affectedRows, inserted: rows.length })
      }
      await conn.commit()
    }
    catch (e) {
      await conn.rollback().catch(() => {})
      throw e
    }
    finally {
      conn.release()
    }
    await audit(db, actor, 'arsenal.import', settings.prefix, { classes: result })
    // eindeutige Schlüssel, die vorher an Duplikaten scheiterten
    const steps = armaSetupPlan(await inspectArma(pool, settings.prefix), settings.prefix).steps
    const setup = steps.length ? await runArmaSetup(db, actor, pool, settings) : null
    return { classes: result, setup: setup ? { done: setup.done.length, failed: setup.failed?.error ?? null } : null }
  })
}

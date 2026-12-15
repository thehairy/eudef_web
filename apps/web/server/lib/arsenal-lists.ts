/**
 * Arsenal, neue Struktur (Feature-Schalter arsenal.tables): Reiter Waffenklassen, Itemklassen und Arsenale lesen und
 * schreiben direkt in <Präfix>Waffenklassen, Itemklassen und Arsenal der Arma-DB. Eine Tabelle je Art, gruppiert nach
 * Klasse (bzw. Typ beim Arsenal); filtern nach mehreren Klassen, Stufe, Doppelten, sortieren, viele Zeilen auf einmal
 * ändern, Klassen umbenennen, kopieren und löschen. Echtes Löschen, created_by/updated_by = Rufname (Zeiten setzt die
 * Datenbank), jede Änderung im Protokoll (audit_log, entity „arma“), Ausfall der Arma-DB als 502 mit lesbarer Meldung.
 * NocoDB-Reste (nc_order, __nc_deleted, *_backup_*) ignoriert das Portal seit 15.12.2026: es liest, schreibt und kopiert
 * sie nicht.
 */
import { schema as s } from '@eudef/db'
import {
  ARMA_CLASSNAME, ARSENAL_LISTS, ARSENAL_MAX_STAGE, type ArsenalListKind, arsenalListTable, type ArsenalSettings, isArsenalListKind,
  isArmaStampColumn, isArsenalName, isNocoDbColumn,
} from '@eudef/domain'
import { type ArmaEnv, armaErrorText, armaExec, armaId as q, type ArmaPool, armaRows } from './arma-sync.ts'
import { requirePool } from './arsenal-admin.ts'
import { requireArsenalLists } from './arsenal-migrate.ts'
import type { ArmaCtx } from './arsenal-tables.ts'
import type { FeatureViewerRef } from './feature-flags.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { renameArsenalRoleRefs } from './arsenal-roles.ts'
import { forgetWeaponClasses, renameWeaponClassRefs, type WeaponClassUsage } from './weapon-classes.ts'

export const LIST_PAGE_SIZE = 100
/** Höchstens so viele Zeilen je Sammelaktion bzw. Einfügen */
export const LIST_BULK_MAX = 2000

const TEXT_TYPES = new Set(['char', 'varchar', 'tinytext', 'text', 'mediumtext', 'longtext'])
const NUM_TYPES = new Set(['tinyint', 'smallint', 'mediumint', 'int', 'bigint', 'decimal', 'float', 'double'])

export interface ListExtraColumn {
  name: string
  type: 'text' | 'number' | 'enum' | 'other'
  options?: string[]
  nullable: boolean
}

export interface ListRow {
  id: number
  /** Klasse bzw. Typ */
  group: string
  /** Waffe, Item bzw. Item_ID */
  name: string
  beschreibung: string | null
  /** nur Waffenklassen */
  stufe: number | null
  /** nur Arsenal: Arsenale aus der Zuordnung */
  zuordnung: string[] | null
  createdBy: string | null
  updatedBy: string | null
  updatedAt: string | null
  extra: Record<string, string | number | null>
  /** Derselbe Name steht auch in diesen Klassen (nicht beim Arsenal: dort ist er eindeutig) */
  alsoIn: string[]
}

interface ColInfo { name: string, dataType: string, columnType: string, nullable: boolean }

export interface Spec {
  kind: ArsenalListKind
  table: string
  group: string
  name: string
  hasStage: boolean
  hasZuordnung: boolean
  /** Name nur je Klasse eindeutig (Waffen-/Itemklassen) statt in der ganzen Tabelle (Arsenal) */
  perGroup: boolean
  columns: ColInfo[]
  extra: ListExtraColumn[]
  has: (c: string) => boolean
}

const str = (v: unknown) => (v === null || v === undefined ? null : String(v))
const when = (v: unknown) => (v instanceof Date ? v.toISOString() : str(v))
const like = (v: string) => `%${v.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')}%`
const lower = (v: string) => v.toLowerCase()

/** Fehler der Arma-DB als 502 mit lesbarer Meldung; ServiceError bleibt */
export async function arma<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  }
  catch (e) {
    if (e instanceof ServiceError) throw e
    if ((e as { code?: string }).code === 'ER_DUP_ENTRY') throw new ServiceError('Diesen Eintrag gibt es schon.', 409)
    throw new ServiceError(armaErrorText(e), 502)
  }
}

/** Protokoll; jede Änderung kann die Liste der Waffenklassen ändern (Shop, Spieler-Items lesen sie zwischengespeichert) */
export async function audit(db: Db, actor: Actor, action: string, table: string, data: Record<string, unknown>) {
  forgetWeaponClasses()
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity: 'arma', entityId: table.slice(0, 64), data })
}

function extraOf(columns: ColInfo[], known: Set<string>): ListExtraColumn[] {
  return columns.filter(c => !known.has(c.name) && !isArmaStampColumn(c.name) && !isNocoDbColumn(c.name)).map((c) => {
    if (c.dataType === 'enum') return { name: c.name, type: 'enum', options: [...c.columnType.matchAll(/'((?:[^']|'')*)'/g)].map(m => m[1]!.replaceAll('\'\'', '\'')), nullable: c.nullable }
    return { name: c.name, type: TEXT_TYPES.has(c.dataType) ? 'text' : NUM_TYPES.has(c.dataType) ? 'number' : 'other', nullable: c.nullable }
  })
}

/** Spalten der Tabelle; fehlt sie oder ihre Schlüsselspalte, 409 mit Hinweis auf die Umstellung */
export async function specOf(pool: ArmaPool, settings: ArsenalSettings, kind: ArsenalListKind): Promise<Spec> {
  const def = ARSENAL_LISTS[kind]
  const table = arsenalListTable(settings.prefix, kind)
  const rows = await armaRows<{ c: string, d: string, ct: string, n: string }>(pool,
    'SELECT COLUMN_NAME AS c, DATA_TYPE AS d, COLUMN_TYPE AS ct, IS_NULLABLE AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION', [table])
  const columns = rows.map(r => ({ name: r.c, dataType: String(r.d).toLowerCase(), columnType: String(r.ct), nullable: r.n === 'YES' }))
  const has = (c: string) => columns.some(x => x.name === c)
  if (!has(def.group) || !has(def.name)) throw new ServiceError(`Die Tabelle ${table} ist nicht eingerichtet (Reiter Verbindung & Abgleich › Neue Struktur).`, 409)
  const known = new Set(['id', def.group, def.name, 'Beschreibung', 'Stufe', 'Zuordnung'])
  return {
    kind,
    table,
    group: def.group,
    name: def.name,
    hasStage: kind === 'weapons' && has('Stufe'),
    hasZuordnung: kind === 'loadouts' && has('Zuordnung'),
    perGroup: kind !== 'loadouts',
    columns,
    extra: extraOf(columns, known),
    has,
  }
}

/** Spalten, die Kopieren mitnimmt: alle außer id, angelegt/geändert (setzt das Portal neu) und NocoDB-Resten */
const copyColumns = (spec: Spec) => spec.columns.map(c => c.name).filter(c => c !== 'id' && !isArmaStampColumn(c) && !isNocoDbColumn(c))
/** created_by/updated_by, sofern die Tabelle sie hat */
const byColumns = (spec: Spec) => ['created_by', 'updated_by'].filter(c => spec.has(c))

/** Zuordnung aus der Spalte: Komma trennt, Leerzeichen und Leeres fallen weg, Doppelte (Groß/Klein egal) einmal */
export function splitZuordnung(raw: string | null | undefined): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of (raw ?? '').split(',')) {
    const n = part.trim()
    if (!n || seen.has(lower(n))) continue
    seen.add(lower(n))
    out.push(n)
  }
  return out
}

function rowOf(spec: Spec, r: Record<string, unknown>): ListRow {
  return {
    id: Number(r.id),
    group: String(r[spec.group] ?? ''),
    name: String(r[spec.name] ?? ''),
    beschreibung: str(r.Beschreibung),
    stufe: spec.hasStage ? Number(r.Stufe ?? 0) : null,
    zuordnung: spec.hasZuordnung ? splitZuordnung(str(r.Zuordnung)) : null,
    createdBy: str(r.created_by),
    updatedBy: str(r.updated_by),
    updatedAt: when(r.updated_at ?? r.created_at),
    extra: Object.fromEntries(spec.extra.map(c => [c.name, r[c.name] === null || r[c.name] === undefined ? null : (typeof r[c.name] === 'number' ? r[c.name] as number : (r[c.name] instanceof Date ? (r[c.name] as Date).toISOString() : String(r[c.name])))])),
    alsoIn: [],
  }
}

/* ------------------------------------------------------------------ Lesen */

export interface ListOverview {
  kind: ArsenalListKind
  table: string
  /** Klassen (bzw. Typen) mit Anzahl Zeilen, alphabetisch */
  groups: { name: string, count: number }[]
  total: number
  hasStage: boolean
  hasZuordnung: boolean
  extra: ListExtraColumn[]
}

export async function listOverview(ctx: ArmaCtx, kind: ArsenalListKind): Promise<ListOverview> {
  const { settings, pool } = ctx
  return arma(async () => {
    const spec = await specOf(pool, settings, kind)
    const groups = (await armaRows<{ g: string, n: number | string }>(pool, `SELECT ${q(spec.group)} AS g, COUNT(*) AS n FROM ${q(spec.table)} GROUP BY ${q(spec.group)} ORDER BY ${q(spec.group)}`))
      .map(r => ({ name: String(r.g ?? ''), count: Number(r.n) }))
    return { kind, table: spec.table, groups, total: groups.reduce((n, g) => n + g.count, 0), hasStage: spec.hasStage, hasZuordnung: spec.hasZuordnung, extra: spec.extra }
  })
}

export const LIST_SORTS = ['name', 'group', 'stage', 'updated'] as const
export type ListSort = (typeof LIST_SORTS)[number]

export interface ListQuery {
  /** Klassen (leer = alle) */
  groups?: string[]
  q?: string
  stage?: number | null
  /** Nur Namen, die in mehreren Klassen stehen */
  dup?: boolean
  /** Nur Arsenal: Zeilen, die diesem Arsenal zugeordnet sind (bzw. „-“ = keinem) */
  loadout?: string
  sort?: ListSort
  desc?: boolean
  page?: number
}

/** Zeilen mit Filtern, sortiert, seitenweise (100) */
export async function listRows(ctx: ArmaCtx, kind: ArsenalListKind, query: ListQuery) {
  const { settings, pool } = ctx
  return arma(async () => {
    const spec = await specOf(pool, settings, kind)
    const t = q(spec.table)
    const conds: string[] = []
    const params: unknown[] = []
    if (query.groups?.length) {
      conds.push(`${q(spec.group)} IN (?)`)
      params.push(query.groups)
    }
    const term = query.q?.trim()
    if (term) {
      conds.push(`(${q(spec.name)} LIKE ? OR Beschreibung LIKE ?${spec.hasZuordnung ? ' OR Zuordnung LIKE ?' : ''})`)
      params.push(like(term), like(term), ...(spec.hasZuordnung ? [like(term)] : []))
    }
    if (spec.hasStage && query.stage !== undefined && query.stage !== null) {
      conds.push('Stufe = ?')
      params.push(query.stage)
    }
    if (query.dup && spec.perGroup) conds.push(`${q(spec.name)} IN (SELECT x.n FROM (SELECT ${q(spec.name)} AS n FROM ${t} GROUP BY ${q(spec.name)} HAVING COUNT(*) > 1) x)`)
    if (spec.hasZuordnung && query.loadout) {
      if (query.loadout === '-') conds.push('(Zuordnung IS NULL OR TRIM(Zuordnung) = \'\')')
      else {
        // Ganzer Name in der Komma-Liste (Leerzeichen um die Kommas egal)
        conds.push('FIND_IN_SET(?, REPLACE(REPLACE(COALESCE(Zuordnung, \'\'), \' \', \'\'), \'\\t\', \'\')) > 0')
        params.push(query.loadout)
      }
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
    const dir = query.desc ? 'DESC' : 'ASC'
    const by: Record<ListSort, string> = {
      name: `${q(spec.name)} ${dir}, ${q(spec.group)}`,
      group: `${q(spec.group)} ${dir}, ${spec.hasStage ? 'Stufe, ' : ''}${q(spec.name)}`,
      stage: spec.hasStage ? `Stufe ${dir}, ${q(spec.group)}, ${q(spec.name)}` : `${q(spec.group)}, ${q(spec.name)}`,
      updated: `COALESCE(updated_at, created_at) ${dir}, ${q(spec.name)}`,
    }
    const order = by[query.sort ?? 'group'] ?? by.group
    const page = Math.max(1, Math.floor(query.page ?? 1))
    const [{ n } = { n: 0 }] = await armaRows<{ n: number }>(pool, `SELECT COUNT(*) AS n FROM ${t} ${where}`, params)
    const found = await armaRows(pool, `SELECT * FROM ${t} ${where} ORDER BY ${order}, id LIMIT ? OFFSET ?`, [...params, LIST_PAGE_SIZE, (page - 1) * LIST_PAGE_SIZE])
    const rows = found.map(r => rowOf(spec, r))
    if (spec.perGroup && rows.length) {
      const hits = await armaRows<{ n: string, g: string }>(pool, `SELECT ${q(spec.name)} AS n, ${q(spec.group)} AS g FROM ${t} WHERE ${q(spec.name)} IN (?)`, [[...new Set(rows.map(r => r.name))]])
      for (const r of rows) r.alsoIn = hits.filter(h => lower(String(h.n)) === lower(r.name) && String(h.g) !== r.group).map(h => String(h.g))
    }
    return { kind, rows, total: Number(n), page, pageSize: LIST_PAGE_SIZE, extra: spec.extra, hasStage: spec.hasStage, hasZuordnung: spec.hasZuordnung }
  })
}

/* ------------------------------------------------------------------ Schreiben */

export interface ListRowInput {
  name: string
  beschreibung?: string | null
  stufe?: number
  /** nur Arsenal */
  zuordnung?: string[]
  extra?: Record<string, string | number | null>
}

export function checkGroup(kind: ArsenalListKind, g: string) {
  if (!isArsenalName(g)) throw new ServiceError(`„${g}“ ist kein gültiger Name für ${kind === 'loadouts' ? 'einen Typ' : 'eine Klasse'} (Buchstaben, Ziffern, _; höchstens 64).`, 400)
}
export function checkName(n: string) {
  if (!ARMA_CLASSNAME.test(n)) throw new ServiceError(`„${n}“ ist kein gültiger Klassenname (Buchstaben, Ziffern, _ . -).`, 400)
}
export function checkStage(v: number | undefined) {
  if (v !== undefined && (!Number.isInteger(v) || v < 0 || v > ARSENAL_MAX_STAGE)) throw new ServiceError('Stufe: ganze Zahl von 0 bis 7.', 400)
}
export function checkZuordnung(list: string[] | undefined) {
  for (const n of list ?? []) if (!isArsenalName(n)) throw new ServiceError(`„${n}“ ist kein gültiger Arsenal-Name (Buchstaben, Ziffern, _; höchstens 64).`, 400)
}

/** Zusatzspalten: nur bekannte, Werte passend zum Typ */
function extraValues(cols: ListExtraColumn[], extra: Record<string, string | number | null> | undefined): [string, string | number | null][] {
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

/** Schon vorhandene Namen (klein) einer Klasse bzw. beim Arsenal der ganzen Tabelle */
async function takenNames(pool: ArmaPool, spec: Spec, group: string, names: string[]): Promise<Set<string>> {
  if (!names.length) return new Set()
  const scope = spec.perGroup ? ` AND ${q(spec.group)} = ?` : ''
  const hits = await armaRows<{ n: string }>(pool, `SELECT ${q(spec.name)} AS n FROM ${q(spec.table)} WHERE ${q(spec.name)} IN (?)${scope}`, spec.perGroup ? [names, group] : [names])
  return new Set(hits.map(h => lower(String(h.n))))
}

/** Zeilen in eine Klasse einfügen; was es dort schon gibt (beim Arsenal: überhaupt), wird übersprungen */
export async function addListRows(db: Db, ctx: ArmaCtx, actor: Actor, kind: ArsenalListKind, group: string, rows: ListRowInput[]) {
  checkGroup(kind, group)
  if (rows.length > LIST_BULK_MAX) throw new ServiceError(`Höchstens ${LIST_BULK_MAX} Zeilen auf einmal.`, 400)
  for (const r of rows) {
    checkName(r.name)
    checkStage(r.stufe)
    checkZuordnung(r.zuordnung)
  }
  const { settings, pool } = ctx
  return arma(async () => {
    const spec = await specOf(pool, settings, kind)
    const taken = await takenNames(pool, spec, group, rows.map(r => r.name))
    const added: string[] = []
    const skipped: string[] = []
    for (const r of rows) {
      if (taken.has(lower(r.name))) {
        skipped.push(r.name)
        continue
      }
      const extra = extraValues(spec.extra, r.extra)
      const cols: [string, unknown][] = [[spec.group, group], [spec.name, r.name]]
      if (spec.has('Beschreibung')) cols.push(['Beschreibung', r.beschreibung?.trim() || null])
      if (spec.hasStage) cols.push(['Stufe', r.stufe ?? 0])
      if (spec.hasZuordnung) cols.push(['Zuordnung', r.zuordnung?.length ? r.zuordnung.join(',') : null])
      if (spec.has('created_by')) cols.push(['created_by', actor.callsign])
      if (spec.has('updated_by')) cols.push(['updated_by', actor.callsign])
      cols.push(...extra)
      await armaExec(pool, `INSERT INTO ${q(spec.table)} (${cols.map(c => q(c[0])).join(', ')}) VALUES (?)`, [cols.map(c => c[1])])
      taken.add(lower(r.name))
      added.push(r.name)
    }
    if (added.length) await audit(db, actor, 'arsenal.list.add', spec.table, { group, added: added.slice(0, 200), count: added.length })
    return { added: added.length, skipped }
  })
}

export interface ListRowPatch {
  name?: string
  beschreibung?: string | null
  stufe?: number
  /** In eine andere Klasse (bzw. anderen Typ) */
  group?: string
  zuordnung?: string[]
  extra?: Record<string, string | number | null>
}

/** Eine Zeile ändern (auch Klasse wechseln) */
export async function updateListRow(db: Db, ctx: ArmaCtx, actor: Actor, kind: ArsenalListKind, id: number, patch: ListRowPatch) {
  if (patch.name !== undefined) checkName(patch.name)
  if (patch.group !== undefined) checkGroup(kind, patch.group)
  checkStage(patch.stufe)
  checkZuordnung(patch.zuordnung)
  const { settings, pool } = ctx
  return arma(async () => {
    const spec = await specOf(pool, settings, kind)
    const [before] = await armaRows(pool, `SELECT * FROM ${q(spec.table)} WHERE id = ?`, [id])
    if (!before) throw new ServiceError('Diese Zeile gibt es nicht mehr. Bitte neu laden.', 404)
    const name = patch.name ?? String(before[spec.name] ?? '')
    const group = patch.group ?? String(before[spec.group] ?? '')
    const nameChanged = patch.name !== undefined && lower(patch.name) !== lower(String(before[spec.name] ?? ''))
    const groupChanged = patch.group !== undefined && patch.group !== String(before[spec.group] ?? '')
    if (nameChanged || (groupChanged && spec.perGroup)) {
      const scope = spec.perGroup ? ` AND ${q(spec.group)} = ?` : ''
      const dup = await armaRows(pool, `SELECT id FROM ${q(spec.table)} WHERE ${q(spec.name)} = ? AND id <> ?${scope}`, spec.perGroup ? [name, id, group] : [name, id])
      if (dup.length) throw new ServiceError(spec.perGroup ? `„${name}“ gibt es in ${group} schon.` : `„${name}“ steht schon im Arsenal.`, 409)
    }
    const sets: [string, unknown][] = []
    if (patch.name !== undefined) sets.push([spec.name, patch.name])
    if (patch.group !== undefined) sets.push([spec.group, patch.group])
    if (patch.beschreibung !== undefined && spec.has('Beschreibung')) sets.push(['Beschreibung', patch.beschreibung?.trim() || null])
    if (patch.stufe !== undefined && spec.hasStage) sets.push(['Stufe', patch.stufe])
    if (patch.zuordnung !== undefined && spec.hasZuordnung) sets.push(['Zuordnung', patch.zuordnung.length ? patch.zuordnung.join(',') : null])
    sets.push(...extraValues(spec.extra, patch.extra))
    if (!sets.length) return { id }
    if (spec.has('updated_by')) sets.push(['updated_by', actor.callsign])
    await armaExec(pool, `UPDATE ${q(spec.table)} SET ${sets.map(x => `${q(x[0])} = ?`).join(', ')} WHERE id = ?`, [...sets.map(x => x[1]), id])
    const changed = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined))
    await audit(db, actor, 'arsenal.list.edit', spec.table, { id, name: String(before[spec.name] ?? ''), group: String(before[spec.group] ?? ''), before: { beschreibung: str(before.Beschreibung), stufe: before.Stufe ?? null, zuordnung: str(before.Zuordnung) }, changed })
    return { id }
  })
}

export type ListBulk
  = | { action: 'delete' }
    | { action: 'stage', stufe: number }
    | { action: 'move', group: string }
    | { action: 'copy', group: string }
    | { action: 'loadout-add' | 'loadout-remove', loadout: string }

/**
 * Viele Zeilen auf einmal: löschen, Stufe setzen, in eine Klasse verschieben oder kopieren (was es dort schon gibt,
 * wird übersprungen), beim Arsenal einem Arsenal zuordnen oder daraus entfernen.
 */
export async function bulkListRows(db: Db, ctx: ArmaCtx, actor: Actor, kind: ArsenalListKind, ids: number[], op: ListBulk) {
  if (!ids.length) return { changed: 0, skipped: [] as string[] }
  if (ids.length > LIST_BULK_MAX) throw new ServiceError(`Höchstens ${LIST_BULK_MAX} Zeilen auf einmal.`, 400)
  if (op.action === 'stage') checkStage(op.stufe)
  if (op.action === 'move' || op.action === 'copy') checkGroup(kind, op.group)
  if (op.action === 'loadout-add' || op.action === 'loadout-remove') checkZuordnung([op.loadout])
  const { settings, pool } = ctx
  return arma(async () => {
    const spec = await specOf(pool, settings, kind)
    const t = q(spec.table)
    const rows = await armaRows(pool, `SELECT * FROM ${t} WHERE id IN (?)`, [ids])
    const by = spec.has('updated_by') ? `, updated_by = ${pool.escape(actor.callsign)}` : ''
    let changed = 0
    const skipped: string[] = []
    switch (op.action) {
      case 'delete':
        changed = (await armaExec(pool, `DELETE FROM ${t} WHERE id IN (?)`, [ids])).affectedRows
        break
      case 'stage':
        if (!spec.hasStage) throw new ServiceError('Diese Tabelle hat keine Stufe.', 400)
        changed = (await armaExec(pool, `UPDATE ${t} SET Stufe = ?${by} WHERE id IN (?)`, [op.stufe, ids])).affectedRows
        break
      case 'move':
      case 'copy': {
        if (op.action === 'copy' && !spec.perGroup) throw new ServiceError('Im Arsenal steht jedes Item nur einmal; kopieren geht hier nicht.', 400)
        const candidates = rows.filter(r => String(r[spec.group] ?? '') !== op.group)
        const taken = spec.perGroup ? await takenNames(pool, spec, op.group, candidates.map(r => String(r[spec.name] ?? ''))) : new Set<string>()
        const ok = candidates.filter((r) => {
          const n = String(r[spec.name] ?? '')
          if (taken.has(lower(n))) {
            skipped.push(n)
            return false
          }
          taken.add(lower(n))
          return true
        })
        if (!ok.length) break
        if (op.action === 'move') {
          changed = (await armaExec(pool, `UPDATE ${t} SET ${q(spec.group)} = ?${by} WHERE id IN (?)`, [op.group, ok.map(r => Number(r.id))])).affectedRows
          break
        }
        const copy = copyColumns(spec)
        const stamps = byColumns(spec)
        const cols = [...copy, ...stamps]
        const values = ok.map(r => [...copy.map(c => (c === spec.group ? op.group : r[c] ?? null)), ...stamps.map(() => actor.callsign)])
        changed = (await armaExec(pool, `INSERT INTO ${t} (${cols.map(q).join(', ')}) VALUES ?`, [values])).affectedRows
        break
      }
      case 'loadout-add':
      case 'loadout-remove': {
        if (!spec.hasZuordnung) throw new ServiceError('Nur im Arsenal gibt es eine Zuordnung.', 400)
        for (const r of rows) {
          const list = splitZuordnung(str(r.Zuordnung))
          const has = list.some(n => lower(n) === lower(op.loadout))
          if (op.action === 'loadout-add' ? has : !has) continue
          const next = op.action === 'loadout-add' ? [...list, op.loadout] : list.filter(n => lower(n) !== lower(op.loadout))
          await armaExec(pool, `UPDATE ${t} SET Zuordnung = ?${by} WHERE id = ?`, [next.length ? next.join(',') : null, Number(r.id)])
          changed++
        }
        break
      }
    }
    await audit(db, actor, `arsenal.list.bulk.${op.action}`, spec.table, {
      ...op, count: changed, skipped: skipped.slice(0, 100),
      rows: rows.slice(0, 200).map(r => ({ id: Number(r.id), group: String(r[spec.group] ?? ''), name: String(r[spec.name] ?? ''), ...(spec.hasStage ? { stufe: Number(r.Stufe ?? 0) } : {}) })),
    })
    return { changed, skipped }
  })
}

export type ListGroupOp
  = | { action: 'rename', to: string }
    | { action: 'copy', to: string }
    | { action: 'delete' }

/**
 * Ganze Klasse (bzw. Typ): umbenennen (nur in einen neuen Namen), kopieren (Doppelte übersprungen) oder löschen.
 * Umbenennen einer Waffenklasse stellt Shop-Limitierungen und Spieler-Items mit um (`refs`); vor dem Löschen zeigt
 * lists/weapons/usage, wer die Klasse noch nennt (Löschen ändert dort nichts).
 */
export async function changeListGroup(db: Db, ctx: ArmaCtx, actor: Actor, kind: ArsenalListKind, group: string, op: ListGroupOp) {
  checkGroup(kind, group)
  if (op.action !== 'delete') checkGroup(kind, op.to)
  const { settings, pool } = ctx
  return arma(async () => {
    const spec = await specOf(pool, settings, kind)
    const t = q(spec.table)
    const [{ n } = { n: 0 }] = await armaRows<{ n: number }>(pool, `SELECT COUNT(*) AS n FROM ${t} WHERE ${q(spec.group)} = ?`, [group])
    if (!Number(n)) throw new ServiceError(`${group} hat keine Zeilen.`, 404)
    let changed: number
    let refs: WeaponClassUsage | null = null
    let roles = 0
    if (op.action === 'delete') {
      changed = (await armaExec(pool, `DELETE FROM ${t} WHERE ${q(spec.group)} = ?`, [group])).affectedRows
    }
    else {
      if (op.to === group) throw new ServiceError('Der neue Name ist derselbe.', 400)
      const [{ m } = { m: 0 }] = await armaRows<{ m: number }>(pool, `SELECT COUNT(*) AS m FROM ${t} WHERE ${q(spec.group)} = ?`, [op.to])
      if (op.action === 'rename') {
        if (Number(m)) throw new ServiceError(`${op.to} gibt es schon. Zum Zusammenlegen die Zeilen markieren und verschieben.`, 409)
        changed = (await armaExec(pool, `UPDATE ${t} SET ${q(spec.group)} = ?${spec.has('updated_by') ? `, updated_by = ${pool.escape(actor.callsign)}` : ''} WHERE ${q(spec.group)} = ?`, [op.to, group])).affectedRows
        if (kind === 'weapons') refs = await renameWeaponClassRefs(db, pool, settings, group, op.to, actor.callsign)
        // Arsenale je Rolle ziehen mit (Waffen- und Itemklassen)
        if (kind !== 'loadouts') roles = await renameArsenalRoleRefs(db, actor, kind, group, op.to)
      }
      else {
        if (!spec.perGroup) throw new ServiceError('Im Arsenal steht jedes Item nur einmal; kopieren geht hier nicht.', 400)
        const copy = copyColumns(spec)
        const extra = byColumns(spec)
        const select = copy.map(c => (c === spec.group ? '?' : `src.${q(c)}`))
        const before = Number(m)
        const sql = `INSERT INTO ${t} (${[...copy, ...extra].map(q).join(', ')}) SELECT ${[...select, ...extra.map(() => '?')].join(', ')} FROM ${t} src WHERE src.${q(spec.group)} = ? ORDER BY src.id `
          + `ON DUPLICATE KEY UPDATE ${t}.${q(spec.group)} = ${t}.${q(spec.group)}`
        await armaExec(pool, sql, [op.to, ...extra.map(() => actor.callsign), group])
        const [{ k } = { k: 0 }] = await armaRows<{ k: number }>(pool, `SELECT COUNT(*) AS k FROM ${t} WHERE ${q(spec.group)} = ?`, [op.to])
        changed = Number(k) - before
      }
    }
    await audit(db, actor, `arsenal.list.group.${op.action}`, spec.table, { group, ...op, count: changed, ...(refs ? { refs } : {}), ...(roles ? { roles } : {}) })
    return { changed, ...(refs ? { refs } : {}), ...(roles ? { roles } : {}) }
  })
}

/* ------------------------------------------------------------------ Routen */

/** Art aus der Adresse (weapons, items, loadouts), sonst 404 */
export function listKindOf(v: unknown): ArsenalListKind {
  if (!isArsenalListKind(v)) throw new ServiceError('Unbekannte Tabelle.', 404)
  return v
}

/** Verbindung für die neuen Reiter: freigegeben (Schalter oder umgestellt) und Verbindung eingerichtet */
export async function listCtx(db: Db, env: ArmaEnv, viewer: FeatureViewerRef): Promise<ArmaCtx> {
  await requireArsenalLists(db, viewer)
  return requirePool(db, env)
}

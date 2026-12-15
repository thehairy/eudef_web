/**
 * Arsenal, neue Struktur, Reiter Arsenale: persönliche Arsenale stehen in der Spalte Zuordnung der Tabelle Arsenal
 * (Namen kommagetrennt). Damit Tippfehler auffallen und leere Arsenale nicht verschwinden, führt das Portal eine
 * Namensliste mit Notiz (Setting `arsenal.loadouts`); Namen, die nur in der Zuordnung stehen, zeigt es als „nicht in der
 * Liste“. Hier: Übersicht mit Matrix Typ × Arsenal, Arsenal anlegen/umbenennen/kopieren/löschen (schreibt die
 * Zuordnung aller betroffenen Zeilen um), einen ganzen Typ einem Arsenal zuordnen oder entziehen, und die Suche
 * „Wo steckt dieses Item?“ über alle drei Tabellen.
 */
import { eq, schema as s } from '@eudef/db'
import { ARSENAL_LISTS, ARSENAL_NAME_MAX, arsenalListTable, isArsenalName } from '@eudef/domain'
import { armaErrorText, armaExec, armaId as q, armaRows, armaUpdatedBySet } from './arma-sync.ts'
import { splitZuordnung } from './arsenal-lists.ts'
import { renameArsenalRoleRefs } from './arsenal-roles.ts'
import type { ArmaCtx } from './arsenal-tables.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

export const LOADOUTS_SETTING_KEY = 'arsenal.loadouts'
const NOTE_MAX = 200
const lower = (v: string) => v.toLowerCase()

export interface LoadoutEntry { name: string, note: string }

async function arma<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  }
  catch (e) {
    if (e instanceof ServiceError) throw e
    throw new ServiceError(armaErrorText(e), 502)
  }
}

function checkName(n: string) {
  if (!isArsenalName(n)) throw new ServiceError(`„${n}“ ist kein gültiger Arsenal-Name (Buchstaben, Ziffern, _; höchstens ${ARSENAL_NAME_MAX}).`, 400)
}

/** Namensliste aus dem Setting; Ungültiges fällt weg */
export async function loadLoadoutList(db: Db): Promise<LoadoutEntry[]> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, LOADOUTS_SETTING_KEY))
  const list = (row?.value as { list?: unknown } | undefined)?.list
  if (!Array.isArray(list)) return []
  const seen = new Set<string>()
  const out: LoadoutEntry[] = []
  for (const e of list as { name?: unknown, note?: unknown }[]) {
    if (!isArsenalName(e?.name) || seen.has(lower(e.name))) continue
    seen.add(lower(e.name))
    out.push({ name: e.name, note: typeof e.note === 'string' ? e.note.slice(0, NOTE_MAX) : '' })
  }
  return out
}

async function saveLoadoutList(db: Db, actor: Actor, list: LoadoutEntry[]) {
  const value = { list: [...list].sort((a, b) => a.name.localeCompare(b.name)) }
  await db.insert(s.setting).values({ key: LOADOUTS_SETTING_KEY, value, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
}

async function audit(db: Db, actor: Actor, action: string, table: string, data: Record<string, unknown>) {
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity: 'arma', entityId: table.slice(0, 64), data })
}

interface ArsenalRow { id: number, typ: string, zuordnung: string[], raw: string | null }

async function arsenalRows(ctx: ArmaCtx, where = '', params: unknown[] = []): Promise<ArsenalRow[]> {
  const t = q(arsenalListTable(ctx.settings.prefix, 'loadouts'))
  const rows = await armaRows<{ id: number, Typ: string | null, Zuordnung: string | null }>(ctx.pool, `SELECT id, Typ, Zuordnung FROM ${t} ${where}`, params)
  return rows.map(r => ({ id: Number(r.id), typ: String(r.Typ ?? ''), zuordnung: splitZuordnung(r.Zuordnung), raw: r.Zuordnung }))
}

/* ------------------------------------------------------------------ Übersicht */

export interface LoadoutOverview {
  loadouts: { name: string, note: string, count: number, listed: boolean }[]
  /** Typ × Arsenal: Anzahl Items je Arsenal, total = Items des Typs */
  types: { name: string, total: number, counts: Record<string, number> }[]
  /** Items ohne Zuordnung */
  unassigned: number
  total: number
}

export async function loadoutOverview(db: Db, ctx: ArmaCtx): Promise<LoadoutOverview> {
  const list = await loadLoadoutList(db)
  return arma(async () => {
    const rows = await arsenalRows(ctx)
    // Schreibweise aus der Liste gewinnt, sonst die erste in der Datenbank
    const names = new Map<string, { name: string, note: string, listed: boolean, count: number }>()
    for (const e of list) names.set(lower(e.name), { ...e, listed: true, count: 0 })
    const types = new Map<string, { name: string, total: number, counts: Record<string, number> }>()
    let unassigned = 0
    for (const r of rows) {
      const ty = types.get(r.typ) ?? { name: r.typ, total: 0, counts: {} }
      ty.total++
      if (!r.zuordnung.length) unassigned++
      for (const z of r.zuordnung) {
        const e = names.get(lower(z)) ?? { name: z, note: '', listed: false, count: 0 }
        e.count++
        names.set(lower(z), e)
        ty.counts[e.name] = (ty.counts[e.name] ?? 0) + 1
      }
      types.set(r.typ, ty)
    }
    return {
      loadouts: [...names.values()].sort((a, b) => a.name.localeCompare(b.name)),
      types: [...types.values()].sort((a, b) => a.name.localeCompare(b.name)),
      unassigned,
      total: rows.length,
    }
  })
}

/* ------------------------------------------------------------------ Namensliste und Arsenale */

/** Arsenal in die Namensliste aufnehmen bzw. Notiz ändern (ohne Zeilen in der Arma-DB anzufassen) */
export async function saveLoadout(db: Db, actor: Actor, name: string, note: string) {
  checkName(name)
  const list = await loadLoadoutList(db)
  const hit = list.find(e => lower(e.name) === lower(name))
  if (hit) hit.note = note.trim().slice(0, NOTE_MAX)
  else list.push({ name, note: note.trim().slice(0, NOTE_MAX) })
  await saveLoadoutList(db, actor, list)
  await audit(db, actor, hit ? 'arsenal.loadout.note' : 'arsenal.loadout.add', LOADOUTS_SETTING_KEY, { name, note })
  return { name }
}

/** Mehrere Namen in die Liste aufnehmen (Import); vorhandene bleiben mit ihrer Notiz. Liefert die neu aufgenommenen. */
export async function addLoadoutNames(db: Db, actor: Actor, names: readonly string[], note: string): Promise<string[]> {
  for (const n of names) checkName(n)
  const list = await loadLoadoutList(db)
  const known = new Set(list.map(e => lower(e.name)))
  const added: string[] = []
  for (const n of names) {
    if (known.has(lower(n))) continue
    known.add(lower(n))
    list.push({ name: n, note: note.trim().slice(0, NOTE_MAX) })
    added.push(n)
  }
  if (added.length) {
    await saveLoadoutList(db, actor, list)
    await audit(db, actor, 'arsenal.loadout.add', LOADOUTS_SETTING_KEY, { names: added, note })
  }
  return added
}

export type LoadoutOp = { action: 'rename', to: string } | { action: 'copy', to: string } | { action: 'delete' }

/**
 * Ganzes Arsenal: umbenennen oder löschen schreibt die Zuordnung aller Zeilen um, kopieren hängt den neuen Namen überall
 * an, wo der alte steht. Die Namensliste zieht mit.
 */
export async function changeLoadout(db: Db, ctx: ArmaCtx, actor: Actor, name: string, op: LoadoutOp) {
  checkName(name)
  if (op.action !== 'delete') {
    checkName(op.to)
    if (lower(op.to) === lower(name) && op.action === 'copy') throw new ServiceError('Die Kopie braucht einen anderen Namen.', 400)
  }
  const list = await loadLoadoutList(db)
  const table = arsenalListTable(ctx.settings.prefix, 'loadouts')
  const changed = await arma(async () => {
    const rows = (await arsenalRows(ctx)).filter(r => r.zuordnung.some(z => lower(z) === lower(name)))
    if (op.action !== 'delete' && lower(op.to) !== lower(name) && (list.some(e => lower(e.name) === lower(op.to)) || (await arsenalRows(ctx)).some(r => r.zuordnung.some(z => lower(z) === lower(op.to))))) {
      throw new ServiceError(`${op.to} gibt es schon.`, 409)
    }
    const by = await armaUpdatedBySet(ctx.pool, table, actor.callsign)
    let n = 0
    for (const r of rows) {
      const next = op.action === 'delete'
        ? r.zuordnung.filter(z => lower(z) !== lower(name))
        : op.action === 'rename'
          ? r.zuordnung.map(z => (lower(z) === lower(name) ? op.to : z))
          : [...r.zuordnung, op.to]
      await armaExec(ctx.pool, `UPDATE ${q(table)} SET Zuordnung = ?${by} WHERE id = ?`, [next.length ? next.join(',') : null, r.id])
      n++
    }
    return n
  })
  const hit = list.find(e => lower(e.name) === lower(name))
  const next = list.filter(e => op.action === 'copy' || lower(e.name) !== lower(name))
  if (op.action !== 'delete') next.push({ name: op.to, note: hit?.note ?? '' })
  await saveLoadoutList(db, actor, next)
  // „Für alle Rollen“ nennt Arsenale beim Namen: Umbenennen zieht mit
  if (op.action === 'rename') await renameArsenalRoleRefs(db, actor, 'arsenals', name, op.to)
  await audit(db, actor, `arsenal.loadout.${op.action}`, table, { name, ...op, rows: changed })
  return { changed }
}

/** Alle Items eines Typs einem Arsenal zuordnen (on) oder daraus entfernen */
export async function setTypeLoadout(db: Db, ctx: ArmaCtx, actor: Actor, typ: string, loadout: string, on: boolean) {
  checkName(loadout)
  const table = arsenalListTable(ctx.settings.prefix, 'loadouts')
  const changed = await arma(async () => {
    const rows = await arsenalRows(ctx, 'WHERE Typ = ?', [typ])
    const by = await armaUpdatedBySet(ctx.pool, table, actor.callsign)
    let n = 0
    for (const r of rows) {
      const has = r.zuordnung.some(z => lower(z) === lower(loadout))
      if (has === on) continue
      const next = on ? [...r.zuordnung, loadout] : r.zuordnung.filter(z => lower(z) !== lower(loadout))
      await armaExec(ctx.pool, `UPDATE ${q(table)} SET Zuordnung = ?${by} WHERE id = ?`, [next.length ? next.join(',') : null, r.id])
      n++
    }
    return n
  })
  await audit(db, actor, on ? 'arsenal.loadout.type.add' : 'arsenal.loadout.type.remove', table, { typ, loadout, rows: changed })
  return { changed }
}

/* ------------------------------------------------------------------ Wo steckt dieses Item? */

export interface WhereHit {
  kind: 'weapons' | 'items' | 'loadouts'
  id: number
  name: string
  group: string
  stufe: number | null
  zuordnung: string[] | null
  beschreibung: string | null
}

const like = (v: string) => `%${v.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')}%`

/** Klassenname (Teil) in allen drei Tabellen; genaue Treffer zuerst, höchstens 50 je Tabelle */
export async function whereIs(ctx: ArmaCtx, term: string): Promise<{ hits: WhereHit[], more: boolean }> {
  const t = term.trim()
  if (t.length < 2) return { hits: [], more: false }
  return arma(async () => {
    const hits: WhereHit[] = []
    let more = false
    for (const kind of ['weapons', 'items', 'loadouts'] as const) {
      const def = ARSENAL_LISTS[kind]
      const table = q(arsenalListTable(ctx.settings.prefix, kind))
      const extra = kind === 'weapons' ? ', Stufe' : kind === 'loadouts' ? ', Zuordnung' : ''
      const rows = await armaRows<Record<string, unknown>>(ctx.pool,
        `SELECT id, ${q(def.group)} AS g, ${q(def.name)} AS n, Beschreibung${extra} FROM ${table} WHERE ${q(def.name)} LIKE ? OR Beschreibung LIKE ? `
        + `ORDER BY ${q(def.name)} = ? DESC, ${q(def.name)}, ${q(def.group)} LIMIT 51`, [like(t), like(t), t])
      if (rows.length > 50) more = true
      for (const r of rows.slice(0, 50)) {
        hits.push({
          kind,
          id: Number(r.id),
          name: String(r.n ?? ''),
          group: String(r.g ?? ''),
          stufe: kind === 'weapons' ? Number(r.Stufe ?? 0) : null,
          zuordnung: kind === 'loadouts' ? splitZuordnung(r.Zuordnung as string | null) : null,
          beschreibung: r.Beschreibung === null || r.Beschreibung === undefined ? null : String(r.Beschreibung),
        })
      }
    }
    return { hits, more }
  })
}

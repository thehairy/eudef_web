/*
 * Arsenale je Rolle (Wunsch 15.12.2026): welche Waffen- und Itemklassen zu welcher Rolle gehören, damit Spieler unter
 * 05.3 Arsenal nachsehen können, wer was bekommt. Nur zum Nachschauen: das Arma-Script liest die Zuordnung nicht, es
 * gibt keine Tabelle in der Arma-DB (Entscheidung 15.12.2026). Gespeichert im Portal (Setting `arsenal.roles`) je
 * Rollen-ID, damit Umbenennen einer Rolle nichts kostet. „Gleich wie“ übernimmt die Zuordnung einer anderen Rolle,
 * eine Ebene tief; „Für alle Rollen“ gilt zusätzlich für jede Rolle (z. B. Klasse Keine und das Arsenal Basis).
 */
import { ARSENAL_MAX_STAGE } from './arsenal.ts'
import { isArsenalName } from './arsenal-lists.ts'

export const ARSENAL_ROLES_KEY = 'arsenal.roles'
export const ARSENAL_ROLE_NOTE_MAX = 160
/** Höchstens so viele Klassen je Liste (Schutz gegen Unsinn, die echte Liste hat rund zehn Waffenklassen) */
export const ARSENAL_ROLE_LIST_MAX = 60

export type ArsenalRoleKind = 'weapons' | 'items'

export interface ArsenalRoleEntry {
  weapons: string[]
  items: string[]
  /** „Gleich wie“: Rollen-ID, deren Zuordnung gilt (eine Ebene tief) */
  same: number | null
  /** Hinweis für Spieler, z. B. „Ghillie nur bei passender Karte“ */
  note: string
}

export interface ArsenalRolesAll {
  weapons: string[]
  items: string[]
  /** Arsenale aus der Spalte Zuordnung (z. B. Basis) */
  arsenals: string[]
}

export interface ArsenalRolesSetting {
  all: ArsenalRolesAll
  roles: Record<number, ArsenalRoleEntry>
}

export const emptyRoleEntry = (): ArsenalRoleEntry => ({ weapons: [], items: [], same: null, note: '' })

const lower = (v: string) => v.toLowerCase()

/** Namen prüfen und Doppelte (Groß/Klein egal) einmal, Reihenfolge bleibt */
export function cleanClassList(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const x of v) {
    const n = typeof x === 'string' ? x.trim() : x
    if (!isArsenalName(n) || seen.has(lower(n))) continue
    seen.add(lower(n))
    out.push(n)
    if (out.length >= ARSENAL_ROLE_LIST_MAX) break
  }
  return out
}

const cleanNote = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, ARSENAL_ROLE_NOTE_MAX) : '')
const cleanId = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 ? v as number : null)

/** Gespeicherten Wert lesen; Ungültiges fällt still weg */
export function arsenalRolesFrom(raw: unknown): ArsenalRolesSetting {
  const v = (raw && typeof raw === 'object' ? raw : {}) as { all?: Record<string, unknown>, roles?: Record<string, Record<string, unknown>> }
  const all = v.all && typeof v.all === 'object' ? v.all : {}
  const roles: Record<number, ArsenalRoleEntry> = {}
  for (const [k, e] of Object.entries(v.roles && typeof v.roles === 'object' ? v.roles : {})) {
    const id = cleanId(Number(k))
    if (!id || !e || typeof e !== 'object') continue
    const same = cleanId(e.same)
    roles[id] = { weapons: cleanClassList(e.weapons), items: cleanClassList(e.items), same: same === id ? null : same, note: cleanNote(e.note) }
  }
  return { all: { weapons: cleanClassList(all.weapons), items: cleanClassList(all.items), arsenals: cleanClassList(all.arsenals) }, roles }
}

const isEmptyEntry = (e: ArsenalRoleEntry) => !e.weapons.length && !e.items.length && !e.same && !e.note

/** Zum Speichern: leere Einträge fallen weg, Schlüssel als Text */
export function arsenalRolesValue(st: ArsenalRolesSetting): Record<string, unknown> {
  const roles: Record<string, ArsenalRoleEntry> = {}
  for (const [k, e] of Object.entries(st.roles)) if (!isEmptyEntry(e)) roles[k] = e
  return { all: st.all, roles }
}

export interface EffectiveRoleArsenal {
  weapons: string[]
  items: string[]
  /** Rolle, von der „Gleich wie“ übernimmt (null = eigene Zuordnung) */
  from: number | null
  note: string
}

/**
 * Wirksame Zuordnung einer Rolle: „Gleich wie“ eine Ebene tief. Erbt die gewählte Rolle selbst (darf nicht vorkommen,
 * kann aber durch Löschen entstehen), gilt die eigene Zuordnung. Ohne eigenen Hinweis gilt der der gewählten Rolle.
 */
export function effectiveRoleArsenal(st: ArsenalRolesSetting, roleId: number, exists: (id: number) => boolean = () => true): EffectiveRoleArsenal {
  const own = st.roles[roleId] ?? emptyRoleEntry()
  const target = own.same ? st.roles[own.same] : undefined
  if (own.same && exists(own.same) && !target?.same) {
    const t = target ?? emptyRoleEntry()
    return { weapons: t.weapons, items: t.items, from: own.same, note: own.note || t.note }
  }
  return { weapons: own.weapons, items: own.items, from: null, note: own.note }
}

export type ArsenalSameProblem
  = | { kind: 'self' }
    /** Die gewählte Rolle übernimmt selbst von einer anderen */
    | { kind: 'chain', via: number }
    /** Andere Rollen übernehmen von dieser Rolle */
    | { kind: 'heirs', heirs: number[] }

/** Darf `roleId` „Gleich wie“ `same` werden? */
export function arsenalSameProblem(st: ArsenalRolesSetting, roleId: number, same: number | null): ArsenalSameProblem | null {
  if (same === null) return null
  if (same === roleId) return { kind: 'self' }
  const via = st.roles[same]?.same
  if (via) return { kind: 'chain', via }
  const heirs = Object.entries(st.roles).filter(([k, e]) => e.same === roleId && Number(k) !== roleId).map(([k]) => Number(k))
  if (heirs.length) return { kind: 'heirs', heirs }
  return null
}

/** Rollen, die von `roleId` übernehmen */
export const arsenalRoleHeirs = (st: ArsenalRolesSetting, roleId: number) =>
  Object.entries(st.roles).filter(([, e]) => e.same === roleId).map(([k]) => Number(k))

/**
 * Klasse umbenennen (Reiter Waffen-/Itemklassen) oder Arsenal umbenennen (Reiter Arsenale): zieht in allen Rollen und
 * „Für alle“ mit; Groß/Klein egal, Doppelte einmal. Liefert die Zahl der geänderten Listen.
 */
export function renameArsenalRoleClass(st: ArsenalRolesSetting, kind: ArsenalRoleKind | 'arsenals', from: string, to: string): { setting: ArsenalRolesSetting, changed: number } {
  let changed = 0
  const swap = (list: string[]) => {
    if (!list.some(x => lower(x) === lower(from))) return list
    changed++
    return cleanClassList(list.map(x => (lower(x) === lower(from) ? to : x)))
  }
  const all = { ...st.all, [kind]: swap(st.all[kind]) }
  const roles: Record<number, ArsenalRoleEntry> = {}
  for (const [k, e] of Object.entries(st.roles)) roles[Number(k)] = kind === 'arsenals' ? e : { ...e, [kind]: swap(e[kind]) }
  return { setting: { all, roles }, changed }
}

/** Rollen-IDs, deren wirksame Zuordnung die Klasse enthält */
export function rolesWithClass(st: ArsenalRolesSetting, roleIds: readonly number[], kind: ArsenalRoleKind, name: string): number[] {
  return roleIds.filter(id => effectiveRoleArsenal(st, id, x => roleIds.includes(x))[kind].some(x => lower(x) === lower(name)))
}

/** Klassen, die eine Rolle oder „Für alle“ nennt, die es aber nicht (mehr) gibt */
export function unknownArsenalRoleClasses(st: ArsenalRolesSetting, roleIds: readonly number[], known: { weapons: readonly string[], items: readonly string[] }) {
  const w = new Set(known.weapons.map(lower))
  const i = new Set(known.items.map(lower))
  const out: { roleId: number | null, kind: ArsenalRoleKind, name: string }[] = []
  const check = (roleId: number | null, e: { weapons: string[], items: string[] }) => {
    for (const n of e.weapons) if (!w.has(lower(n))) out.push({ roleId, kind: 'weapons', name: n })
    for (const n of e.items) if (!i.has(lower(n))) out.push({ roleId, kind: 'items', name: n })
  }
  check(null, st.all)
  for (const id of roleIds) if (st.roles[id]) check(id, st.roles[id])
  return out
}

/** Stufe, bis zu der eine Rangzahl freischaltet (wie das Script: alles bis zur Zahl, ab 7 alles) */
export const arsenalStageFor = (rangZahl: number | null | undefined) => Math.min(Math.max(Math.trunc(rangZahl ?? 0), 0), ARSENAL_MAX_STAGE)

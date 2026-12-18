/**
 * Was sich beim Speichern eines Briefings geändert hat (FED-15): kurze Zeilen für den Missionsverlauf und die
 * Nachricht an den Hauptzeus, z. B. „Fahrzeug entfernt: Boxer (2×)“. Bewusst grob: je Baustein bzw. Feld eine Zeile,
 * nur bei Fahrzeugen genauer (darum ging es im Wunsch).
 */
import { BRIEFING_FIELD_LABELS, BRIEFING_TEXT_FIELDS, type Briefing } from './briefing.ts'
import { BLOCK_SPECS, type BriefingBlock, type BriefingVehicle } from './briefing-blocks.ts'

/** Höchstens so viele Zeilen, der Rest als „… und N weitere Änderungen“ */
export const BRIEFING_CHANGE_ITEMS_MAX = 15
/** Länge des Änderungsgrunds */
export const BRIEFING_REASON_MAX = 500

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** Anzeigename eines Bausteins: eigene Überschrift/Bezeichnung, sonst der Name des Typs */
function blockName(b: BriefingBlock): string {
  const own = (b.d.title || b.d.label || '').trim()
  const spec = BLOCK_SPECS[b.t]?.name ?? b.t
  return own && own !== spec ? `${spec} „${own.slice(0, 40)}“` : spec
}

/** Katalog-Namen je Fahrzeug-ID: Katalog-Fahrzeuge tragen im Briefing oft keinen eigenen Namen */
export type VehicleNames = ReadonlyMap<number, string>
const vehicleKey = (v: BriefingVehicle) => (v.vid != null ? `#${v.vid}` : `t:${(v.name ?? '').trim().toLowerCase()}`)
const vehicleName = (v: BriefingVehicle, names?: VehicleNames) => (v.name ?? '').trim() || (v.vid != null ? names?.get(v.vid) : '') || 'Fahrzeug'
const vehicleLabel = (v: BriefingVehicle, names?: VehicleNames) => `${vehicleName(v, names)}${v.count > 1 ? ` (${v.count}×)` : ''}`

/** Fahrzeuge eines Bausteins vergleichen; Gleichnamige werden der Reihe nach einander zugeordnet */
export function vehicleChangeItems(before: readonly BriefingVehicle[], after: readonly BriefingVehicle[], names?: VehicleNames): string[] {
  const out: string[] = []
  const rest = [...before]
  for (const v of after) {
    const i = rest.findIndex(o => vehicleKey(o) === vehicleKey(v))
    if (i < 0) {
      out.push(`Fahrzeug hinzugefügt: ${vehicleLabel(v, names)}`)
      continue
    }
    const o = rest.splice(i, 1)[0]!
    const name = vehicleName(v, names)
    if (o.count !== v.count) out.push(`${name}: Anzahl ${o.count} → ${v.count}`)
    if (!same(o.arms, v.arms)) out.push(v.arms ? `${name}: Bewaffnung angepasst` : `${name}: Bewaffnung auf Standard zurückgesetzt`)
    if (o.assign !== v.assign) out.push(`${name}: Zuteilung geändert`)
    if ((o.note ?? '').trim() !== (v.note ?? '').trim()) out.push(`${name}: Hinweis geändert`)
  }
  for (const o of rest) out.push(`Fahrzeug entfernt: ${vehicleLabel(o, names)}`)
  return out
}

/** Baustein ohne die Teile, die getrennt verglichen werden (Fahrzeuge, eingefrorene Bewaffnung) */
function blockBody(b: BriefingBlock) {
  const { vehicles: _v, ...d } = b.d
  return { t: b.t, lay: b.lay ?? null, vis: b.vis ?? null, d }
}
const vehiclesOf = (b: BriefingBlock) => (b.d.vehicles ?? []).map(({ std: _s, ...v }) => v)

function blockChangeItems(before: readonly BriefingBlock[], after: readonly BriefingBlock[], names?: VehicleNames): string[] {
  const out: string[] = []
  const old = new Map(before.map(b => [b.id, b]))
  for (const b of after) {
    const o = old.get(b.id)
    if (!o) {
      out.push(`Baustein hinzugefügt: ${blockName(b)}`)
      out.push(...vehicleChangeItems([], vehiclesOf(b), names))
      continue
    }
    old.delete(b.id)
    if (o.on !== b.on) out.push(`${blockName(b)} ${b.on ? 'eingeblendet' : 'ausgeblendet'}`)
    if (!same(blockBody(o), blockBody(b))) out.push(`${blockName(b)} geändert`)
    out.push(...vehicleChangeItems(vehiclesOf(o), vehiclesOf(b), names))
  }
  for (const o of old.values()) out.push(`Baustein entfernt: ${blockName(o)}${o.d.vehicles?.length ? ` (mit ${o.d.vehicles.length} Fahrzeug${o.d.vehicles.length === 1 ? '' : 'en'})` : ''}`)
  const ids = (l: readonly BriefingBlock[], keep: ReadonlySet<string>) => l.map(b => b.id).filter(id => keep.has(id))
  const both = new Set(before.map(b => b.id).filter(id => after.some(b => b.id === id)))
  if (!same(ids(before, both), ids(after, both))) out.push('Reihenfolge der Bausteine geändert')
  return out
}

/** Klassisches Briefing (ohne Baukasten): je Feld eine Zeile */
function legacyChangeItems(before: Briefing, after: Briefing): string[] {
  const out: string[] = []
  for (const k of BRIEFING_TEXT_FIELDS) if ((before[k] ?? '').trim() !== (after[k] ?? '').trim()) out.push(`${BRIEFING_FIELD_LABELS[k]} geändert`)
  if (!same(before.phasen ?? [], after.phasen ?? [])) out.push('Phasen geändert')
  if (!same(before.tasks ?? {}, after.tasks ?? {})) out.push('Aufträge je Team geändert')
  if (!same(before.nets ?? {}, after.nets ?? {}) || !same(before.radio ?? {}, after.radio ?? {})) out.push('Funk geändert')
  if (!same(before.reading ?? [], after.reading ?? [])) out.push('Weiterführendes geändert')
  return out
}

/** Änderungen zwischen zwei Briefing-Ständen; `before` = null: erstes Speichern; `names` = Katalog-Namen der Fahrzeuge */
export function briefingChangeItems(before: Briefing | null, after: Briefing, names?: VehicleNames): string[] {
  let out: string[]
  if (!before) out = []
  else if (before.blocks && after.blocks) out = blockChangeItems(before.blocks, after.blocks, names)
  else if (!before.blocks && after.blocks) out = ['Briefing in den Baukasten übernommen']
  else out = legacyChangeItems(before, after)
  if (!same(before?.map ?? null, after.map ?? null) && (before?.map?.view || after.map?.view)) out.push('Lagekarte geändert')
  if (out.length > BRIEFING_CHANGE_ITEMS_MAX) {
    const more = out.length - (BRIEFING_CHANGE_ITEMS_MAX - 1)
    out = [...out.slice(0, BRIEFING_CHANGE_ITEMS_MAX - 1), `… und ${more} weitere Änderungen`]
  }
  return out
}

/** Grund bereinigen: Leerraum zusammenfassen, kürzen; leer → '' */
export function cleanBriefingReason(v: unknown): string {
  if (typeof v !== 'string') return ''
  return v.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, BRIEFING_REASON_MAX).trim()
}

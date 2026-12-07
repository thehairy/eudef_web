/*
 * Slotvorlagen als JSON-Datei austauschen (02.1 Meine Vorlagen ↔ 06.1 Slotvorlagen, auch zwischen Portalen).
 * Rollen, Bereiche, DLCs und feste Inhaber stehen in der Datei mit Namen statt Datenbank-IDs, damit eine Datei
 * auch in einem anderen Portal (lokal ↔ Produktion) passt. Beim Einlesen werden die Namen wieder auf IDs
 * abgebildet; was es hier nicht gibt, fällt mit Hinweis weg. Unbekannte Felder werden ignoriert, damit ältere
 * Portale neuere Dateien lesen können, solange `version` nicht steigt.
 */
import { normalizeCondition } from './conditions.ts'
import { type ListRadio, normalizeGroupRadio, normalizeListRadio, normalizeRadioSetting, type RadioSetting } from './radio.ts'
import { GROUP_KIND_LABELS, type GroupDef, type GroupKind, type GroupMode, SIDES, type SlotDef } from './types.ts'

export const SLOT_TEMPLATE_FORMAT = 'eudef-slotvorlage'
/** Erhöhen, sobald eine Änderung von älteren Portalen nicht mehr gelesen werden kann */
export const SLOT_TEMPLATE_VERSION = 1

export type SlotTemplateType = 'teamSet' | 'preset'

export interface SlotTemplateLists {
  roles: readonly { id: number, name: string, areaId: number }[]
  areas: readonly { id: number, code: string, name: string }[]
  dlcs: readonly { id: number, name: string }[]
  members: readonly { id: number, callsign: string }[]
  /** Funkgeräte (Funkplan); fehlt die Liste, bleibt Funk beim Export/Import außen vor */
  radios?: readonly { id: number, name: string }[]
}

/** Funk in der Datei: Gerät per Name statt ID */
export interface SlotTemplateFileRadio { device: string | null, value: string }

export interface SlotTemplateFileSlot {
  role: string
  /** Bereichskürzel; null = Standardbereich der Rolle */
  area: string | null
  condition: unknown
  squad: string
  /** Callsign des festen Inhabers */
  fixed: string | null
  buddyTeam: number | null
  note: string
  dlcs: string[]
}

export interface SlotTemplateFileGroup {
  key: string
  name: string
  kind: string
  side: string
  mode: string
  isOpen: boolean
  note: string
  squads: { key: string, name: string, note: string, radio?: SlotTemplateFileRadio | null }[]
  radio?: { sr: SlotTemplateFileRadio | null, lr: string | null, reportsTo: string } | null
  slots: SlotTemplateFileSlot[]
}

export interface SlotTemplateFile {
  format: typeof SLOT_TEMPLATE_FORMAT
  version: number
  type: SlotTemplateType
  name: string
  exportedAt: string
  groups: SlotTemplateFileGroup[]
  /** Longrange-Netze der Team-Vorlage */
  radio?: { nets: (SlotTemplateFileRadio & { key: string, name: string, call: string })[] } | null
}

/** Grenzen wie beim Speichern (GroupsSchema) */
export const SLOT_TEMPLATE_LIMITS = { groups: 40, slots: 60, squads: 10 } as const

/** Slotliste in das Dateiformat bringen */
export function toSlotTemplateFile(name: string, groups: readonly GroupDef[], lists: SlotTemplateLists, type: SlotTemplateType = 'teamSet', now = new Date(), radio?: ListRadio | null): SlotTemplateFile {
  const radioName = new Map((lists.radios ?? []).map(d => [d.id, d.name]))
  const fr = (x: RadioSetting | null | undefined): SlotTemplateFileRadio | null => (x ? { device: x.radioId ? (radioName.get(x.radioId) ?? null) : null, value: x.value } : null)
  const withRadio = !!lists.radios
  const role = new Map(lists.roles.map(r => [r.id, r]))
  const area = new Map(lists.areas.map(a => [a.id, a.code]))
  const dlc = new Map(lists.dlcs.map(d => [d.id, d.name]))
  const member = new Map(lists.members.map(m => [m.id, m.callsign]))
  return {
    format: SLOT_TEMPLATE_FORMAT,
    version: SLOT_TEMPLATE_VERSION,
    type,
    name,
    exportedAt: now.toISOString(),
    groups: groups.map(g => ({
      key: g.key,
      name: g.name,
      kind: g.kind,
      side: g.side,
      mode: g.mode,
      isOpen: g.isOpen,
      note: g.note,
      squads: g.squads.map(q => ({ key: q.key, name: q.name, note: q.note, ...(withRadio && q.radio ? { radio: fr(q.radio) } : {}) })),
      ...(withRadio && g.radio ? { radio: { sr: fr(g.radio.sr), lr: g.radio.lr, reportsTo: g.radio.reportsTo } } : {}),
      slots: g.slots.map((s) => {
        const r = role.get(s.roleId)
        return {
          role: r?.name ?? `Rolle ${s.roleId}`,
          area: r && s.areaId === r.areaId ? null : (area.get(s.areaId) ?? null),
          condition: s.condition,
          squad: s.squadKey,
          fixed: s.fixedMemberId ? (member.get(s.fixedMemberId) ?? null) : null,
          buddyTeam: s.buddyTeam,
          note: s.note,
          dlcs: s.dlcIds.map(d => dlc.get(d)).filter((x): x is string => !!x),
        }
      }),
    })),
    ...(withRadio && radio?.nets.length ? { radio: { nets: radio.nets.map(n => ({ key: n.key, name: n.name, call: n.call, ...fr(n)! })) } } : {}),
  }
}

export type SlotTemplateReadResult
  = | { ok: true, type: SlotTemplateType, name: string, groups: GroupDef[], radio: ListRadio | null, warnings: string[] }
    | { ok: false, error: string }

const key = (s: unknown) => String(s ?? '').trim().toLocaleLowerCase('de')
const str = (v: unknown, max: number) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max)
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {})

/** Datei (bereits per JSON.parse gelesen) prüfen und auf die IDs dieses Portals abbilden */
export function readSlotTemplateFile(raw: unknown, lists: SlotTemplateLists): SlotTemplateReadResult {
  const f = obj(raw)
  if (f.format !== SLOT_TEMPLATE_FORMAT) return { ok: false, error: 'Das ist keine EUDEF-Slotvorlage.' }
  const version = Number(f.version)
  if (!Number.isInteger(version) || version < 1) return { ok: false, error: 'Die Datei hat keine gültige Formatversion.' }
  if (version > SLOT_TEMPLATE_VERSION) return { ok: false, error: `Die Datei stammt aus einer neueren Portalversion (Format ${version}, hier ${SLOT_TEMPLATE_VERSION}).` }
  const rawGroups = arr(f.groups)
  if (rawGroups.length > SLOT_TEMPLATE_LIMITS.groups) return { ok: false, error: `Die Datei hat ${rawGroups.length} Teams, erlaubt sind ${SLOT_TEMPLATE_LIMITS.groups}.` }

  const roleByName = new Map(lists.roles.map(r => [key(r.name), r]))
  const areaByCode = new Map(lists.areas.flatMap(a => [[key(a.code), a.id], [key(a.name), a.id]] as const))
  const dlcByName = new Map(lists.dlcs.map(d => [key(d.name), d.id]))
  const memberByCallsign = new Map(lists.members.map(m => [key(m.callsign), m.id]))
  const radioByName = new Map((lists.radios ?? []).map(d => [key(d.name), d.id]))
  const warnings: string[] = []
  const missing = { roles: new Set<string>(), areas: new Set<string>(), dlcs: new Set<string>(), members: new Set<string>(), radios: new Set<string>() }
  const rr = (v: unknown): RadioSetting | null => {
    if (!lists.radios || !v || typeof v !== 'object') return null
    const o = obj(v)
    const dev = str(o.device, 64).trim()
    const radioId = dev ? (radioByName.get(key(dev)) ?? null) : null
    if (dev && !radioId) missing.radios.add(dev)
    return normalizeRadioSetting({ radioId, value: str(o.value, 32) })
  }
  let unknownKinds = 0

  const groups: GroupDef[] = []
  for (const [gi, rg] of rawGroups.entries()) {
    const g = obj(rg)
    const name = str(g.name, 128).trim() || `Team ${gi + 1}`
    const rawSlots = arr(g.slots)
    if (rawSlots.length > SLOT_TEMPLATE_LIMITS.slots) return { ok: false, error: `Team „${name}“ hat ${rawSlots.length} Slots, erlaubt sind ${SLOT_TEMPLATE_LIMITS.slots}.` }
    const kindRaw = str(g.kind, 32)
    const kind: GroupKind = kindRaw in GROUP_KIND_LABELS ? kindRaw as GroupKind : 'gruppe'
    if (kindRaw && kind !== kindRaw) unknownKinds++
    const mode: GroupMode = g.mode === 'on_demand' || g.mode === 'off' ? g.mode : 'on'
    const side = str(g.side, 16)
    const squads = arr(g.squads).slice(0, SLOT_TEMPLATE_LIMITS.squads).map(obj)
      .map(q => ({ key: str(q.key, 8), name: str(q.name, 128), note: str(q.note, 512), ...(q.radio ? { radio: rr(q.radio) } : {}) })).filter(q => q.key)
    const slots: SlotDef[] = []
    for (const rs of rawSlots) {
      const s = obj(rs)
      const roleName = str(s.role, 128).trim()
      const role = roleByName.get(key(roleName))
      if (!role) {
        missing.roles.add(roleName || '(ohne Rolle)')
        continue
      }
      let areaId = role.areaId
      if (s.area != null && s.area !== '') {
        const a = areaByCode.get(key(s.area))
        if (a) areaId = a
        else missing.areas.add(str(s.area, 64))
      }
      let fixedMemberId: number | null = null
      if (s.fixed != null && s.fixed !== '') {
        fixedMemberId = memberByCallsign.get(key(s.fixed)) ?? null
        if (!fixedMemberId) missing.members.add(str(s.fixed, 64))
      }
      const dlcIds: number[] = []
      for (const d of arr(s.dlcs)) {
        const id = dlcByName.get(key(d))
        if (id) {
          if (!dlcIds.includes(id)) dlcIds.push(id)
        }
        else missing.dlcs.add(str(d, 128))
      }
      const bt = Number(s.buddyTeam)
      slots.push({
        roleId: role.id,
        areaId,
        condition: normalizeCondition(s.condition),
        squadKey: str(s.squad, 8),
        fixedMemberId,
        buddyTeam: Number.isInteger(bt) && bt >= 1 && bt <= 5 ? bt : null,
        note: str(s.note, 512),
        dlcIds: dlcIds.slice(0, 30),
      })
    }
    groups.push({
      key: str(g.key, 32).replace(/[^\w-]/g, '') || `t${gi}`,
      name,
      kind,
      side: SIDES.some(x => x.value === side) ? side : '',
      mode,
      isOpen: g.isOpen === true,
      note: str(g.note, 512),
      ...(g.radio && lists.radios ? { radio: normalizeGroupRadio({ ...obj(g.radio), sr: rr(obj(g.radio).sr) }) } : {}),
      squads,
      slots,
    })
  }

  const list = (s: Set<string>) => [...s].map(x => `„${x}“`).join(', ')
  if (missing.roles.size) warnings.push(`Unbekannte Rollen, Slots weggelassen: ${list(missing.roles)}.`)
  if (missing.areas.size) warnings.push(`Unbekannte Bereiche, Standardbereich der Rolle genommen: ${list(missing.areas)}.`)
  if (missing.dlcs.size) warnings.push(`Unbekannte DLCs weggelassen: ${list(missing.dlcs)}.`)
  if (missing.members.size) warnings.push(`Feste Inhaber nicht gefunden, Slots offen gelassen: ${list(missing.members)}.`)
  if (missing.radios.size) warnings.push(`Unbekannte Funkgeräte, Netze ohne Gerät übernommen: ${list(missing.radios)}.`)
  if (unknownKinds) warnings.push(`${unknownKinds} Team(s) mit unbekannter Art als „Gruppe“ übernommen.`)

  return {
    ok: true,
    type: f.type === 'preset' ? 'preset' : 'teamSet',
    name: str(f.name, 128).trim() || 'Importierte Vorlage',
    groups,
    radio: lists.radios && f.radio ? normalizeListRadio({ nets: arr(obj(f.radio).nets).map(n => ({ ...obj(n), ...rr(n) })) }) : null,
    warnings,
  }
}

/** Dateiname für den Download, z. B. „slotvorlage-kompanie-standard.json“ */
export function slotTemplateFileName(name: string, type: SlotTemplateType = 'teamSet'): string {
  const slug = name.toLocaleLowerCase('de').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
  return `${type === 'preset' ? 'preset' : 'slotvorlage'}-${slug || 'export'}.json`
}

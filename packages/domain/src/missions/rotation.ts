import type { EventType } from './event.ts'
import { isZeusGroup } from './radio.ts'
import { type GroupDef, groupShortName, type GroupKind, parseSlotKey } from './types.ts'

/*
 * Slot-Rotation gegen Dauerbesetzung (Wunsch thehairy 08.12.2026): Wer X Mal hintereinander denselben Slot,
 * dieselbe Rolle oder denselben Bereich gespielt hat, bekommt für die nächste Mission eine Folge – Wartezeit nach
 * der Slot-Öffnung, kein Übernehmen, nur vorläufiger Sitz oder ganz gesperrt. Alles je Regel einstellbar
 * (Adminpanel › Missionen › Einstellungen, setting 'slotRotation'). Führungs- und Zeus-Slots sind standardmäßig
 * ausgenommen. Was der Zeus einteilt, unterliegt keiner Folge (Zeus-Modus geht immer).
 */

export const ROTATION_SETTING = 'slotRotation'

export const ROTATION_SCOPES = ['slot', 'role', 'area'] as const
export type RotationScope = (typeof ROTATION_SCOPES)[number]
export const ROTATION_SCOPE_LABELS: Record<RotationScope, string> = {
  slot: 'Gleicher Slot (Team + Rolle)',
  role: 'Gleiche Rolle (jedes Team)',
  area: 'Gleicher Bereich',
}

export const ROTATION_ACTIONS = ['wait', 'noTakeover', 'soft', 'block'] as const
export type RotationAction = (typeof ROTATION_ACTIONS)[number]
export const ROTATION_ACTION_LABELS: Record<RotationAction, string> = {
  wait: 'Wartezeit nach Slot-Öffnung',
  noTakeover: 'Kein Übernehmen',
  soft: 'Nur vorläufig (andere dürfen übernehmen)',
  block: 'Gesperrt für die nächste Mission',
}

export const ROTATION_STREAK_MAX = 20
export const ROTATION_WAIT_MAX = 168
export const ROTATION_RULES_MAX = 20

export interface RotationRule {
  id: string
  name: string
  enabled: boolean
  /** Was als „gleich“ gilt */
  scope: RotationScope
  /** So oft hintereinander, dann greift die Folge (2–20) */
  streak: number
  /** Eine ausgelassene Mission (ohne Slot) unterbricht die Serie; sonst zählen nur eigene Einsätze */
  breakOnSkip: boolean
  /** Diese Eventarten zählen zur Serie, und nur bei ihnen greift die Folge */
  eventTypes: EventType[]
  action: RotationAction
  /** Wartezeit in Stunden ab Slot-Öffnung (action = wait) */
  waitHours: number
  /** Nur diese Rollen (leer = alle) */
  roleIds: number[]
  /** Nur diese Bereiche (leer = alle) */
  areaIds: number[]
  /** Diese Rollen nie */
  exceptRoleIds: number[]
  /** Führungsrollen ausnehmen (Rolle mit Führungsebene oder Fachführung) */
  exceptLeadRoles: boolean
  /** Führungsgruppen (Art „Führung“) und Gruppenführung im Team ausnehmen */
  exceptLeadSlots: boolean
  /** Zeus-Slots ausnehmen */
  exceptZeus: boolean
  /** Feste Inhaber auf ihrem festen Slot ausnehmen */
  exceptFixed: boolean
  /** Vom Zeus eingeteilte Slots zählen zur Serie */
  countZeusAssigned: boolean
}

export interface RotationSettings {
  enabled: boolean
  rules: RotationRule[]
}

export const DEFAULT_ROTATION_SETTINGS: RotationSettings = { enabled: false, rules: [] }

export function newRotationRule(id: string): RotationRule {
  return {
    id,
    name: 'Neue Regel',
    enabled: true,
    scope: 'slot',
    streak: 3,
    breakOnSkip: false,
    eventTypes: ['main_event'],
    action: 'wait',
    waitHours: 6,
    roleIds: [],
    areaIds: [],
    exceptRoleIds: [],
    exceptLeadRoles: true,
    exceptLeadSlots: true,
    exceptZeus: true,
    exceptFixed: true,
    countZeusAssigned: false,
  }
}

const EVENT_KEYS: readonly EventType[] = ['main_event', 'off_duty', 'drill', 'training']
const ids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is number => Number.isInteger(x) && x > 0))] : [])
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
const int = (v: unknown, d: number, min: number, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : d)

/** Gespeicherten Wert lesen; Unbekanntes fällt auf Standardwerte zurück */
export function normalizeRotationSettings(raw: unknown): RotationSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const rules = (Array.isArray(r.rules) ? r.rules : []).slice(0, ROTATION_RULES_MAX).map((x, i) => {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
    const d = newRotationRule(typeof o.id === 'string' && o.id ? o.id.slice(0, 32) : `r${i + 1}`)
    return {
      ...d,
      name: typeof o.name === 'string' ? o.name.trim().slice(0, 64) || d.name : d.name,
      enabled: bool(o.enabled, d.enabled),
      scope: ROTATION_SCOPES.includes(o.scope as RotationScope) ? o.scope as RotationScope : d.scope,
      streak: int(o.streak, d.streak, 2, ROTATION_STREAK_MAX),
      breakOnSkip: bool(o.breakOnSkip, d.breakOnSkip),
      eventTypes: Array.isArray(o.eventTypes) ? EVENT_KEYS.filter(k => (o.eventTypes as unknown[]).includes(k)) : d.eventTypes,
      action: ROTATION_ACTIONS.includes(o.action as RotationAction) ? o.action as RotationAction : d.action,
      waitHours: int(o.waitHours, d.waitHours, 1, ROTATION_WAIT_MAX),
      roleIds: ids(o.roleIds),
      areaIds: ids(o.areaIds),
      exceptRoleIds: ids(o.exceptRoleIds),
      exceptLeadRoles: bool(o.exceptLeadRoles, d.exceptLeadRoles),
      exceptLeadSlots: bool(o.exceptLeadSlots, d.exceptLeadSlots),
      exceptZeus: bool(o.exceptZeus, d.exceptZeus),
      exceptFixed: bool(o.exceptFixed, d.exceptFixed),
      countZeusAssigned: bool(o.countZeusAssigned, d.countZeusAssigned),
    } satisfies RotationRule
  })
  // Doppelte IDs entschärfen
  const seen = new Set<string>()
  for (const x of rules) {
    while (seen.has(x.id)) x.id = `${x.id}x`
    seen.add(x.id)
  }
  return { enabled: bool(r.enabled, false), rules }
}

/** Fehler beim Speichern (leer = gültig) */
export function rotationSettingsErrors(s: RotationSettings): string[] {
  const out: string[] = []
  if (s.rules.length > ROTATION_RULES_MAX) out.push(`Höchstens ${ROTATION_RULES_MAX} Regeln.`)
  s.rules.forEach((r, i) => {
    const n = r.name || `Regel ${i + 1}`
    if (!r.name.trim()) out.push(`Regel ${i + 1}: Bitte einen Namen angeben.`)
    if (!Number.isInteger(r.streak) || r.streak < 2 || r.streak > ROTATION_STREAK_MAX) out.push(`${n}: „Hintereinander“ muss zwischen 2 und ${ROTATION_STREAK_MAX} liegen.`)
    if (!r.eventTypes.length) out.push(`${n}: Mindestens eine Eventart wählen.`)
    if (r.action === 'wait' && (!Number.isInteger(r.waitHours) || r.waitHours < 1 || r.waitHours > ROTATION_WAIT_MAX)) out.push(`${n}: Wartezeit 1 bis ${ROTATION_WAIT_MAX} Stunden.`)
    if (r.roleIds.some(id => r.exceptRoleIds.includes(id))) out.push(`${n}: Eine Rolle ist gleichzeitig ausgewählt und ausgenommen.`)
  })
  return out
}

/* ------------------------------------------------------------------ Auswertung */

/** Ein Slot mit den Merkmalen, die für Rotation zählen */
export interface RotationSlot {
  /** Kurzname des Teams („Alpha“), für „gleicher Slot“ */
  team: string
  roleId: number
  areaId: number
  groupKind: GroupKind
  /** Gruppenführung im Team (Trupp „L“) */
  leadSquad: boolean
  zeusGroup: boolean
  /** Rolle mit Führungsebene oder Fachführung */
  leadRole: boolean
  /** Das Mitglied ist fester Inhaber dieses Slots */
  fixed: boolean
  /** Vom Zeus eingeteilt bzw. bestätigt */
  zeusAssigned: boolean
}

/** Vergangene Mission eines Mitglieds; slot = null, wenn es dort keinen Slot hatte */
export interface RotationHistoryEntry {
  type: EventType
  slot: RotationSlot | null
}

function excluded(r: RotationRule, x: RotationSlot): boolean {
  if (r.roleIds.length && !r.roleIds.includes(x.roleId)) return true
  if (r.areaIds.length && !r.areaIds.includes(x.areaId)) return true
  if (r.exceptRoleIds.includes(x.roleId)) return true
  if (r.exceptLeadRoles && x.leadRole) return true
  if (r.exceptLeadSlots && (x.groupKind === 'fuehrung' || x.leadSquad)) return true
  if (r.exceptZeus && x.zeusGroup) return true
  return false
}

function same(scope: RotationScope, a: RotationSlot, b: RotationSlot): boolean {
  if (scope === 'area') return a.areaId === b.areaId
  if (scope === 'role') return a.roleId === b.roleId
  return a.roleId === b.roleId && a.team.toLowerCase() === b.team.toLowerCase()
}

/**
 * Länge der Serie (neueste zuerst): wie oft hintereinander das Mitglied „dasselbe“ wie `target` gespielt hat.
 * Einträge, die die Regel nicht zählt (ausgenommen, vom Zeus eingeteilt, fester Slot), sind neutral.
 * Eine Mission ohne Slot unterbricht nur mit `breakOnSkip`.
 */
export function rotationStreak(r: RotationRule, target: RotationSlot, history: readonly RotationHistoryEntry[]): number {
  let n = 0
  for (const h of history) {
    if (!r.eventTypes.includes(h.type)) continue
    const x = h.slot
    if (!x) {
      if (r.breakOnSkip) break
      continue
    }
    if (excluded(r, x) || (x.zeusAssigned && !r.countZeusAssigned) || (x.fixed && r.exceptFixed)) {
      // Zählt nicht, unterbricht aber, wenn es etwas anderes war
      if (same(r.scope, x, target)) continue
      break
    }
    if (!same(r.scope, x, target)) break
    n++
  }
  return n
}

export interface RotationHit {
  block: boolean
  /** Slotten/Übernehmen erst ab (in der Zukunft) */
  waitUntil: Date | null
  noTakeover: boolean
  /** Sitzt nur vorläufig: andere mit Freigabe dürfen übernehmen */
  soft: boolean
  /** Begründungen, z. B. „3× hintereinander Alpha – Truppführer (Regel „Teams tauschen“)“ */
  reasons: string[]
}

export interface RotationContext {
  settings: RotationSettings
  missionType: EventType
  /** Beginn der Anmeldung (Öffnung, sonst Veröffentlichung) */
  opensAt: Date | null
  now: Date
  roleName: (id: number) => string
  areaName: (id: number) => string
}

/** Folgen der Rotation für ein Mitglied auf einem Slot; null = keine */
export function rotationHit(ctx: RotationContext, target: RotationSlot, history: readonly RotationHistoryEntry[]): RotationHit | null {
  if (!ctx.settings.enabled) return null
  const hit: RotationHit = { block: false, waitUntil: null, noTakeover: false, soft: false, reasons: [] }
  for (const r of ctx.settings.rules) {
    if (!r.enabled || !r.eventTypes.includes(ctx.missionType) || excluded(r, target)) continue
    if (target.fixed && r.exceptFixed) continue
    const n = rotationStreak(r, target, history)
    if (n < r.streak) continue
    let applies = true
    if (r.action === 'block') hit.block = true
    else if (r.action === 'noTakeover') hit.noTakeover = true
    else if (r.action === 'soft') hit.soft = true
    else {
      const until = ctx.opensAt ? new Date(ctx.opensAt.getTime() + r.waitHours * 36e5) : null
      if (until && ctx.now < until) hit.waitUntil = !hit.waitUntil || until > hit.waitUntil ? until : hit.waitUntil
      else applies = false
    }
    if (applies) {
      const what = r.scope === 'area' ? `im Bereich ${ctx.areaName(target.areaId)}` : r.scope === 'role' ? ctx.roleName(target.roleId) : `${target.team} – ${ctx.roleName(target.roleId)}`
      hit.reasons.push(`${n}× hintereinander ${what} (Regel „${r.name}“)`)
    }
  }
  return hit.block || hit.waitUntil || hit.noTakeover || hit.soft ? hit : null
}

/** Merkmale eines Slots der aktuellen Mission */
export function rotationSlotOf(groups: readonly GroupDef[], key: string, memberId: number, opts: { leadRoleIds: ReadonlySet<number>, zeusAssigned?: boolean }): RotationSlot | null {
  const p = parseSlotKey(key)
  const g = p ? groups.find(x => x.key === p.group) : null
  const s = g && p ? g.slots[p.index] : null
  if (!g || !s) return null
  return {
    team: groupShortName(g.name),
    roleId: s.roleId,
    areaId: s.areaId,
    groupKind: g.kind,
    leadSquad: s.squadKey === 'L',
    zeusGroup: isZeusGroup(g),
    leadRole: opts.leadRoleIds.has(s.roleId),
    fixed: s.fixedMemberId === memberId,
    zeusAssigned: !!opts.zeusAssigned,
  }
}

/** Satz für Hinweise und Fehlermeldungen */
export function rotationText(hit: RotationHit, fmt: (d: Date) => string): string {
  const why = hit.reasons.join('; ')
  if (hit.block) return `Rotation: ${why} – dieser Slot ist für dich in dieser Mission gesperrt.`
  if (hit.waitUntil) return `Rotation: ${why} – Slotten hier erst ab ${fmt(hit.waitUntil)}.`
  if (hit.noTakeover) return `Rotation: ${why} – hier kannst du niemanden übernehmen.`
  return `Rotation: ${why} – du sitzt hier nur vorläufig, andere mit Freigabe können dich übernehmen.`
}

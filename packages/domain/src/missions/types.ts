/*
 * Gemeinsames Modell einer Slotliste (Team-Vorlage, Preset, Entwurf, Mission): Gruppe → Trupp → Slot.
 * Slots werden innerhalb der Slotliste über „Gruppenkennung:Position“ angesprochen (wie in der Demo),
 * z. B. „alpha:3“. Bedingungen „Slots besetzt“ verweisen auf diese Schlüssel.
 */
import type { GroupRadio, RadioSetting } from './radio.ts'

/** Freigabestufe eines Mitglieds für eine Rolle: X frei · 1 fest ab 1st UP · 2 fest ab 2nd UP · - keine · N verboten */
export type UnlockCode = 'X' | '1' | '2' | '-' | 'N'

/** „ausbildung“: Ausbildungsgruppe, für die keine Begrenzungen gelten */
export type GroupKind = 'fuehrung' | 'gruppe' | 'unterstuetzung' | 'trupp' | 'ausbildung'
export type GroupMode = 'on' | 'on_demand' | 'off'
export type Side = '' | 'BLUFOR' | 'OPFOR' | 'INDFOR' | 'ZIVIL'

/**
 * Bedingung am Slot: bei Bedarf (Zeus gibt frei), Einsteigerslots belegt, Spielerzahl gesamt, Anzahl in Gruppe,
 * Team(s) voll, bestimmte Slots besetzt, kombiniert mit UND/ODER. Zahlen bedeuten „mehr als n“.
 */
export type SlotCondition
  = | { k: 'wb' }
    | { k: 'E' }
    | { k: 'total', n: number }
    | { k: 'count', group: string, n: number }
    | { k: 'full', teams: string[] }
    | { k: 'slots', slots: string[] }
    | { k: 'multi', op: 'and' | 'or', parts: SlotCondition[] }

export interface SlotDef {
  /** Datenbank-ID; fehlt bei neuen Slots im Editor */
  id?: number
  roleId: number
  /** Bereich, auf den der Slot bucht */
  areaId: number
  condition: SlotCondition | null
  /** '' ohne Trupp, 'L' Gruppenführung, sonst Trupp-Kennung */
  squadKey: string
  fixedMemberId: number | null
  /** Buddyteam 1–5 */
  buddyTeam: number | null
  note: string
  dlcIds: number[]
}

export interface SquadDef {
  key: string
  name: string
  note: string
  /** Shortrange-Netz des Trupps (Funkplan) */
  radio?: RadioSetting | null
}

export interface GroupDef {
  id?: number
  key: string
  name: string
  kind: GroupKind
  side: Side | string
  mode: GroupMode
  /** „Bei Bedarf“ vom Zeus freigegeben */
  isOpen: boolean
  note: string
  /** Funk des Teams (Funkplan) */
  radio?: GroupRadio | null
  squads: SquadDef[]
  slots: SlotDef[]
}

/** Belegung: Slot-Schlüssel („alpha:3“) → Mitglieds-ID */
export type Assignment = Record<string, number>

export function slotKey(groupKey: string, index: number): string {
  return `${groupKey}:${index}`
}

export function parseSlotKey(key: string): { group: string, index: number } | null {
  const i = key.lastIndexOf(':')
  if (i <= 0) return null
  const index = Number(key.slice(i + 1))
  return Number.isInteger(index) && index >= 0 ? { group: key.slice(0, i), index } : null
}

/** Kurzname einer Gruppe ohne Zusatz („Foxtrott · Zugführung“ → „Foxtrott“) */
export function groupShortName(name: string): string {
  return (name.split(' ·')[0] ?? name).trim() || 'Team'
}

/** Kategorie für die Anzeige: Führung & Leitung, Infanterie, Unterstützung & Fahrzeuge (bei Bedarf) */
export function groupCategory(g: Pick<GroupDef, 'kind' | 'mode' | 'slots'>): 'lead' | 'inf' | 'sup' {
  if (g.kind === 'fuehrung') return 'lead'
  const allWb = g.slots.length > 0 && g.slots.every(s => s.condition?.k === 'wb')
  if (g.kind === 'unterstuetzung' || g.mode === 'on_demand' || allWb) return 'sup'
  return 'inf'
}

/** Trupps einer Gruppe in Anzeige-Reihenfolge mit Nummer („Trupp 1 · Verteidigungstrupp“) */
export function squadLabel(g: Pick<GroupDef, 'squads'>, key: string): string {
  if (key === 'L') return 'Gruppenführung'
  if (!key) return ''
  const i = g.squads.findIndex(s => s.key === key)
  return i < 0 ? 'Trupp' : `Trupp ${i + 1} · ${g.squads[i]!.name}`
}

export const SIDES: readonly { value: Side, label: string, color: string }[] = [
  { value: '', label: '— keine Angabe', color: '' },
  { value: 'BLUFOR', label: 'BLUFOR', color: '#4A86C5' },
  { value: 'OPFOR', label: 'OPFOR', color: '#D9534F' },
  { value: 'INDFOR', label: 'INDFOR', color: '#3FA34D' },
  { value: 'ZIVIL', label: 'Zivil', color: '#9B6BC9' },
]

export const GROUP_KIND_LABELS: Record<GroupKind, string> = {
  fuehrung: 'Führung',
  gruppe: 'Gruppe',
  trupp: 'Trupp (<5)',
  unterstuetzung: 'Unterstützung',
  ausbildung: 'Ausbildung',
}

/** Buddyteams: 1 Weiß, 2 Grün (V), 3 Gelb (A), 4 Rot (A), 5 Blau (V) */
export const BUDDY_TEAMS = [
  { n: 1, name: 'Weiß', color: '#E8EAED', squad: '' },
  { n: 2, name: 'Grün', color: '#3FB950', squad: 'V' },
  { n: 3, name: 'Gelb', color: '#E3B341', squad: 'A' },
  { n: 4, name: 'Rot', color: '#F85149', squad: 'A' },
  { n: 5, name: 'Blau', color: '#58A6FF', squad: 'V' },
] as const

export function buddyTeam(n: number | null | undefined) {
  return BUDDY_TEAMS.find(b => b.n === n) ?? null
}

/** Tiefe Kopie einer Slotliste (für Editor-Arbeitskopien) */
export function cloneGroups(groups: readonly GroupDef[]): GroupDef[] {
  return groups.map(g => ({
    ...g,
    ...(g.radio ? { radio: { ...g.radio, sr: g.radio.sr ? { ...g.radio.sr } : null } } : {}),
    squads: g.squads.map(s => ({ ...s, ...(s.radio ? { radio: { ...s.radio } } : {}) })),
    slots: g.slots.map(s => ({ ...s, dlcIds: [...s.dlcIds], condition: s.condition ? structuredClone(s.condition) : null })),
  }))
}

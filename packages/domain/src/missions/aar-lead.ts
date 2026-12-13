/*
 * AAR Schritt 4: Führungsbewertung. Wer wessen Führer ist, ergibt sich aus der archivierten Slotliste (Gruppe, Trupp)
 * und der Führungsebene der Rolle (Zug, Gruppe, Trupp). Stv. Gruppenführer zählen wie Gruppenführer (Entscheidung
 * 08.12.2026), wer in keiner Gruppe ist (Zeus, Zivis), bekommt keinen Führungsblock.
 */

export const LEAD_LEVELS = ['team', 'group', 'platoon'] as const
export type LeadLevel = (typeof LEAD_LEVELS)[number]
export const LEAD_LEVEL_LABELS: Record<LeadLevel, string> = {
  team: 'Truppführung',
  group: 'Gruppenführung',
  platoon: 'Zugführung',
}

/** Ein besetzter Slot im AAR */
export interface LeadSlot {
  memberId: number
  name: string
  /** Gruppe (eindeutig je AAR) und ihr Anzeigename */
  group: string
  groupName: string
  /** Trupp-Kennung; '' ohne Trupp, 'L' Gruppenführung */
  squad: string
  roleName: string
  /** Rolle des Slots (null = gelöscht oder unbekannt) */
  roleId?: number | null
  leadLevel: LeadLevel | null
  /** Bereich des Slots */
  areaId?: number | null
  /** Fachführung für diesen Bereich (z. B. Leitender Arzt für den Sanitätsdienst) */
  leadAreaId?: number | null
}

export interface LeadPerson { id: number, name: string, sub: string }

export interface LeadRelations {
  /** Eigene Führungsebene (null = keine) */
  level: LeadLevel | null
  /** In einer Gruppe eingeteilt (nur dann gibt es den Führungsblock) */
  inGroup: boolean
  /** Wen man als seinen Führer bewertet */
  up: LeadPerson[]
  /** Welche Führer unter einem man bewertet */
  down: LeadPerson[]
  /** Alle anderen der eigenen Gruppe */
  group: LeadPerson[]
  /** Als Fachführung: alle Anwesenden im eigenen Fachbereich, gruppenübergreifend */
  area?: LeadPerson[]
}

export const NO_LEAD: LeadRelations = { level: null, inGroup: false, up: [], down: [], group: [], area: [] }

/**
 * Führungsbeziehungen einer Person. `slots` enthält nur Gruppen der Truppe (ohne Zeus-Gruppen), `zeus` die Zeus
 * des Events, der erste ist der Hauptzeus.
 * - Mitglied: Gruppenführer der eigenen Gruppe und Truppführer des eigenen Trupps
 * - Truppführer: Gruppenführer; Gruppenführer: Zugführer (und darunter die Truppführer der Gruppe)
 * - Zugführer: Hauptzeus (und darunter alle Gruppenführer); der Hauptzeus bewertet die Zugführer
 * - zusätzlich, gruppenübergreifend: die Fachführung des eigenen Bereichs (Rolle mit „Fachführung für Bereich“);
 *   die Fachführung bewertet umgekehrt alle Anwesenden ihres Bereichs (`area`)
 */
export function leadRelations(slots: readonly LeadSlot[], zeus: readonly { id: number, name: string }[], me: number): LeadRelations {
  const head = zeus[0]
  const platoon = slots.filter(x => x.leadLevel === 'platoon')
  const mine = slots.find(x => x.memberId === me)
  const uniq = (xs: LeadPerson[]) => xs.filter((x, i) => x.id !== me && xs.findIndex(o => o.id === x.id) === i)
  if (!mine) {
    if (head && head.id === me) return { ...NO_LEAD, down: uniq(platoon.map(x => ({ id: x.memberId, name: x.name, sub: x.roleName }))) }
    return NO_LEAD
  }
  const inMyGroup = slots.filter(x => x.group === mine.group)
  const groupLeads = inMyGroup.filter(x => x.leadLevel === 'group')
  const teamLeads = mine.squad && mine.squad !== 'L' ? inMyGroup.filter(x => x.leadLevel === 'team' && x.squad === mine.squad) : []
  const as = (x: LeadSlot, rel: string) => ({ id: x.memberId, name: x.name, sub: `${rel} · ${x.roleName}` })
  let up: LeadPerson[]
  let down: LeadPerson[] = []
  switch (mine.leadLevel) {
    case 'platoon':
      up = head ? [{ id: head.id, name: head.name, sub: 'Hauptzeus' }] : []
      down = slots.filter(x => x.leadLevel === 'group').map(x => ({ id: x.memberId, name: x.name, sub: `${x.roleName} · ${x.groupName}` }))
      break
    case 'group':
      up = platoon.map(x => as(x, 'Dein Zugführer'))
      down = inMyGroup.filter(x => x.leadLevel === 'team').map(x => ({ id: x.memberId, name: x.name, sub: x.roleName }))
      break
    case 'team':
      up = groupLeads.map(x => as(x, 'Dein Gruppenführer'))
      break
    default:
      up = [...groupLeads.map(x => as(x, 'Dein Gruppenführer')), ...teamLeads.map(x => as(x, 'Dein Truppführer'))]
  }
  /* Fachführung: wer im Bereich des eigenen Slots die Fachführung hat, egal in welcher Gruppe */
  if (mine.areaId != null) up.push(...slots.filter(x => x.leadAreaId != null && x.leadAreaId === mine.areaId).map(x => as(x, 'Deine Fachführung')))
  return {
    level: mine.leadLevel,
    inGroup: true,
    up: uniq(up),
    down: uniq(down),
    group: uniq(inMyGroup.map(x => ({ id: x.memberId, name: x.name, sub: x.roleName }))),
    area: mine.leadAreaId != null ? uniq(slots.filter(x => x.areaId === mine.leadAreaId).map(x => ({ id: x.memberId, name: x.name, sub: `${x.roleName} · ${x.groupName}` }))) : [],
  }
}

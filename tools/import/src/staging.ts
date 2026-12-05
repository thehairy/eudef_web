import type { Day, EventType, UnlockLevel } from './parse.ts'

/*
 * Zwischenform (Staging): Was die Leser aus den Quellen holen, noch mit Namen statt IDs.
 * Erst die Auflösung (resolve.ts) macht daraus Verweise auf Mitglieder; erst write.ts schreibt in die Datenbank.
 */

/** Herkunft eines Werts für den Bericht, z. B. „OPs 24!W12“ */
export type Origin = string

/* ---------- Stammdaten (Demo) ---------- */

export interface StagedArea { code: string, name: string, color: string, sort: number }
export interface StagedAreaTransfer { from: string, to: string, factor: number }
export interface StagedCareer { name: string, exemptFromDrills: boolean, sort: number }
export interface StagedRankGroup { key: string, name: string, color: string, sort: number }
export interface StagedRankTrack { code: string, name: string, career: string, sort: number }
export interface StagedRank {
  track: string
  group: string
  name: string
  abbr: string
  kiHours: number
  kiTotalHours: number
  leadHours: number
  platoonLeadHours: number
  missionSupportHours: number
  minTimeFactor: number | null
  fixedMinDays: number | null
  fixedRegularDays: number | null
  appointment: boolean
  func: string
  note: string
  extraRequirement: string
  sort: number
}
export interface StagedRole { name: string, slug: string, area: string, hint: string, sort: number }
export interface StagedOrgUnit { name: string, kind: 'oe' | 'reserve' | 'unassigned', color: string | null, sort: number, members: string[] }

export interface MasterData {
  areas: StagedArea[]
  areaTransfers: StagedAreaTransfer[]
  careers: StagedCareer[]
  rankGroups: StagedRankGroup[]
  rankTracks: StagedRankTrack[]
  ranks: StagedRank[]
  roles: StagedRole[]
  orgUnits: StagedOrgUnit[]
  /** „Zugehörigkeit“ der Mitgliederliste → Laufbahn (Demo `LB`) */
  careerByAffiliation: Record<string, string>
}

/* ---------- Mitgliederliste ---------- */

export interface StagedMember {
  name: string
  origin: Origin
  affiliation: string
  rank: string
  lastActiveOn: Day | null
  lastPromotionOn: Day | null
  /** Rohwert, wenn das Datum der letzten Beförderung ungenau war */
  lastPromotionRaw: string | null
  remark: string
  /** Prüfwerte aus „Liste 2.0“ (Formeln): Gesamtzeit und Ausbildungszeit je Bereichsname */
  checkHours: Record<string, { total: number | null, training: number | null }>
}

export interface StagedLegacyHours { name: string, area: string, hours: number, origin: Origin }

export interface StagedParticipation { name: string, role: string, origin: Origin, sheetArea: string | null }

export interface StagedOperation {
  /** Schlüssel für Dubletten: Datum + Titel */
  key: string
  title: string
  date: Day
  type: EventType
  mapName: string
  durationHours: number | null
  zeus: string[]
  origins: Origin[]
  participations: StagedParticipation[]
}

export interface StagedTraining {
  title: string
  area: string
  hours: number
  trainers: string[]
  participants: { name: string, origin: Origin }[]
  origin: Origin
}

/** `derived`: Formelzelle, deren Spaltenformel nicht ins Regelmuster passt; übernommen wird ihr Ergebnis als feste Freigabe */
export interface StagedUnlock { name: string, role: string, level: UnlockLevel, source: string, derived: boolean, origin: Origin }

/** Bedingte Freigabe aus einer Spaltenformel der Matrix: Hat `ifRole` eine der `ifLevels`, dann `thenRole` mindestens `thenLevel` */
export interface StagedUnlockRule { ifRole: string, ifLevels: UnlockLevel[], thenRole: string, thenLevel: UnlockLevel, origin: Origin }

/** Was eine Formelzelle der Matrix anzeigt (null = leer): Prüfwert für die Regeln */
export interface StagedUnlockCheck { name: string, role: string, expected: UnlockLevel | null, origin: Origin }

export interface StagedUnlockLog { name: string, how: string, what: string, area: string, role: string, discord: boolean | null, date: Day | null, origin: Origin }

export interface MemberListData {
  members: StagedMember[]
  legacyHours: StagedLegacyHours[]
  operations: StagedOperation[]
  trainings: StagedTraining[]
  unlocks: StagedUnlock[]
  unlockRules: StagedUnlockRule[]
  unlockChecks: StagedUnlockCheck[]
  unlockLog: StagedUnlockLog[]
  /** Nur die Namen aus „Ausg. Spieler“, um alte Teilnahmen als „Ehemaliges Mitglied“ zu erkennen */
  formerNames: string[]
  /** Hinweise der Leser für den Bericht */
  notes: string[]
}

/* ---------- Alias-Liste (von Hand gepflegt, import-data/aliases.json) ---------- */

export interface AliasFile {
  /** Schreibweise → Callsign eines aktiven Mitglieds */
  aliases?: Record<string, string>
  /** Namen, die zu einem ausgeschiedenen Mitglied gehören (zusätzlich zu „Ausg. Spieler“) */
  former?: string[]
  /** Testeinträge und Platzhalter, die verworfen werden (z. B. ein Testkonto oder „Präsentation“) */
  ignore?: string[]
  /** Rollennamen der Sheets → Rollenname der Demo, wenn die Schreibweise abweicht */
  roles?: Record<string, string>
}

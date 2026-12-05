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

export interface StagedParticipation {
  name: string
  role: string
  origin: Origin
  sheetArea: string | null
  /** Bereichszelle ohne Formel und ohne Wert: Die Sheets zählen die Teilnahme nicht (z. B. Abzug als Strafe) */
  uncredited?: { origin: Origin, comment: string }
}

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

/**
 * Die Mitgliederliste rechnet Weitergaben auf den Rohwert (OPs + Extra), nicht verkettet:
 * Fhr += ZgF × zgfToFhr, ZgF += Fhr × fhrToZgf, KI += jeder andere Bereich × 1, MSupp nur × msuppToKi.
 */
export interface SheetTransferFactors { zgfToFhr: number | null, fhrToZgf: number | null, msuppToKi: number | null }

export interface MemberListData {
  members: StagedMember[]
  legacyHours: StagedLegacyHours[]
  operations: StagedOperation[]
  trainings: StagedTraining[]
  unlocks: StagedUnlock[]
  unlockRules: StagedUnlockRule[]
  unlockChecks: StagedUnlockCheck[]
  unlockLog: StagedUnlockLog[]
  /** Weitergabe-Faktoren aus dem Kopf von „Liste 2.0“ (null = nicht gefunden) */
  transferFactors: SheetTransferFactors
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

/* ---------- Personalakten 2.0 ---------- */

/** Spalte „Aktion“ der Akte (leer = Eintritt in Zeile 2) */
export type RecordAction = 'Eintritt' | 'Beförderung' | 'Degradierung' | 'Laufbahn' | 'Dienstposten' | 'Sanktion' | 'Entlassung' | 'Sonst.' | ''

export interface StagedRecord {
  date: Day | null
  action: RecordAction | string
  /** Angezeigter Wert der Spalte „Text“ (Formel aus der Aktion, z. B. „zum“, „Bestellt zum“) oder Eingabe („Verlässt“) */
  text: string
  /** „Rang?“: Rang, Laufbahn oder Dienstposten */
  target: string
  by: string
  comment: string
  /** Spalte „Sanktion“: verhängte Maßnahme */
  penalty: string
  origin: Origin
}

export interface StagedPersonnelFile {
  /** Blattname „01“ … „66“ */
  sheet: string
  name: string
  createdOn: Day | null
  closedOn: Day | null
  entries: StagedRecord[]
  origin: Origin
}

export interface PersonnelFilesData { files: StagedPersonnelFile[], notes: string[] }

/* ---------- Operationen 24-26 (Wochenblätter) ---------- */

export interface StagedWeekSlot {
  group: string
  groupSort: number
  role: string
  buddyTeam: number | null
  /** Spieler-Zelle wie eingetragen (Name oder Platzhalter wie „>21 Spieler“, „Bravo voll“) */
  player: string
  /** Kennzeichen rechts neben „Kontrolle“/„Check“ (A, V, E, N, U, W, X, Ü …), groß geschrieben */
  mark: string
  origin: Origin
}

export interface StagedWeekResponse { name: string, status: string, comment: string, origin: Origin }

export interface StagedWeek {
  sheet: string
  title: string
  mapName: string
  date: Day | null
  /** Uhrzeit „HH:MM“ (Europe/Berlin) */
  start: string | null
  end: string | null
  contact: string
  builder: string
  /** Auswahl „Event Abgeschlossen“, „Event Ausgefallen - XB“ … (leer bei alten Blättern) */
  state: string
  /** Freitext oben rechts (Beförderungen, Hinweise zur Gutschrift) */
  remarks: string[]
  slots: StagedWeekSlot[]
  responses: StagedWeekResponse[]
  origin: Origin
}

export interface WeeklySheetsData { weeks: StagedWeek[], notes: string[] }

/* ---------- Missionsanmeldung (nur Abgleich) ---------- */

export interface StagedRosterUnit { name: string, lead: string, members: string[], origin: Origin }
export interface StagedSlotName { role: string, area: string, hint: string, origin: Origin }

/** Zeile aus „Missionsvorplanung“: KW | Missionstyp/Idee | Zeus/Missionsbauer | Wochentag | Datum | Kommentar | Ausrüstung | Karte */
export interface StagedPreplan {
  /** „KW 50FR“, „KW 47“, „KW 01 2026“ wie eingetragen */
  week: string
  title: string
  zeus: string
  /** „FR“, „SA“ … */
  weekday: string
  date: Day | null
  mapName: string
  origin: Origin
}

export interface SignupWorkbookData {
  units: StagedRosterUnit[]
  slotNames: StagedSlotName[]
  /** Namen aus „Daten Liste 2.0“ (liest die Live-Mitgliederliste) */
  liveMembers: string[]
  /** Slotblätter „KW…“ (Layout wie die Wochenblätter, ohne den Zusatzblock „Geslotted:“) */
  weeks: StagedWeek[]
  preplan: StagedPreplan[]
  notes: string[]
}

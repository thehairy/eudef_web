/*
 * Jahresrückblick „Dein Jahr bei EUDEF“ (Entscheidung thehairy 07.12.2026): Pop-up auf dem Dashboard in zwei Designs,
 * „Verschlusssache“ (Jahresakte zum Umblättern) und „Abspann“ (Story mit Filmplakat). Welche Designs es gibt, für
 * welches Jahr, ab wann und bis wann der Hinweis steht und welche Kapitel erscheinen, stellt die Leitung im
 * Adminpanel ein. Vergleiche mit der Einheit nur als Durchschnitt über aktive Mitglieder, nie mit Namen oder Plätzen.
 * Hier nur die Regeln ohne Datenbank.
 */
import type { IsoDate } from './time.ts'

export const YEAR_REVIEW_SETTING = 'yearReview'

export const YEAR_REVIEW_DESIGNS = ['akte', 'abspann'] as const
export type YearReviewDesign = (typeof YEAR_REVIEW_DESIGNS)[number]
export const YEAR_REVIEW_DESIGN_LABEL: Record<YearReviewDesign, string> = { akte: 'Verschlusssache', abspann: 'Abspann' }

/** Kapitel, die die Leitung einzeln abschalten kann */
export const YEAR_REVIEW_CHAPTERS = ['compare', 'praise', 'comrades', 'zeus', 'arma', 'unit'] as const
export type YearReviewChapter = (typeof YEAR_REVIEW_CHAPTERS)[number]
export const YEAR_REVIEW_CHAPTER_LABEL: Record<YearReviewChapter, { label: string, hint: string }> = {
  compare: { label: 'Vergleich mit der Einheit', hint: 'Durchschnitt aller aktiven Mitglieder neben den eigenen Zahlen. Nie Namen, keine Plätze.' },
  praise: { label: 'Lob-Zitate', hint: 'Bis zu vier Lob-Einträge des Jahres, ohne Absender. Kritik erscheint nie.' },
  comrades: { label: 'Kameraden', hint: 'Mit wem man am häufigsten im selben Trupp war und unter welchen Zeus.' },
  zeus: { label: 'Zeus-Kapitel', hint: 'Nur für Mitglieder, die im Jahr mindestens einmal Zeus waren.' },
  arma: { label: 'Arma-Kapitel', hint: 'Rufname, Seiten (BLUFOR/OPFOR …), DLCs, Modset-Versionen, spätester Feierabend.' },
  unit: { label: 'Die Einheit', hint: 'Summen der ganzen Einheit: Einsätze, Stunden, neue Mitglieder, Beförderungen.' },
}

export interface YearReviewSettings {
  enabled: boolean
  /** Ausgewertetes Kalenderjahr */
  year: number
  /** Der Hinweis steht von … bis … (einschließlich) auf dem Dashboard */
  showFrom: IsoDate
  showUntil: IsoDate
  /** Freigegebene Designs; bei zweien wählt das Mitglied im Pop-up */
  designs: YearReviewDesign[]
  /** Öffnet zuerst */
  defaultDesign: YearReviewDesign
  chapters: Record<YearReviewChapter, boolean>
  /** Darunter gibt es die Kurzfassung ohne Quoten und ohne Vergleich */
  minOperations: number
}

/** Standard: aus, Jahr = laufendes Jahr ab Dezember, sonst das Vorjahr; Hinweis 20.12. bis 10.01. */
export function defaultYearReviewSettings(today: IsoDate): YearReviewSettings {
  const [y, m] = today.split('-').map(Number) as [number, number]
  const year = m >= 12 ? y : y - 1
  return {
    enabled: false,
    year,
    showFrom: `${year}-12-20` as IsoDate,
    showUntil: `${year + 1}-01-10` as IsoDate,
    designs: ['akte', 'abspann'],
    defaultDesign: 'abspann',
    chapters: { compare: true, praise: true, comrades: true, zeus: true, arma: true, unit: true },
    minOperations: 3,
  }
}

const ISO = /^\d{4}-\d{2}-\d{2}$/

/** Gespeicherten Wert lesen; Fehlendes oder Ungültiges fällt auf den Standard zurück */
export function normalizeYearReviewSettings(raw: unknown, today: IsoDate): YearReviewSettings {
  const d = defaultYearReviewSettings(today)
  if (!raw || typeof raw !== 'object') return d
  const r = raw as Record<string, unknown>
  const year = typeof r.year === 'number' && Number.isInteger(r.year) && r.year >= 2000 && r.year <= 2100 ? r.year : d.year
  const designs = Array.isArray(r.designs) ? YEAR_REVIEW_DESIGNS.filter(x => (r.designs as unknown[]).includes(x)) : d.designs
  const list = designs.length ? designs : d.designs
  const def = YEAR_REVIEW_DESIGNS.includes(r.defaultDesign as YearReviewDesign) && list.includes(r.defaultDesign as YearReviewDesign) ? r.defaultDesign as YearReviewDesign : list[0]!
  const ch = (r.chapters && typeof r.chapters === 'object' ? r.chapters : {}) as Record<string, unknown>
  const chapters = Object.fromEntries(YEAR_REVIEW_CHAPTERS.map(k => [k, typeof ch[k] === 'boolean' ? ch[k] : d.chapters[k]])) as Record<YearReviewChapter, boolean>
  const from = typeof r.showFrom === 'string' && ISO.test(r.showFrom) ? r.showFrom as IsoDate : d.showFrom
  const until = typeof r.showUntil === 'string' && ISO.test(r.showUntil) ? r.showUntil as IsoDate : d.showUntil
  const min = typeof r.minOperations === 'number' && Number.isInteger(r.minOperations) && r.minOperations >= 0 && r.minOperations <= 50 ? r.minOperations : d.minOperations
  return { enabled: r.enabled === true, year, showFrom: from, showUntil: until < from ? from : until, designs: list, defaultDesign: def, chapters, minOperations: min }
}

/** Steht der Hinweis heute auf dem Dashboard? */
export function yearReviewVisible(st: YearReviewSettings, today: IsoDate): boolean {
  return st.enabled && today >= st.showFrom && today <= st.showUntil
}

export const yearBounds = (year: number) => ({ from: `${year}-01-01` as IsoDate, to: `${year}-12-31` as IsoDate })

/** Mittelwert, auf eine Nachkommastelle gerundet; leere Liste = 0 */
export function average(values: readonly number[]): number {
  if (!values.length) return 0
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length * 10) / 10
}

export interface Streak { length: number, from: IsoDate | null, to: IsoDate | null }

/**
 * Längste Serie: wie viele Hauptevents in Folge (nach Datum) die Person dabei war.
 * `events` sind alle Hauptevents des Jahres, `attended` die ids, bei denen sie teilgenommen hat.
 */
export function longestStreak(events: readonly { id: number, date: IsoDate }[], attended: ReadonlySet<number>): Streak {
  const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
  let best: Streak = { length: 0, from: null, to: null }
  let run = 0
  let start: IsoDate | null = null
  for (const e of sorted) {
    if (attended.has(e.id)) {
      if (run === 0) start = e.date
      run++
      if (run > best.length) best = { length: run, from: start, to: e.date }
    }
    else run = 0
  }
  return best
}

export const PLAYER_TYPES = {
  verlaesslich: { label: 'Der Verlässliche', text: 'Über 80 % der Hauptevents und eine Serie von mehr als 10. Wenn Einsatz ist, bist du da.' },
  allrounder: { label: 'Der Allrounder', text: 'Sieben oder mehr verschiedene Rollen. Egal welcher Slot frei ist, du kannst ihn.' },
  spezialist: { label: 'Der Spezialist', text: 'Mehr als die Hälfte deiner Einsätze in derselben Rolle. Du weißt, was du kannst.' },
  kartenkenner: { label: 'Der Kartenkenner', text: 'Auf sechs oder mehr Karten im Einsatz. Dich überrascht kein Gelände mehr.' },
  nachtschwaermer: { label: 'Der Nachtschwärmer', text: 'Mindestens dreimal erst nach Mitternacht Feierabend gemacht.' },
  neu: { label: 'Der Neue', text: 'Dein erstes Jahr bei EUDEF. Willkommen an Bord.' },
  stammspieler: { label: 'Der Stammspieler', text: 'Regelmäßig dabei und fester Teil der Einheit.' },
} as const
export type PlayerType = keyof typeof PLAYER_TYPES

export interface PlayerTypeInput {
  /** Anteil besuchter Hauptevents 0–1 */
  mainShare: number
  streak: number
  roles: number
  /** Anteil der häufigsten Rolle an den eigenen Einsätzen 0–1 */
  topRoleShare: number
  maps: number
  /** Einsätze mit Ende nach 0 Uhr */
  lateNights: number
  joinedThisYear: boolean
  operations: number
}

/** Spielertyp nach festen Regeln, in dieser Reihenfolge geprüft */
export function playerType(x: PlayerTypeInput): PlayerType {
  if (x.joinedThisYear) return 'neu'
  if (x.mainShare >= 0.8 && x.streak > 10) return 'verlaesslich'
  if (x.roles >= 7) return 'allrounder'
  if (x.operations >= 5 && x.topRoleShare > 0.5) return 'spezialist'
  if (x.maps >= 6) return 'kartenkenner'
  if (x.lateNights >= 3) return 'nachtschwaermer'
  return 'stammspieler'
}

/** Funk-Rufname aus dem archivierten Slot: Gruppe und Platz in der Gruppe, z. B. „Alpha 1-2“ */
export function callsignOf(groupName: string, positionInGroup: number): string {
  const g = groupName.trim()
  return g ? `${g}-${positionInGroup + 1}` : ''
}

/** Seite aus aar_slot.group_side in die üblichen Arma-Begriffe */
export function sideLabel(side: string): 'BLUFOR' | 'OPFOR' | 'INDFOR' | 'ZIVIL' | null {
  const v = side.trim().toLowerCase()
  if (!v) return null
  if (['blufor', 'blu', 'west', 'nato'].includes(v)) return 'BLUFOR'
  if (['opfor', 'red', 'east', 'csat'].includes(v)) return 'OPFOR'
  if (['indfor', 'ind', 'independent', 'guer', 'resistance', 'aaf'].includes(v)) return 'INDFOR'
  if (['civ', 'civilian', 'zivil', 'zivilist'].includes(v)) return 'ZIVIL'
  return null
}

/** Stunden in „5 Tage und 22 Stunden“, wenn es mindestens ein Tag ist */
export function hoursAsDays(hours: number): string | null {
  if (hours < 24) return null
  const d = Math.floor(hours / 24)
  const h = Math.round(hours - d * 24)
  return `${d} ${d === 1 ? 'Tag' : 'Tage'}${h ? ` und ${h} ${h === 1 ? 'Stunde' : 'Stunden'}` : ''}`
}

/** Ein Einsatz endet „spät“, wenn sein Ende in Berlin zwischen 0 und 6 Uhr liegt */
export function isLateNight(localHour: number): boolean {
  return localHour >= 0 && localHour < 6
}

export const pct = (part: number, total: number) => total ? Math.round(part / total * 100) : 0

export const fmtDec = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',')

export const dayMonth = (d: IsoDate | null) => d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.` : ''

/**
 * Mitglieder: Status, Rangfolge, Urlaub, Aufnahme (Funktionsdokumentation 03 Mitglieder).
 * Reine Regeln ohne Datenbank; Kalendertage als "YYYY-MM-DD".
 */

/** Laufbahn der Anwärter (feste Laufbahn, Aufnahme läuft) */
export const CANDIDATE_CAREER = 'Anwärter'
/** Laufbahn der Reservisten (feste Laufbahn ohne Manöver-Pflicht) */
export const RESERVE_CAREER = 'Reservist'
/** Rang, mit dem Anwärter angelegt werden */
export const ENTRY_RANK = 'Schütze'
/** Rang nach der Übernahme in die Mannschaft, solange in 06.6 Organisation kein anderer eingestellt ist */
export const TAKEOVER_RANK_DEFAULT = 'Jäger'
/** Ohne Einsatz in so vielen Tagen gilt ein Mitglied als inaktiv (MG-03) */
export const INACTIVE_AFTER_DAYS = 45

export type MemberStatus = 'Aktiv' | 'Inaktiv' | 'Ausgeklammert' | 'Urlaub' | 'Anwärter' | 'Entlassen'

/** Filter der Mitgliederliste (MG-02); „Alle“ zeigt alle außer Entlassenen */
export const MEMBER_FILTERS = [
  { key: 'all', label: 'Alle' },
  { key: 'Aktiv', label: 'Aktiv' },
  { key: 'Anwärter', label: 'Anwärter' },
  { key: 'Urlaub', label: 'Urlaub' },
  { key: 'Inaktiv', label: 'Inaktiv >45 T' },
  { key: 'Ausgeklammert', label: 'Ausgeklammert' },
  { key: 'Entlassen', label: 'Entlassen' },
] as const

export type MemberFilter = (typeof MEMBER_FILTERS)[number]['key']

export interface LeavePeriod {
  fromOn: string | null
  /** null = bis auf Weiteres */
  toOn: string | null
  status: 'pending' | 'approved' | 'rejected'
}

/** Läuft am Tag `today` ein bestätigter Urlaub? Ohne Beginn ab sofort, ohne Ende bis auf Weiteres. */
export function isOnLeave(leaves: readonly LeavePeriod[], today: string): boolean {
  return leaves.some(l => l.status === 'approved' && (!l.fromOn || l.fromOn <= today) && (!l.toOn || today <= l.toOn))
}

export interface StatusFacts {
  dischargedOn: string | null
  career: string | null
  /** Letzter Einsatz (YYYY-MM-DD) oder null */
  lastActiveOn: string | null
  onLeave: boolean
  /** Von der Aktivitätsprüfung ausgeklammert: statt „Inaktiv“ gilt „Ausgeklammert“ */
  activityExempt?: boolean
}

/** Tag minus n Tage, "YYYY-MM-DD" */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00.000Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/**
 * Status eines Mitglieds (MG-03), Reihenfolge wie in der Demo:
 * entlassen vor Urlaub vor Anwärter; sonst Aktiv bei einem Einsatz in den letzten 45 Tagen.
 */
export function memberStatus(facts: StatusFacts, today: string): MemberStatus {
  if (facts.dischargedOn) return 'Entlassen'
  if (facts.onLeave) return 'Urlaub'
  if (facts.career === CANDIDATE_CAREER) return 'Anwärter'
  if (facts.lastActiveOn && facts.lastActiveOn >= addDays(today, -INACTIVE_AFTER_DAYS)) return 'Aktiv'
  return facts.activityExempt ? 'Ausgeklammert' : 'Inaktiv'
}

/** Gehört ein Mitglied mit diesem Status in den Filter? (MG-02) */
export function matchesFilter(status: MemberStatus, filter: MemberFilter): boolean {
  return filter === 'all' ? status !== 'Entlassen' : status === filter
}

export function countByFilter(statuses: readonly MemberStatus[]): Record<MemberFilter, number> {
  const counts = { all: 0, Aktiv: 0, Anwärter: 0, Urlaub: 0, Inaktiv: 0, Ausgeklammert: 0, Entlassen: 0 } as Record<MemberFilter, number>
  for (const s of statuses) {
    counts[s]++
    if (s !== 'Entlassen') counts.all++
  }
  return counts
}

/* ------------------------------------------------------------------ Rangfolge */

export interface RankOrderInput {
  id: number
  /** Reihenfolge der Ranggruppe („steht über“), Mannschaften zuerst */
  groupSort: number
  /** Reihenfolge der Rangtabelle */
  trackSort: number
  /** Reihenfolge innerhalb der Rangtabelle */
  sort: number
}

/**
 * Rangfolge (ZR-05): zuerst die Ranggruppe, innerhalb der Gruppe die Position über alle Rangtabellen
 * (Tabellen in ihrer Reihenfolge hintereinander). Höherer Wert = höherer Rang.
 *
 * Innerhalb einer Rangtabelle gilt der Beförderungsweg: Ein Rang steht nie unter einem Rang, der in derselben
 * Tabelle vor ihm kommt. Trägt ein späterer Rang eine niedrigere Ranggruppe (z. B. ein Mannschaftsrang nach
 * den Truppführer-Rängen), zählt für die Rangfolge die höchste Gruppe davor; Farbe und Chip bleiben unverändert.
 * (Die Demo sortierte hier nur nach der eigenen Gruppe und stellte solche Ränge zu tief.)
 */
export function rankOrderKeys(ranks: readonly RankOrderInput[]): Map<number, number> {
  const sorted = [...ranks].sort((a, b) => a.trackSort - b.trackSort || a.sort - b.sort || a.id - b.id)
  const keys = new Map<number, number>()
  let track: number | null = null
  let group = 0
  sorted.forEach((r, position) => {
    group = r.trackSort === track ? Math.max(group, r.groupSort) : r.groupSort
    track = r.trackSort
    keys.set(r.id, group * 1000 + position)
  })
  return keys
}

export interface Sortable {
  callsign: string
  /** Rangfolge-Schlüssel, -1 ohne Rang */
  rankKey: number
}

/** Mitgliederliste und Organigramm: höchster Rang zuerst, bei Gleichstand nach Callsign */
export function compareByRank(a: Sortable, b: Sortable): number {
  return b.rankKey - a.rankKey || a.callsign.localeCompare(b.callsign, 'de')
}

/* ------------------------------------------------------------------ Spalten-Sortierung der Mitgliederliste (WUN-57) */

export type MemberSortKey = 'name' | 'rank' | 'career' | 'posts' | 'orgUnit' | 'status' | 'lastActive'
export interface MemberSort { key: MemberSortKey, dir: 'asc' | 'desc' }

/** Klick auf einen Spaltenkopf: aufsteigend → absteigend → Standardsortierung (null) */
export function nextMemberSort(current: MemberSort | null, key: MemberSortKey): MemberSort | null {
  if (current?.key !== key) return { key, dir: 'asc' }
  return current.dir === 'asc' ? { key, dir: 'desc' } : null
}

export interface MemberSortRow extends Sortable {
  /** Laufbahn-Reihenfolge (Laufbahnen in Rangfolge), null ohne Laufbahn */
  careerSort: number | null
  posts: readonly string[]
  /** Reihenfolge der OE im Organigramm, null = ohne Zuordnung */
  orgUnitSort: number | null
  status: MemberStatus
  lastActiveOn: string | null
}

/** Status in der Reihenfolge der Filter (Aktiv, Anwärter, Urlaub, Inaktiv, Ausgeklammert, Entlassen) */
const STATUS_ORDER = MEMBER_FILTERS.map(f => f.key as string)

const sortValue: Record<MemberSortKey, (r: MemberSortRow) => string | number | null> = {
  name: r => r.callsign,
  rank: r => (r.rankKey < 0 ? null : r.rankKey),
  career: r => r.careerSort,
  posts: r => r.posts.join(', ') || null,
  orgUnit: r => r.orgUnitSort,
  status: r => STATUS_ORDER.indexOf(r.status),
  lastActive: r => r.lastActiveOn,
}

/**
 * Mitgliederliste nach einer Spalte sortieren. Rang und Laufbahn nach Wichtigkeit (Rangfolge bzw. Reihenfolge der
 * Laufbahnen), Aufsteigend = niedrigster zuerst. Leere Werte (kein Rang, kein Posten …) stehen in beiden Richtungen
 * unten. Bei Gleichstand und ohne Sortierung gilt die Standardreihenfolge: höchster Rang zuerst, dann Callsign.
 */
export function sortMembers<T extends MemberSortRow>(rows: readonly T[], sort: MemberSort | null): T[] {
  if (!sort) return [...rows].sort(compareByRank)
  const get = sortValue[sort.key]
  const dir = sort.dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const va = get(a)
    const vb = get(b)
    if (va === null || vb === null) {
      if (va !== vb) return va === null ? 1 : -1
      return compareByRank(a, b)
    }
    const c = typeof va === 'string' ? va.localeCompare(vb as string, 'de') : va - (vb as number)
    return c * dir || compareByRank(a, b)
  })
}

/* ------------------------------------------------------------------ Dienstposten-Voraussetzungen */

export interface PostRequirement {
  /** Mindestrang als Rangfolge-Schlüssel und Name, oder null */
  minRank: { key: number, name: string } | null
  /** Erlaubte Laufbahnen; leer = alle */
  careers: readonly string[]
}

/**
 * Welche Voraussetzungen eines Dienstpostens fehlen der Person? (DO-23, AD-20)
 * Leere Liste = erfüllt. Texte wie in der Demo: „Mindestrang Leutnant“, „Laufbahn Zugführung“.
 */
export function postRequirementIssues(req: PostRequirement, person: { rankKey: number, career: string | null }): string[] {
  const out: string[] = []
  if (req.minRank && person.rankKey < req.minRank.key) out.push(`Mindestrang ${req.minRank.name}`)
  if (req.careers.length && !(person.career && req.careers.includes(person.career))) out.push(`Laufbahn ${req.careers.join(' / ')}`)
  return out
}

/* ------------------------------------------------------------------ Aufnahme */

export interface OnboardingProgress {
  done: number
  of: number
  /** Alle Punkte erledigt (eine leere Checkliste zählt als erledigt) */
  all: boolean
}

export function onboardingProgress(stepIds: readonly number[], doneIds: readonly number[]): OnboardingProgress {
  const doneSet = new Set(doneIds)
  const done = stepIds.filter(id => doneSet.has(id)).length
  return { done, of: stepIds.length, all: done === stepIds.length }
}

/**
 * „In die Mannschaft übernehmen“ (MG-09): nur Anwärter, nicht entlassen, alle Punkte erledigt.
 * Liefert den Grund, warum es nicht geht, oder null.
 */
export function takeOverBlocker(person: { career: string | null, dischargedOn: string | null }, progress: OnboardingProgress): string | null {
  if (person.dischargedOn) return 'Die Person ist entlassen.'
  if (person.career !== CANDIDATE_CAREER) return 'Nur Anwärter können übernommen werden.'
  if (!progress.all) return `Erst alle Punkte der Aufnahme-Checkliste erledigen (${progress.done} / ${progress.of}).`
  return null
}

/* ------------------------------------------------------------------ Urlaub */

/** „08.12.2026 – 21.12.2026“, „ab 08.12.2026“ (bis auf Weiteres) oder „laufend“ */
export function leaveRangeText(l: { fromOn: string | null, toOn: string | null }, fmt: (day: string) => string): string {
  if (l.fromOn && l.toOn) return `${fmt(l.fromOn)} – ${fmt(l.toOn)}`
  if (l.fromOn) return `ab ${fmt(l.fromOn)} (bis auf Weiteres)`
  if (l.toOn) return `bis ${fmt(l.toOn)}`
  return 'laufend'
}

/** Prüft einen Urlaubsantrag (MG-06): Beginn Pflicht, Ende optional, nicht vor dem Beginn */
export function leaveRequestError(input: { fromOn: string | null, toOn: string | null }): string | null {
  if (!input.fromOn) return 'Bitte den Beginn angeben.'
  if (input.toOn && input.toOn < input.fromOn) return 'Das Ende liegt vor dem Beginn.'
  return null
}

export type LeaveEndPlan
  = | { kind: 'cancel' }
    | { kind: 'shorten', toOn: string }
    | { kind: 'error', message: string }

/**
 * Bestätigten Urlaub zurücknehmen oder vorzeitig beenden: `returnOn` ist der erste Tag, an dem die Person wieder da ist.
 * Hat der Urlaub bis dahin nicht begonnen, entfällt er ganz (cancel); sonst endet er am Vortag (shorten).
 * Nicht rückwirkend, damit vergangene Einsätze ihre Entschuldigung (E statt U) behalten.
 */
export function leaveEndPlan(l: LeavePeriod, returnOn: string, today: string): LeaveEndPlan {
  if (l.status !== 'approved') return { kind: 'error', message: 'Nur bestätigter Urlaub lässt sich beenden; offene Anträge bitte zurückziehen.' }
  if (l.toOn && l.toOn < today) return { kind: 'error', message: 'Dieser Urlaub ist bereits vorbei.' }
  if (returnOn < today) return { kind: 'error', message: 'Die Rückkehr kann nicht in der Vergangenheit liegen.' }
  if (l.toOn && returnOn > l.toOn) return { kind: 'error', message: 'Die Rückkehr liegt nach dem geplanten Ende.' }
  return !l.fromOn || l.fromOn < returnOn ? { kind: 'shorten', toOn: addDays(returnOn, -1) } : { kind: 'cancel' }
}

/* ------------------------------------------------------------------ Aktivität */

/** Einsätze je Monat für die letzten 12 Monate bis einschließlich `today` (DO-04), älteste zuerst */
export function monthlyActivity(dates: readonly string[], today: string): { month: string, count: number }[] {
  const [y, m] = today.split('-').map(Number) as [number, number]
  const months: { month: string, count: number }[] = []
  for (let k = 11; k >= 0; k--) {
    const d = new Date(Date.UTC(y, m - 1 - k, 1))
    months.push({ month: d.toISOString().slice(0, 7), count: 0 })
  }
  const index = new Map(months.map((x, i) => [x.month, i]))
  for (const date of dates) {
    const i = index.get(date.slice(0, 7))
    if (i !== undefined) months[i]!.count++
  }
  return months
}

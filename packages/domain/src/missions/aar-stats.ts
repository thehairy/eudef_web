/*
 * AAR Schritt 6: Statistik und Tracking über mehrere Events. Grundlage sind die Fragen mit „in Statistik“.
 * - Kennzahl je Event und Frage: Skala und Prozent als Mittelwert, Ja/Nein als Ja-Anteil in %, Auswahl als Verteilung.
 * - Offduty-Antworten zählen in der Statistik nur bei Fragen je Zeus (Plan: „nur die Zeus-Note zählt“).
 * - Vergleich je Event mit dem vorausgegangenen Event derselben Art, das Antworten auf die Frage hat.
 * - Tracking einer Person: Bewertungen, die sie als Zeus, als Führung oder als Spieler bekommen hat. Mittelwerte sieht
 *   die Person selbst erst ab mindestens STATS_MIN_RATINGS Bewertungen, damit kleine Trupps anonym bleiben.
 */
import type { AarQuestion, AarQuestionType, AarSection, AarTarget } from './aar-questions.ts'
import type { EventType } from './event.ts'

/** Mindestanzahl Bewertungen, bevor eine Person ihre eigenen Mittelwerte sieht (Anonymität) */
export const STATS_MIN_RATINGS = 3

/** Ein Event mit veröffentlichtem AAR */
export interface StatEvent {
  aarId: number
  operationId: number
  title: string
  /** Einsatztag YYYY-MM-DD */
  date: string
  type: EventType
}

/** Eine gespeicherte Antwort mit Bezug zum AAR */
export interface StatAnswer {
  aarId: number
  questionId: number
  /** Wer den Bogen abgegeben hat */
  authorId: number | null
  targetId: number | null
  value: number | null
  text: string
  /** Gewählte Person (Typ „Person“) */
  memberId: number | null
}

export type StatUnit = '/5' | '%'

/** Fragen, die als Verlauf (Linie) taugen */
export const TREND_TYPES: readonly AarQuestionType[] = ['scale', 'percent', 'yesno']

const round1 = (n: number) => Math.round(n * 10) / 10
const mean = (xs: readonly number[]) => (xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : null)

export function statUnit(type: AarQuestionType): StatUnit {
  return type === 'scale' ? '/5' : '%'
}

/** Kennzahl einer Frage aus Antwortwerten: Mittelwert oder Ja-Anteil in % */
export function statValue(type: AarQuestionType, values: readonly (number | null)[]): number | null {
  const nums = values.filter((v): v is number => v != null)
  if (!nums.length) return null
  if (type === 'yesno') return round1(nums.filter(v => v === 1).length / nums.length * 100)
  return mean(nums)
}

/** Zählt eine Antwort dieses Events in der Statistik? Offduty nur bei Fragen je Zeus */
export function countsInStats(q: Pick<AarQuestion, 'target'>, type: EventType): boolean {
  return type !== 'off_duty' || q.target === 'each_zeus'
}

export interface TrendPoint {
  aarId: number
  operationId: number
  title: string
  date: string
  type: EventType
  value: number
  /** Anzahl Antworten */
  n: number
}

export interface QuestionTrend {
  questionId: number
  key: string | null
  section: AarSection
  label: string
  type: AarQuestionType
  target: AarTarget
  unit: StatUnit
  active: boolean
  /** Events in zeitlicher Reihenfolge (nur mit Antworten) */
  points: TrendPoint[]
  /** Mittelwert über alle Antworten im Zeitraum */
  overall: number | null
  n: number
}

export interface ChoiceSpread {
  questionId: number
  key: string | null
  section: AarSection
  label: string
  target: AarTarget
  active: boolean
  options: { label: string, n: number }[]
  n: number
  /** Anzahl Events mit Antworten */
  events: number
}

const byDate = (a: StatEvent, b: StatEvent) => a.date.localeCompare(b.date) || a.aarId - b.aarId

/** Verlauf je Frage mit „in Statistik“ (Skala, Prozent, Ja/Nein) über die gegebenen Events */
export function questionTrends(questions: readonly AarQuestion[], events: readonly StatEvent[], answers: readonly StatAnswer[]): QuestionTrend[] {
  const sorted = [...events].sort(byDate)
  const byAar = groupAnswers(answers)
  const out: QuestionTrend[] = []
  for (const q of questions) {
    if (!q.inStats || !TREND_TYPES.includes(q.type)) continue
    const points: TrendPoint[] = []
    const all: (number | null)[] = []
    for (const e of sorted) {
      if (!countsInStats(q, e.type)) continue
      const vals = (byAar.get(e.aarId)?.get(q.id) ?? []).map(a => a.value).filter((v): v is number => v != null)
      const value = statValue(q.type, vals)
      if (value == null) continue
      all.push(...vals)
      points.push({ aarId: e.aarId, operationId: e.operationId, title: e.title, date: e.date, type: e.type, value, n: vals.length })
    }
    if (!points.length) continue
    out.push({
      questionId: q.id,
      key: q.key,
      section: q.section,
      label: q.label,
      type: q.type,
      target: q.target,
      unit: statUnit(q.type),
      active: q.active,
      points,
      overall: statValue(q.type, all),
      n: all.length,
    })
  }
  return out
}

/** Verteilung der Auswahlfragen mit „in Statistik“ über die gegebenen Events */
export function choiceSpreads(questions: readonly AarQuestion[], events: readonly StatEvent[], answers: readonly StatAnswer[]): ChoiceSpread[] {
  const byAar = groupAnswers(answers)
  const out: ChoiceSpread[] = []
  for (const q of questions) {
    if (!q.inStats || q.type !== 'choice') continue
    const texts: string[] = []
    let used = 0
    for (const e of events) {
      if (!countsInStats(q, e.type)) continue
      const mine = (byAar.get(e.aarId)?.get(q.id) ?? []).map(a => a.text).filter(Boolean)
      if (mine.length) used++
      texts.push(...mine)
    }
    if (!texts.length) continue
    const labels = [...q.options, ...new Set(texts.filter(t => !q.options.includes(t)))]
    out.push({
      questionId: q.id,
      key: q.key,
      section: q.section,
      label: q.label,
      target: q.target,
      active: q.active,
      options: labels.map(label => ({ label, n: texts.filter(t => t === label).length })),
      n: texts.length,
      events: used,
    })
  }
  return out
}

/**
 * Vergleich mit dem vorausgegangenen Event derselben Art: je Frage (Verlauf-Typen) der Wert des letzten früheren
 * Events, das Antworten auf diese Frage hat. `history` enthält frühere Events derselben Art samt Antworten.
 */
export function previousValues(
  questions: readonly AarQuestion[],
  current: Pick<StatEvent, 'date' | 'aarId' | 'type'>,
  history: readonly StatEvent[],
  answers: readonly StatAnswer[],
): Map<number, { value: number, n: number, event: StatEvent }> {
  const before = history.filter(e => e.type === current.type && e.aarId !== current.aarId && byDate(e, current as StatEvent) < 0).sort(byDate).reverse()
  const byAar = groupAnswers(answers)
  const out = new Map<number, { value: number, n: number, event: StatEvent }>()
  for (const q of questions) {
    if (!q.inStats || !TREND_TYPES.includes(q.type) || !countsInStats(q, current.type)) continue
    for (const e of before) {
      const vals = (byAar.get(e.aarId)?.get(q.id) ?? []).map(a => a.value).filter((v): v is number => v != null)
      const value = statValue(q.type, vals)
      if (value == null) continue
      out.set(q.id, { value, n: vals.length, event: e })
      break
    }
  }
  return out
}

/* ------------------------------------------------------------------ Tracking einer Person */

/** Rolle, in der jemand bewertet wurde */
export type TrackRole = 'zeus' | 'lead' | 'player'
export const TRACK_ROLES: readonly { key: TrackRole, label: string, hint: string }[] = [
  { key: 'zeus', label: 'Als Zeus', hint: 'Bewertungen je Zeus und Ausbilder' },
  { key: 'lead', label: 'Als Führung', hint: 'Von deinen Leuten (nach oben) und von deiner Führung (nach unten)' },
  { key: 'player', label: 'Als Spieler', hint: 'Gruppen-Tabelle und Wahl zum besten Spieler' },
]

const ROLE_OF: Partial<Record<AarTarget, TrackRole>> = { each_zeus: 'zeus', lead_up: 'lead', lead_down: 'lead', group: 'player', area_down: 'player' }

export interface TrackRow {
  questionId: number
  key: string | null
  label: string
  /** Wer bewertet hat: von unten (eigene Leute), von oben (eigene Führung), Gruppe, alle Teilnehmer */
  from: AarTarget
  type: AarQuestionType
  unit: StatUnit | null
  /** null = unter der Mindestanzahl (anonym) oder ohne Zahl */
  avg: number | null
  /** Mittelwert der letzten 5 Events mit Bewertung */
  recent: number | null
  n: number
  events: number
  /** Auswahlfragen: Verteilung */
  counts: { label: string, n: number }[]
  /** Unter der Mindestanzahl, Werte zurückgehalten */
  hidden: boolean
}

export interface TrackRoleView {
  role: TrackRole
  rows: TrackRow[]
  /** Freitexte an die Person, ohne Namen; nur aus Events mit mindestens der Mindestanzahl Bewertungen */
  texts: { date: string, title: string, label: string, text: string }[]
  /** Wahl zum besten / schlechtesten Spieler */
  votes: { key: string, label: string, n: number }[]
  events: number
}

/**
 * Tracking einer Person über die Events. `answers` sind alle Antworten, deren Ziel oder gewählte Person sie ist.
 * `anonymous`: Ansicht ohne „Feedback mit Namen einsehen“ (die Person selbst), dann gilt die Mindestanzahl.
 * `seeRestricted`: vertrauliche Personenwahlen (schlechtester Spieler) mitzählen.
 */
export function personTracking(
  memberId: number,
  questions: readonly AarQuestion[],
  events: readonly StatEvent[],
  answers: readonly StatAnswer[],
  opts: { anonymous: boolean, seeRestricted: boolean, min?: number },
): TrackRoleView[] {
  const min = opts.min ?? STATS_MIN_RATINGS
  const ev = new Map(events.map(e => [e.aarId, e]))
  const qs = new Map(questions.map(q => [q.id, q]))
  const out: TrackRoleView[] = []
  for (const { key: role } of TRACK_ROLES) {
    const rows: TrackRow[] = []
    const texts: TrackRoleView['texts'] = []
    const votes: TrackRoleView['votes'] = []
    const seen = new Set<number>()
    for (const q of questions) {
      const r = ROLE_OF[q.target]
      if (r !== role) continue
      const mine = answers.filter(a => a.questionId === q.id && a.targetId === memberId && ev.has(a.aarId) && countsInStats(q, ev.get(a.aarId)!.type))
      if (!mine.length) continue
      if (q.type === 'text') {
        /* Freitexte nur aus Events, in denen genug Leute diese Person in dieser Rolle bewertet haben */
        for (const a of mine) {
          if (!a.text) continue
          const raters = new Set(answers.filter(x => x.aarId === a.aarId && x.targetId === memberId && ROLE_OF[qs.get(x.questionId)?.target ?? 'none'] === role).map(x => x.authorId))
          if (opts.anonymous && raters.size < min) continue
          const e = ev.get(a.aarId)!
          texts.push({ date: e.date, title: e.title, label: q.label, text: a.text })
        }
        continue
      }
      if (!q.inStats) continue
      for (const a of mine) seen.add(a.aarId)
      const evIds = [...new Set(mine.map(a => a.aarId))].sort((x, y) => byDate(ev.get(x)!, ev.get(y)!))
      const recentIds = new Set(evIds.slice(-5))
      const hidden = opts.anonymous && new Set(mine.map(a => a.authorId)).size < min
      const counts = q.type === 'choice'
        ? [...q.options, ...new Set(mine.map(a => a.text).filter(t => t && !q.options.includes(t)))].map(label => ({ label, n: mine.filter(a => a.text === label).length }))
        : []
      rows.push({
        questionId: q.id,
        key: q.key,
        label: q.label,
        from: q.target,
        type: q.type,
        unit: TREND_TYPES.includes(q.type) ? statUnit(q.type) : null,
        avg: hidden ? null : statValue(q.type, mine.map(a => a.value)),
        recent: hidden ? null : statValue(q.type, mine.filter(a => recentIds.has(a.aarId)).map(a => a.value)),
        n: mine.length,
        events: evIds.length,
        counts: hidden ? [] : counts,
        hidden,
      })
    }
    if (role === 'player') {
      for (const q of questions) {
        if (q.type !== 'person' || !q.inStats || (q.restricted && !opts.seeRestricted)) continue
        const picks = answers.filter(a => a.questionId === q.id && a.memberId === memberId && ev.has(a.aarId) && countsInStats(q, ev.get(a.aarId)!.type))
        if (!picks.length) continue
        for (const a of picks) seen.add(a.aarId)
        votes.push({ key: q.key ?? String(q.id), label: q.label, n: picks.length })
      }
    }
    texts.sort((a, b) => b.date.localeCompare(a.date))
    if (rows.length || texts.length || votes.length) out.push({ role, rows, texts, votes, events: seen.size })
  }
  return out
}

function groupAnswers(answers: readonly StatAnswer[]): Map<number, Map<number, StatAnswer[]>> {
  const m = new Map<number, Map<number, StatAnswer[]>>()
  for (const a of answers) {
    let inner = m.get(a.aarId)
    if (!inner) m.set(a.aarId, (inner = new Map()))
    const list = inner.get(a.questionId)
    if (list) list.push(a)
    else inner.set(a.questionId, [a])
  }
  return m
}

/* ------------------------------------------------------------------ Missionsdauer */

/** Ein Einsatz mit tatsächlicher Dauer (operation.duration_hours) */
export interface OperationDuration {
  operationId: number
  title: string
  /** Einsatztag YYYY-MM-DD */
  date: string
  hours: number
}

export interface DurationStats {
  /** Einsätze mit Dauer über 0 */
  n: number
  avg: number | null
  median: number | null
  shortest: OperationDuration | null
  longest: OperationDuration | null
  /** Ø je Kalendermonat (YYYY-MM), lückenlos vom ersten bis zum letzten Monat; Monate ohne Einsatz mit n = 0 */
  months: { month: string, avg: number | null, n: number }[]
  /** Verteilung in Stundenschritten; `to` = null für den letzten, offenen Schritt */
  buckets: { from: number, to: number | null, n: number }[]
}

/** Höchstens so viele Stundenschritte in der Verteilung, der Rest landet im letzten („ab … h“) */
const MAX_BUCKETS = 6

function nextMonth(m: string): string {
  const [y, mo] = m.split('-').map(Number) as [number, number]
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`
}

/**
 * Missionsdauer über Einsätze (Statistik-Seite): Mittelwert, Median, kürzester und längster Einsatz, Ø je Monat und
 * Verteilung in ganzen Stunden. Einsätze ohne Dauer (0 oder leer) zählen nicht, wie beim Ø für die Beförderungszeiten.
 */
export function durationStats(samples: readonly OperationDuration[]): DurationStats {
  const ops = samples.filter(o => o.hours > 0).sort((a, b) => a.date.localeCompare(b.date) || a.operationId - b.operationId)
  if (!ops.length) return { n: 0, avg: null, median: null, shortest: null, longest: null, months: [], buckets: [] }
  const hs = ops.map(o => o.hours).sort((a, b) => a - b)
  const mid = Math.floor(hs.length / 2)
  const median = hs.length % 2 ? hs[mid]! : (hs[mid - 1]! + hs[mid]!) / 2
  const byMonth = new Map<string, number[]>()
  for (const o of ops) {
    const m = o.date.slice(0, 7)
    byMonth.set(m, [...(byMonth.get(m) ?? []), o.hours])
  }
  const months: DurationStats['months'] = []
  const last = ops[ops.length - 1]!.date.slice(0, 7)
  for (let m = ops[0]!.date.slice(0, 7); m <= last; m = nextMonth(m)) {
    const xs = byMonth.get(m) ?? []
    months.push({ month: m, avg: mean(xs), n: xs.length })
  }
  const lo = Math.floor(hs[0]!)
  const hi = Math.floor(hs[hs.length - 1]!)
  const steps = Math.min(MAX_BUCKETS, hi - lo + 1)
  const buckets = Array.from({ length: steps }, (_, i) => ({ from: lo + i, to: i === steps - 1 && hi - lo + 1 > MAX_BUCKETS ? null : lo + i + 1, n: 0 }))
  for (const h of hs) buckets[Math.min(steps - 1, Math.floor(h) - lo)]!.n++
  const byHours = [...ops].sort((a, b) => a.hours - b.hours)
  return {
    n: ops.length,
    avg: mean(hs),
    median: round1(median),
    shortest: byHours[0]!,
    longest: byHours[byHours.length - 1]!,
    months,
    buckets,
  }
}

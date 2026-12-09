/*
 * 01 Dashboard als Zeitachse: Rückblick (seit dem letzten Besuch) · Jetzt (je nach Moment) · Kommt noch (7 Tage).
 * Hier nur die Regeln ohne Datenbank: wann ein neuer Besuch beginnt, welcher Moment gerade ist, welche Tage die
 * Woche zeigt.
 */
import { berlinDate, type IsoDate } from './time.ts'
import { addDays } from './members.ts'

/** Pause, nach der ein Dashboard-Aufruf als neuer Besuch zählt */
export const RECAP_VISIT_GAP_MS = 2 * 3_600_000
/** Ohne früheren Besuch reicht der Rückblick so weit zurück */
export const RECAP_DEFAULT_DAYS = 7
/** Der Rückblick zeigt höchstens so weit zurück, auch nach langer Pause */
export const RECAP_MAX_DAYS = 30

export interface RecapMarks {
  /** Letzter Dashboard-Aufruf */
  seenAt: Date | null
  /** Beginn des Rückblicks im laufenden Besuch */
  since: Date | null
}

/**
 * Rückblick „seit deinem letzten Besuch“. Ein Besuch beginnt, wenn das Dashboard länger als zwei Stunden nicht
 * aufgerufen wurde; dann gilt der letzte Aufruf als Grenze. Innerhalb eines Besuchs bleibt die Grenze stehen, damit
 * ein Neuladen die Neuigkeiten nicht verschluckt. `next` sind die Werte zum Speichern.
 */
export function recapWindow(marks: RecapMarks, now: Date = new Date()): { since: Date, firstVisit: boolean, next: { seenAt: Date, since: Date } } {
  const floor = new Date(now.getTime() - RECAP_MAX_DAYS * 864e5)
  const fallback = new Date(now.getTime() - RECAP_DEFAULT_DAYS * 864e5)
  let since: Date
  if (!marks.seenAt) since = fallback
  else if (now.getTime() - marks.seenAt.getTime() > RECAP_VISIT_GAP_MS) since = marks.seenAt
  else since = marks.since ?? marks.seenAt
  if (since < floor) since = floor
  return { since, firstVisit: !marks.seenAt, next: { seenAt: now, since } }
}

/** Ab so kurz vor Beginn zeigt „Jetzt“ die Bereitschaft für den Einsatz */
export const MOMENT_PRE_MS = 3 * 3_600_000
/** So lange nach dem Ende zeigt „Jetzt“ die Nachbereitung */
export const MOMENT_POST_MS = 12 * 3_600_000

export type MomentKind = 'day' | 'pre' | 'live' | 'post'

export interface MomentMission {
  id: number
  startsAt: Date | string
  endsAt: Date | string
  /** Abgeschlossen seit; null = läuft weiter, auch über das geplante Ende hinaus; fehlt = Ende ist `endsAt` */
  closedAt?: Date | string | null
}

/**
 * Welcher Moment ist gerade? Laufender Einsatz vor Bereitschaft vor Nachbereitung; sonst ein normaler Tag.
 * Bei mehreren Kandidaten zählt der zeitlich nächste (laufend: der zuerst begonnene).
 */
export function dashboardMoment(missions: readonly MomentMission[], now: Date = new Date()): { kind: MomentKind, missionId: number | null } {
  const t = now.getTime()
  const list = missions.map(m => ({ id: m.id, s: new Date(m.startsAt).getTime(), e: m.closedAt === undefined ? new Date(m.endsAt).getTime() : m.closedAt === null ? Number.POSITIVE_INFINITY : new Date(m.closedAt).getTime() }))
  const live = list.filter(m => m.s <= t && t < m.e).sort((a, b) => a.s - b.s)[0]
  if (live) return { kind: 'live', missionId: live.id }
  const pre = list.filter(m => m.s > t && m.s - t <= MOMENT_PRE_MS).sort((a, b) => a.s - b.s)[0]
  if (pre) return { kind: 'pre', missionId: pre.id }
  const post = list.filter(m => m.e <= t && t - m.e <= MOMENT_POST_MS).sort((a, b) => b.e - a.e)[0]
  if (post) return { kind: 'post', missionId: post.id }
  return { kind: 'day', missionId: null }
}

/** Die sieben Kalendertage (Berlin) ab heute für „Kommt noch“ */
export function weekAhead(now: Date = new Date()): IsoDate[] {
  const today = berlinDate(now)
  return Array.from({ length: 7 }, (_, i) => addDays(today, i) as IsoDate)
}

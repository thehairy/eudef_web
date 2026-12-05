/**
 * Gesprächstermine für Anwärter (Kennenlernen & Techcheck).
 * Wer Anwärter aufnehmen darf (`member.onboard`), trägt im Profil seine Anwesenheit als Wochenraster ein.
 * Daraus entstehen Termine fester Länge; nicht freigeschaltete Nutzer kreuzen davon Wunschtermine an,
 * ein Prüfer wählt einen davon aus und bestätigt ihn.
 * Zeiten im Raster sind Berliner Ortszeit (Minuten ab Mitternacht), Termine UTC-Zeitpunkte.
 */
import { berlinDate, fromBerlin, parseIsoDate, toBerlin } from './time.ts'

/** Länge eines Gesprächstermins */
export const INTERVIEW_SLOT_MINUTES = 30
/** So weit im Voraus lassen sich Termine wählen */
export const INTERVIEW_HORIZON_DAYS = 14
/** Mindestvorlauf: Termine, die früher beginnen, sind nicht mehr wählbar */
export const INTERVIEW_LEAD_HOURS = 12
/** Höchstzahl Wunschtermine je Anfrage */
export const INTERVIEW_MAX_OPTIONS = 8
/** Raster der Anwesenheit (Eingabe in Viertelstunden) */
export const INTERVIEW_STEP_MINUTES = 15
/** Höchstzahl Zeitfenster je Prüfer */
export const INTERVIEW_MAX_WINDOWS = 21

export const WEEKDAYS = [
  { day: 1, short: 'Mo', name: 'Montag' },
  { day: 2, short: 'Di', name: 'Dienstag' },
  { day: 3, short: 'Mi', name: 'Mittwoch' },
  { day: 4, short: 'Do', name: 'Donnerstag' },
  { day: 5, short: 'Fr', name: 'Freitag' },
  { day: 6, short: 'Sa', name: 'Samstag' },
  { day: 7, short: 'So', name: 'Sonntag' },
] as const

/** Ein Zeitfenster im Wochenraster: Wochentag (ISO, Mo = 1) und Minuten ab Mitternacht (Berlin) */
export interface AvailabilityWindow {
  weekday: number
  startMinute: number
  endMinute: number
}

export interface Interviewer {
  id: number
  windows: readonly AvailabilityWindow[]
  /** Gesperrte Tage (Urlaub), "YYYY-MM-DD" */
  blockedDays: readonly string[]
  /** Bereits bestätigte Termine dieses Prüfers */
  busy: readonly Date[]
}

/** "16:30" ↔ 990 */
export function minuteOfDay(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (min > 59) return null
  // 24:00 als Ende des Tages
  if (h === 24 && min === 0) return 1440
  if (h > 23) return null
  return h * 60 + min
}

export function formatMinute(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
}

/**
 * Prüft das Wochenraster eines Prüfers. Liefert die Fehler als Text (leer = in Ordnung).
 * Fenster müssen auf der Viertelstunde liegen, mindestens einen Termin fassen und dürfen sich am selben Tag nicht überschneiden.
 */
export function availabilityIssues(windows: readonly AvailabilityWindow[]): string[] {
  const issues: string[] = []
  if (windows.length > INTERVIEW_MAX_WINDOWS) issues.push(`Höchstens ${INTERVIEW_MAX_WINDOWS} Zeitfenster.`)
  for (const w of windows) {
    const label = `${WEEKDAYS[w.weekday - 1]?.short ?? '?'} ${formatMinute(w.startMinute)}–${formatMinute(w.endMinute)}`
    if (!Number.isInteger(w.weekday) || w.weekday < 1 || w.weekday > 7) issues.push(`Ungültiger Wochentag (${label}).`)
    else if (w.startMinute % INTERVIEW_STEP_MINUTES || w.endMinute % INTERVIEW_STEP_MINUTES) issues.push(`${label}: Zeiten bitte auf die Viertelstunde.`)
    else if (w.startMinute < 0 || w.endMinute > 1440 || w.endMinute - w.startMinute < INTERVIEW_SLOT_MINUTES) issues.push(`${label}: Ein Fenster muss mindestens ${INTERVIEW_SLOT_MINUTES} Minuten lang sein.`)
  }
  const sorted = [...windows].sort((a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute)
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1]!
    const b = sorted[i]!
    if (a.weekday === b.weekday && b.startMinute < a.endMinute) {
      issues.push(`${WEEKDAYS[a.weekday - 1]?.name ?? '?'}: Zeitfenster überschneiden sich.`)
    }
  }
  return [...new Set(issues)]
}

function addDays(iso: string, days: number): { year: number, month: number, day: number } {
  const d = parseIsoDate(iso)!
  const dt = new Date(Date.UTC(d.year, d.month - 1, d.day + days))
  return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1, day: dt.getUTCDate() }
}

/** ISO-Wochentag (Mo = 1) eines Kalendertags */
function isoWeekday(d: { year: number, month: number, day: number }): number {
  const wd = new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay()
  return wd === 0 ? 7 : wd
}

/**
 * Termine eines Prüfers zwischen Vorlauf und Horizont (ohne gesperrte Tage).
 * Ein Fenster 16:30–18:00 ergibt 16:30, 17:00 und 17:30.
 */
export function interviewerSlots(iv: Pick<Interviewer, 'windows' | 'blockedDays'>, now: Date): Date[] {
  const earliest = now.getTime() + INTERVIEW_LEAD_HOURS * 3_600_000
  const latest = now.getTime() + INTERVIEW_HORIZON_DAYS * 86_400_000
  const blocked = new Set(iv.blockedDays)
  const today = berlinDate(now)
  const out: Date[] = []
  for (let i = 0; i <= INTERVIEW_HORIZON_DAYS; i++) {
    const day = addDays(today, i)
    const iso = `${day.year}-${String(day.month).padStart(2, '0')}-${String(day.day).padStart(2, '0')}`
    if (blocked.has(iso)) continue
    const wd = isoWeekday(day)
    for (const w of iv.windows) {
      if (w.weekday !== wd) continue
      for (let m = w.startMinute; m + INTERVIEW_SLOT_MINUTES <= w.endMinute; m += INTERVIEW_SLOT_MINUTES) {
        const at = fromBerlin({ ...day, hour: Math.floor(m / 60), minute: m % 60 })
        // Zeitumstellung kann eine Ortszeit verschieben: nur Termine, die wirklich auf dem Raster liegen
        const local = toBerlin(at)
        if (local.hour * 60 + local.minute !== m) continue
        const t = at.getTime()
        if (t >= earliest && t <= latest) out.push(at)
      }
    }
  }
  return out.sort((a, b) => a.getTime() - b.getTime())
}

function overlaps(a: Date, b: Date): boolean {
  return Math.abs(a.getTime() - b.getTime()) < INTERVIEW_SLOT_MINUTES * 60_000
}

/** Hat der Prüfer zu diesem Zeitpunkt schon einen bestätigten Termin? */
export function isBusy(iv: Pick<Interviewer, 'busy'>, at: Date): boolean {
  return iv.busy.some(b => overlaps(b, at))
}

/** Ist der Prüfer zu diesem Zeitpunkt laut Anwesenheit da und frei? */
export function isAvailable(iv: Interviewer, at: Date, now: Date): boolean {
  return !isBusy(iv, at) && interviewerSlots(iv, now).some(s => s.getTime() === at.getTime())
}

/**
 * Freie Termine aller Prüfer zusammengefasst: Zeitpunkt und wie viele Prüfer da sind.
 * Wer den Termin anbietet, erfährt der Anwärter nicht.
 */
export function openInterviewSlots(interviewers: readonly Interviewer[], now: Date): { at: Date, free: number }[] {
  const free = new Map<number, number>()
  for (const iv of interviewers) {
    for (const at of interviewerSlots(iv, now)) {
      if (isBusy(iv, at)) continue
      free.set(at.getTime(), (free.get(at.getTime()) ?? 0) + 1)
    }
  }
  return [...free.entries()].sort((a, b) => a[0] - b[0]).map(([t, n]) => ({ at: new Date(t), free: n }))
}

/** Prüft die Wunschtermine einer Anfrage gegen die freien Termine. Liefert die Fehlermeldung oder null. */
export function interviewOptionsIssue(options: readonly Date[], open: readonly { at: Date }[]): string | null {
  if (options.length === 0) return 'Bitte wähle mindestens einen Termin.'
  if (options.length > INTERVIEW_MAX_OPTIONS) return `Bitte wähle höchstens ${INTERVIEW_MAX_OPTIONS} Termine.`
  const ok = new Set(open.map(o => o.at.getTime()))
  if (options.some(o => !ok.has(o.getTime()))) return 'Mindestens ein gewählter Termin ist nicht mehr frei. Bitte wähle neu.'
  return null
}

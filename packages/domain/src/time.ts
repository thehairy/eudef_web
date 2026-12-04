/**
 * Zeit-Hilfen. Regel: Die Datenbank speichert Zeitpunkte in UTC (DATETIME(3)),
 * Anzeige und Eingabe laufen in Europe/Berlin. Kalendertage (Eintritt, Urlaub)
 * sind reine Daten im Format YYYY-MM-DD ohne Zeitzone.
 */
export const APP_TIME_ZONE = 'Europe/Berlin'

/** Kalendertag im ISO-Format, z. B. "2026-12-04". */
export type IsoDate = `${number}-${number}-${number}`

export interface LocalDateTime {
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

const partsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

/** Zerlegt einen Zeitpunkt in die Ortszeit von Berlin. */
export function toBerlin(instant: Date): LocalDateTime & { second: number } {
  const parts: Record<string, number> = {}
  for (const p of partsFormatter.formatToParts(instant)) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value)
  }
  return {
    year: parts.year!,
    month: parts.month!,
    day: parts.day!,
    hour: parts.hour!,
    minute: parts.minute!,
    second: parts.second!,
  }
}

/** Abstand Berlin minus UTC in Minuten zu einem Zeitpunkt (60 im Winter, 120 im Sommer). */
export function berlinOffsetMinutes(instant: Date): number {
  const b = toBerlin(instant)
  const asUtc = Date.UTC(b.year, b.month - 1, b.day, b.hour, b.minute, b.second)
  const truncated = Math.floor(instant.getTime() / 1000) * 1000
  return Math.round((asUtc - truncated) / 60_000)
}

/**
 * Wandelt eine Berliner Ortszeit in einen UTC-Zeitpunkt.
 * Bei der Zeitumstellung gilt: Eine nicht existierende Zeit (02:30 am Umstellungstag im März)
 * wird nach vorn geschoben, eine doppelte Zeit (02:30 im Oktober) nimmt die erste (Sommerzeit).
 */
export function fromBerlin(local: LocalDateTime): Date {
  const naive = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute)
  // Zwei Kandidaten: mit dem Offset vor und nach der möglichen Umstellung.
  const offsetA = berlinOffsetMinutes(new Date(naive - 3 * 3600_000))
  const offsetB = berlinOffsetMinutes(new Date(naive + 3 * 3600_000))
  const candidates = [naive - offsetA * 60_000, naive - offsetB * 60_000]
    .filter(t => sameLocal(toBerlin(new Date(t)), local))
    .sort((x, y) => x - y)
  if (candidates.length > 0) return new Date(candidates[0]!)
  // Lücke (Frühjahr): Ortszeit existiert nicht, mit dem Winter-Offset rechnen → landet eine Stunde später.
  return new Date(naive - Math.min(offsetA, offsetB) * 60_000)
}

function sameLocal(a: LocalDateTime, b: LocalDateTime): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day && a.hour === b.hour && a.minute === b.minute
}

/** "2026-12-04" + "19:00" (Berlin) → UTC-Zeitpunkt. */
export function berlinDateTimeToUtc(date: IsoDate | string, time: string): Date {
  const d = parseIsoDate(date)
  const t = parseTime(time)
  if (!d || !t) throw new RangeError(`Ungültiges Datum/Uhrzeit: ${date} ${time}`)
  return fromBerlin({ ...d, ...t })
}

/**
 * Ende einer Mission: Liegt die Endzeit (Berlin) vor oder gleich der Startzeit,
 * endet die Mission am nächsten Tag (z. B. 21:00–00:30).
 */
export function missionEnd(start: Date, endTime: string): Date {
  const t = parseTime(endTime)
  if (!t) throw new RangeError(`Ungültige Uhrzeit: ${endTime}`)
  const s = toBerlin(start)
  const sameDay = fromBerlin({ year: s.year, month: s.month, day: s.day, ...t })
  if (sameDay.getTime() > start.getTime()) return sameDay
  const next = new Date(Date.UTC(s.year, s.month - 1, s.day + 1))
  return fromBerlin({ year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate(), ...t })
}

/** Dauer in Stunden zwischen zwei Zeitpunkten (echte Zeit, auch über die Zeitumstellung). */
export function hoursBetween(start: Date, end: Date): number {
  return (end.getTime() - start.getTime()) / 3_600_000
}

export function parseTime(value: string): { hour: number, minute: number } | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!m) return null
  const hour = Number(m[1])
  const minute = Number(m[2])
  if (hour > 23 || minute > 59) return null
  return { hour, minute }
}

export function parseIsoDate(value: string): { year: number, month: number, day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!m) return null
  return validDate(Number(m[1]), Number(m[2]), Number(m[3]))
}

/**
 * Deutsches Datum "TT.MM.JJJJ" (wie in Demo und Sheets) → "YYYY-MM-DD".
 * Platzhalter ("dd.mm.yyyy", leere Excel-Zelle 30.12.1899) und ungültige Werte ergeben null.
 */
export function parseGermanDate(value: string | null | undefined): IsoDate | null {
  if (!value) return null
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(value.trim())
  if (!m) return null
  const year = Number(m[3])
  if (year < 1900) return null
  const d = validDate(year, Number(m[2]), Number(m[1]))
  return d ? formatIsoDate(d) : null
}

export function formatIsoDate(d: { year: number, month: number, day: number }): IsoDate {
  return `${d.year}-${pad(d.month)}-${pad(d.day)}` as IsoDate
}

/** "2026-12-04" → "04.12.2026" */
export function formatGermanDate(date: IsoDate | string): string {
  const d = parseIsoDate(date)
  if (!d) throw new RangeError(`Ungültiges Datum: ${date}`)
  return `${pad(d.day)}.${pad(d.month)}.${d.year}`
}

/** Kalendertag in Berlin zu einem Zeitpunkt. */
export function berlinDate(instant: Date): IsoDate {
  return formatIsoDate(toBerlin(instant))
}

function validDate(year: number, month: number, day: number) {
  const dt = new Date(Date.UTC(year, month - 1, day))
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null
  return { year, month, day }
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

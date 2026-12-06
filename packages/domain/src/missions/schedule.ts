import { parseLandingOffset } from '../landing.ts'

/*
 * „Ablauf des Abends“ einer Mission (Gastansicht, Missionsseite): Schritte mit Zeitpunkt relativ zum Beginn
 * („-30“, „0“, „+15“) oder zum Ende („Ende“, „Ende+10“). Global voreingestellt im Baustein „Nächste Einsätze“
 * der Landingpage (06.10); je Mission in den Eckdaten überschreibbar. `null` an der Mission = globaler Ablauf.
 */

export interface ScheduleStep { at: string, title: string, text: string }

export const SCHEDULE_MAX = 8
const TITLE_MAX = 30
const TEXT_MAX = 90

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** Eingabe bereinigen: nur Schritte mit gültigem Zeitpunkt und Titel; kein Array = `null` (globaler Ablauf) */
export function normalizeSchedule(v: unknown): ScheduleStep[] | null {
  if (!Array.isArray(v)) return null
  return v.slice(0, SCHEDULE_MAX).map((x) => {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
    return { at: clean(o.at, 12).replace(/\s+/g, ''), title: clean(o.title, TITLE_MAX), text: clean(o.text, TEXT_MAX) }
  }).filter(x => x.title && parseLandingOffset(x.at))
}

/** Fehler im eigenen Ablauf (für die Eckdaten) */
export function scheduleErrors(v: readonly ScheduleStep[]): string[] {
  const out: string[] = []
  v.forEach((x, i) => {
    if (!parseLandingOffset(x.at)) out.push(`Ablauf, Schritt ${i + 1}: Zeitpunkt „${x.at}“ verstehe ich nicht (z. B. -30, 0, +15, Ende).`)
    if (!x.title.trim()) out.push(`Ablauf, Schritt ${i + 1}: Titel fehlt.`)
  })
  return out
}

/** Schritte mit Uhrzeit, nach Zeit sortiert */
export function scheduleTimes(steps: readonly ScheduleStep[], startsAt: Date, endsAt: Date): { at: Date, title: string, text: string }[] {
  return steps.flatMap((x) => {
    const o = parseLandingOffset(x.at)
    if (!o) return []
    const base = o.anchor === 'end' ? endsAt : startsAt
    return [{ at: new Date(base.getTime() + o.minutes * 60_000), title: x.title, text: x.text }]
  }).sort((a, z) => a.at.getTime() - z.at.getTime())
}

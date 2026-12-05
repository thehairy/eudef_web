import { berlinDateTimeToUtc } from '../time.ts'

/* Arten, Termine und Pflichten von Events (MI-02, MI-03, ME-01, ME-02, SR-27). */

export type EventType = 'main_event' | 'off_duty' | 'drill' | 'training'

export const EVENT_TYPES: readonly { key: EventType, label: string, color: string }[] = [
  { key: 'main_event', label: 'Hauptevent', color: '#8DB8E8' },
  { key: 'off_duty', label: 'Offduty', color: '#3FB8A6' },
  { key: 'drill', label: 'Manöver', color: '#E0A43A' },
  { key: 'training', label: 'Ausbildung', color: '#B4A5F8' },
]

export function eventTypeLabel(t: EventType): string {
  return EVENT_TYPES.find(x => x.key === t)?.label ?? t
}

/** Nächste durchgehende Event-Nummer über alle Arten und über Einsätze und Missionen */
export function nextEventNo(used: readonly (number | null)[]): number {
  return used.reduce<number>((m, n) => Math.max(m, n ?? 0), 0) + 1
}

export interface MissionDates {
  startsAt: Date
  endsAt: Date
  up1: Date
  up2: Date
}

/**
 * Termine aus Datum und Uhrzeiten (Europe/Berlin). Ende vor Beginn = am Folgetag.
 * UPs: Standard 3 bzw. 1 Tag vorher um 19:00, wenn nicht angegeben.
 */
export function missionDates(input: { date: string, start: string, end: string, up1?: string | null, up2?: string | null }): MissionDates | null {
  const startsAt = safe(() => berlinDateTimeToUtc(input.date, input.start))
  const endSame = safe(() => berlinDateTimeToUtc(input.date, input.end))
  if (!startsAt || !endSame) return null
  const endsAt = endSame <= startsAt ? new Date(endSame.getTime() + 864e5) : endSame
  const day = (n: number) => {
    const d = new Date(`${input.date}T12:00:00Z`)
    d.setUTCDate(d.getUTCDate() - n)
    return d.toISOString().slice(0, 10)
  }
  const up1 = input.up1 ? safe(() => new Date(input.up1!)) : safe(() => berlinDateTimeToUtc(day(3), '19:00'))
  const up2 = input.up2 ? safe(() => new Date(input.up2!)) : safe(() => berlinDateTimeToUtc(day(1), '19:00'))
  if (!up1 || !up2) return null
  return { startsAt, endsAt, up1, up2 }
}

function safe(fn: () => Date): Date | null {
  try {
    const d = fn()
    return Number.isNaN(d.getTime()) ? null : d
  }
  catch {
    return null
  }
}

/** Pflichtfelder (ME-02): Titel, Karte, Datum, Ende */
export function missionRequiredErrors(d: { title: string, map: string, date: string, end: string }): string[] {
  const out: string[] = []
  if (!d.title.trim()) out.push('Titel fehlt.')
  if (!d.map.trim()) out.push('Karte fehlt.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) out.push('Datum fehlt.')
  if (!/^\d{1,2}:\d{2}$/.test(d.end)) out.push('Ende fehlt.')
  return out
}

/** Erreichte UPs (0, 1, 2) */
export function upsPassed(ups: readonly Date[], now: Date): number {
  return ups.filter(u => now >= u).length
}

/** Manöver-Pflicht (SR-27): alle außer Anwärtern und Reservisten (Laufbahnen mit `exemptFromDrills`) */
export function drillLiable(type: EventType, exemptCareer: boolean): boolean {
  return type === 'drill' && !exemptCareer
}

/** Hinweis bei Hauptevent mit Pflicht-DLC (ME-07): die Startseite verspricht „Keine DLCs nötig“ */
export function dlcWarning(type: EventType, dlcCount: number): string | null {
  return type === 'main_event' && dlcCount > 0
    ? 'Hauptevents sollen ohne DLC spielbar sein – auf der Startseite steht „Keine DLCs nötig“. Pflicht-DLCs schließen Mitglieder aus.'
    : null
}

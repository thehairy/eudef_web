/*
 * Allgemeine Einstellungen zu Missionen (Adminpanel › Missionen › Einstellungen, Wunsch thehairy 08.12.2026):
 * - Standardzeiten der UPs relativ zum Missionsbeginn (vorher fest „3 bzw. 1 Tag vorher um 19:00“).
 * - Slots sperren, sobald die Mission läuft: kein Slotten, Übernehmen oder Austragen mehr; Ja/Später/Nein geht
 *   weiter, ein Nein nimmt den Slot dann aber nicht mehr weg.
 */

export const MISSION_SETTING = 'missions'

/** Längster Vorlauf eines UPs: 30 Tage */
export const UP_OFFSET_MAX_MINUTES = 30 * 24 * 60

export interface MissionSettings {
  /** 1st UP: so viele Minuten vor Missionsbeginn */
  up1Before: number
  /** 2nd UP: so viele Minuten vor Missionsbeginn */
  up2Before: number
  /** Ab Missionsbeginn kein Slotten, Übernehmen oder Austragen mehr (Leitung im Zeus-Modus weiter) */
  lockSlotsWhenRunning: boolean
}

export const DEFAULT_MISSION_SETTINGS: MissionSettings = {
  up1Before: 3 * 24 * 60,
  up2Before: 24 * 60,
  lockSlotsWhenRunning: true,
}

const minutes = (v: unknown, fallback: number) => {
  const n = typeof v === 'number' ? Math.round(v) : Number.NaN
  return Number.isFinite(n) && n >= 0 && n <= UP_OFFSET_MAX_MINUTES ? n : fallback
}

/** Gespeicherten Wert lesen; Unbekanntes oder Kaputtes fällt auf den Standard zurück */
export function normalizeMissionSettings(raw: unknown): MissionSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const d = DEFAULT_MISSION_SETTINGS
  const up1Before = minutes(r.up1Before, d.up1Before)
  const up2Before = minutes(r.up2Before, d.up2Before)
  return {
    // Der 2nd UP liegt nie vor dem 1st UP
    ...(up2Before > up1Before ? { up1Before: d.up1Before, up2Before: d.up2Before } : { up1Before, up2Before }),
    lockSlotsWhenRunning: typeof r.lockSlotsWhenRunning === 'boolean' ? r.lockSlotsWhenRunning : d.lockSlotsWhenRunning,
  }
}

/** Fehler beim Speichern (leer = gültig) */
export function missionSettingsErrors(s: MissionSettings): string[] {
  const out: string[] = []
  for (const [k, label] of [['up1Before', '1st UP'], ['up2Before', '2nd UP']] as const) {
    const v = s[k]
    if (!Number.isInteger(v) || v < 0 || v > UP_OFFSET_MAX_MINUTES) out.push(`${label}: 0 Minuten bis 30 Tage vor Beginn.`)
  }
  if (s.up2Before > s.up1Before) out.push('Der 2nd UP muss nach dem 1st UP liegen (also kürzer vor Beginn).')
  return out
}

/** Standardzeitpunkte der UPs zu einem Missionsbeginn */
export function defaultUps(startsAt: Date, s: Pick<MissionSettings, 'up1Before' | 'up2Before'> = DEFAULT_MISSION_SETTINGS): { up1: Date, up2: Date } {
  return { up1: new Date(startsAt.getTime() - s.up1Before * 60_000), up2: new Date(startsAt.getTime() - s.up2Before * 60_000) }
}

/** Minuten als Tage/Stunden/Minuten, z. B. 4320 → { days: 3, hours: 0, minutes: 0 } */
export function splitMinutes(total: number): { days: number, hours: number, minutes: number } {
  return { days: Math.floor(total / 1440), hours: Math.floor((total % 1440) / 60), minutes: total % 60 }
}

/** Lesbarer Vorlauf, z. B. „3 Tage“, „1 Tag 2 Std.“, „30 Min.“, „zum Beginn“ */
export function offsetText(total: number): string {
  if (!total) return 'zum Beginn'
  const { days, hours, minutes } = splitMinutes(total)
  return [days ? `${days} ${days === 1 ? 'Tag' : 'Tage'}` : '', hours ? `${hours} Std.` : '', minutes ? `${minutes} Min.` : ''].filter(Boolean).join(' ')
}

/** Mission läuft (oder ist vorbei): ab Beginn sind die Slots gesperrt, wenn eingeschaltet */
export function slotsLocked(m: { startsAt: Date }, now: Date, s: Pick<MissionSettings, 'lockSlotsWhenRunning'> = DEFAULT_MISSION_SETTINGS): boolean {
  return s.lockSlotsWhenRunning && now >= m.startsAt
}

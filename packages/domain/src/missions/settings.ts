/*
 * Allgemeine Einstellungen zu Missionen (Adminpanel › Missionen › Einstellungen, Wunsch thehairy 08.12.2026):
 * - Standardzeiten der UPs relativ zum Missionsbeginn (vorher fest „3 bzw. 1 Tag vorher um 19:00“).
 * - Slots sperren, sobald die Mission läuft: kein Slotten, Übernehmen oder Austragen mehr; Ja/Später/Nein geht
 *   weiter, ein Nein nimmt den Slot dann aber nicht mehr weg.
 * - Missionsende (Wunsch thehairy 09.12.2026): Die Leitung beendet die Mission („Mission beenden“). Wahlweise schließt
 *   das Portal sie automatisch ab, so viele Minuten nach dem geplanten Ende. Bis dahin läuft sie weiter (Überziehung).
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
  /** Mission automatisch abschließen (sonst nur über „Mission beenden“ der Leitung) */
  autoClose: boolean
  /** Automatisch abschließen: so viele Minuten nach dem geplanten Ende */
  autoCloseAfter: number
}

/** Längste Wartezeit bis zum automatischen Abschluss: 24 Stunden */
export const AUTO_CLOSE_MAX_MINUTES = 24 * 60

export const DEFAULT_MISSION_SETTINGS: MissionSettings = {
  up1Before: 3 * 24 * 60,
  up2Before: 24 * 60,
  lockSlotsWhenRunning: true,
  autoClose: false,
  autoCloseAfter: 60,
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
    autoClose: typeof r.autoClose === 'boolean' ? r.autoClose : d.autoClose,
    autoCloseAfter: typeof r.autoCloseAfter === 'number' && Number.isInteger(r.autoCloseAfter) && r.autoCloseAfter >= 0 && r.autoCloseAfter <= AUTO_CLOSE_MAX_MINUTES ? r.autoCloseAfter : d.autoCloseAfter,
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
  if (!Number.isInteger(s.autoCloseAfter) || s.autoCloseAfter < 0 || s.autoCloseAfter > AUTO_CLOSE_MAX_MINUTES) out.push('Automatisch abschließen: 0 Minuten bis 24 Stunden nach dem geplanten Ende.')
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

/* ── Missionsende ─────────────────────────────────────────────────────────── */

export interface ClosableMission {
  status: string
  startsAt: Date
  /** Geplantes (bzw. bei vorzeitigem Ende tatsächliches) Ende */
  endsAt: Date
  /** Abgeschlossen seit (Leitung oder automatisch); null = noch offen */
  closedAt: Date | null
}

/** Ist die Mission abgeschlossen? AAR geschrieben oder abgesagt zählt immer als abgeschlossen. */
export function missionClosed(m: Pick<ClosableMission, 'status' | 'closedAt'>, now: Date): boolean {
  if (m.status === 'ended' || m.status === 'cancelled') return true
  return !!m.closedAt && m.closedAt.getTime() <= now.getTime()
}

/** Läuft die Mission? Veröffentlicht, begonnen und noch nicht abgeschlossen (auch über das geplante Ende hinaus) */
export function missionRunning(m: ClosableMission, now: Date): boolean {
  return m.status === 'published' && now.getTime() >= m.startsAt.getTime() && !missionClosed(m, now)
}

/** Überziehung in Minuten: läuft die Mission über das geplante Ende hinaus, sonst 0 */
export function overtimeMinutes(m: ClosableMission, now: Date): number {
  if (!missionRunning(m, now)) return 0
  return Math.max(0, Math.floor((now.getTime() - m.endsAt.getTime()) / 60_000))
}

/**
 * Wann schließt das Portal die Mission automatisch ab? null = gar nicht (Einstellung aus, schon abgeschlossen,
 * nicht veröffentlicht).
 */
export function autoCloseAt(m: ClosableMission, s: Pick<MissionSettings, 'autoClose' | 'autoCloseAfter'>): Date | null {
  if (!s.autoClose || m.status !== 'published' || m.closedAt) return null
  return new Date(m.endsAt.getTime() + s.autoCloseAfter * 60_000)
}

/** Fällig zum automatischen Abschluss? */
export function autoCloseDue(m: ClosableMission, now: Date, s: Pick<MissionSettings, 'autoClose' | 'autoCloseAfter'>): boolean {
  const at = autoCloseAt(m, s)
  return !!at && now.getTime() >= at.getTime()
}

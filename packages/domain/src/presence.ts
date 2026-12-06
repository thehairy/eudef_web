/*
 * Online-Status im Portal (wie bei Discord): grün = online, gelb = abwesend, grau = offline.
 * Der Browser meldet sich jede Minute (Herzschlag) und sagt dabei, ob in den letzten fünf Minuten
 * jemand Maus, Tastatur oder Touch benutzt hat. Bleibt der Herzschlag aus (Tab zu, Rechner aus), ist man offline.
 */

export type PresenceState = 'online' | 'idle' | 'offline'

/** So oft meldet sich ein offenes Portal-Fenster */
export const PRESENCE_HEARTBEAT_MS = 60_000
/** Ohne Eingabe so lange → abwesend (gelb) */
export const PRESENCE_IDLE_MS = 5 * 60_000
/**
 * Ohne Herzschlag so lange → offline. Großzügiger als der Takt, weil Browser Zeitgeber in
 * Hintergrund-Tabs drosseln (Chrome: höchstens einmal je Minute).
 */
export const PRESENCE_OFFLINE_MS = 3 * 60_000

export interface PresenceTimes {
  /** Letzter Herzschlag eines offenen Fensters */
  lastSeenAt: Date | null
  /** Letzte Eingabe (Maus, Tastatur, Touch) */
  lastActiveAt: Date | null
}

export function presenceState(t: PresenceTimes, now: Date = new Date()): PresenceState {
  if (!t.lastSeenAt || now.getTime() - t.lastSeenAt.getTime() > PRESENCE_OFFLINE_MS) return 'offline'
  if (!t.lastActiveAt || now.getTime() - t.lastActiveAt.getTime() > PRESENCE_IDLE_MS) return 'idle'
  return 'online'
}

/** Reihenfolge für Listen: online vor abwesend vor offline */
export const PRESENCE_ORDER: Record<PresenceState, number> = { online: 0, idle: 1, offline: 2 }

export const PRESENCE_LABEL: Record<PresenceState, string> = { online: 'Online', idle: 'Abwesend', offline: 'Offline' }

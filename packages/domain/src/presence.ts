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

/*
 * Entwicklerportal › 11 Im Portal (nur Superuser): wer wo im Portal ist. Der Herzschlag meldet zusätzlich Seite,
 * Reiter, Gerät und Stand des Tabs, beim Seitenwechsel sofort. Gespeichert wird nur der aktuelle Ort je Tab und eine
 * Spur der letzten 30 Minuten; der Verlauf zählt nur Personen je 15 Minuten, ohne Namen.
 */

/** So lange bleiben Spur und weggegangene Tabs sichtbar, dann löscht der Job sie */
export const PRESENCE_TRAIL_MS = 30 * 60_000
/** Verlauf: eine Zahl je Viertelstunde */
export const PRESENCE_SAMPLE_MS = 15 * 60_000
/** Verlauf wird so lange aufbewahrt */
export const PRESENCE_SAMPLE_DAYS = 30
/** „Tippt“: Fokus in einem Eingabefeld und die letzte Taste ist höchstens so lange her */
export const PRESENCE_TYPING_MS = 90_000
/** Seitenwechsel so lange sammeln, bevor der Tab sich meldet (Weiterleitungen, schnelles Klicken) */
export const PRESENCE_ROUTE_DEBOUNCE_MS = 1500

/** Einstellung „dev.presence“ (11 Im Portal › Was erfasst wird) */
export interface PresenceSettings {
  /** Seite, Reiter und Spur erfassen; aus = nur noch online/abwesend */
  place: boolean
  /** Aufrufe von 11 Im Portal ins Protokoll (audit_log) */
  log: boolean
}
export const PRESENCE_SETTINGS_DEFAULT: PresenceSettings = { place: true, log: true }
export const PRESENCE_SETTING_KEY = 'dev.presence'

export function presenceSettings(v: unknown): PresenceSettings {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<PresenceSettings>
  return {
    place: typeof o.place === 'boolean' ? o.place : PRESENCE_SETTINGS_DEFAULT.place,
    log: typeof o.log === 'boolean' ? o.log : PRESENCE_SETTINGS_DEFAULT.log,
  }
}

/** Seiten, deren Kennung in der Adresse stehen bleibt (Missionen sind für alle sichtbar). Alles andere wird zu :id. */
const KEEP_ID = [/^\/portal\/missionen\/\d+$/, /^\/portal\/einsaetze\/\d+$/]

/**
 * Pfad fürs Speichern: ohne Abfrage und Anker, höchstens 160 Zeichen, Zahlen-Kennungen durch :id ersetzt
 * (wessen Personalakte jemand ansieht, bleibt offen); nur Missionen behalten ihre Nummer. Fremde Pfade → null.
 */
export function presencePath(raw: string): string | null {
  let path = raw.split(/[?#]/)[0] ?? ''
  let end = path.length
  while (end > 0 && path[end - 1] === '/') end--
  path = path.slice(0, end) || '/'
  if (!/^\/(portal|entwickler)(\/|$)/.test(path)) return null
  if (KEEP_ID.some(r => r.test(path))) return path
  return path.split('/').map(seg => (/^\d+$/.test(seg) || /^[0-9a-f-]{16,}$/i.test(seg) ? ':id' : seg)).join('/').slice(0, 160)
}

/** Missionsnummer aus einem gespeicherten Pfad (für den Titel in der Anzeige) */
export function presenceMissionId(path: string | null): number | null {
  const m = path ? /^\/portal\/(?:missionen|einsaetze)\/(\d+)$/.exec(path) : null
  return m ? Number(m[1]) : null
}

export type PresenceDevice = 'desktop' | 'phone' | 'tablet'

/** Gerät, Browser-Familie und System aus dem Browser-Kennstring; gespeichert werden nur diese drei Wörter */
export function presenceDevice(ua: string, touch: boolean, width: number): { device: PresenceDevice, browser: string, os: string } {
  const u = ua.toLowerCase()
  const OS: [RegExp, string][] = [[/iphone|ipad|ipod/, 'iOS'], [/android/, 'Android'], [/windows/, 'Windows'], [/mac os x|macintosh/, touch ? 'iPadOS' : 'macOS'], [/cros/, 'ChromeOS'], [/linux/, 'Linux']]
  const BROWSER: [RegExp, string][] = [[/edg\//, 'Edge'], [/opr\/|opera/, 'Opera'], [/firefox|fxios/, 'Firefox'], [/samsungbrowser/, 'Samsung'], [/chrome|crios|chromium/, 'Chrome'], [/safari/, 'Safari']]
  const os = OS.find(([r]) => r.test(u))?.[1] ?? 'Andere'
  const browser = BROWSER.find(([r]) => r.test(u))?.[1] ?? 'Andere'
  const tablet = /ipad|tablet/.test(u) || (os === 'iPadOS') || (/android/.test(u) && !/mobile/.test(u))
  const phone = !tablet && (/mobi|iphone|ipod/.test(u) || (touch && width < 600))
  return { device: tablet ? 'tablet' : phone ? 'phone' : 'desktop', browser, os }
}

export const PRESENCE_DEVICE_LABEL: Record<PresenceDevice, string> = { desktop: 'Desktop', phone: 'Handy', tablet: 'Tablet' }

/** Beginn der Viertelstunde (Verlauf) */
export function presenceBucket(at: Date): Date {
  return new Date(Math.floor(at.getTime() / PRESENCE_SAMPLE_MS) * PRESENCE_SAMPLE_MS)
}

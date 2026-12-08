/*
 * Live-Aktualisierung im Portal: Jede erfolgreiche Änderung über die API zählt einen Zähler („Stand“) je Bereich hoch
 * (Tabelle live_rev). Offene Seiten fragen alle paar Sekunden nur diese Zähler ab und laden ihre Daten erst neu,
 * wenn sich einer geändert hat. So sehen alle sofort, wenn jemand einen Slot nimmt, die Mission beendet wird oder
 * ein Bild dazukommt, ohne dass jede Seite ständig die ganze Mission lädt.
 *
 * Bereiche:
 * - `mission:<id>`  alles an einer Mission (Anmeldung, Slots, Briefing, AAR, Bilder, Bingo, Beenden, Löschen)
 * - `missions`      irgendeine Mission hat sich geändert oder ist neu (Missionsliste, Dashboard „Kommt noch“)
 * - `portal`        sonst etwas Spürbares (Urlaub, Feedback, Beförderung, Verwaltung …), fürs Dashboard
 */

/** So oft fragt eine offene Seite die Zähler ab (Missionsseite); Dashboard und Listen seltener */
export const LIVE_POLL_MS = 5_000
export const LIVE_POLL_SLOW_MS = 15_000
/** Höchstens so viele Bereiche je Abfrage */
export const LIVE_MAX_SCOPES = 12

const SCOPE_RE = /^(?:mission:\d{1,10}|missions|portal)$/

/** Nur bekannte Bereiche werden abgefragt (öffentlicher Endpunkt, auch für die Gastansicht) */
export function parseLiveScopes(raw: unknown): string[] {
  const text = Array.isArray(raw) ? raw.join(',') : typeof raw === 'string' ? raw : ''
  return [...new Set(text.split(',').map(x => x.trim()).filter(x => SCOPE_RE.test(x)))].slice(0, LIVE_MAX_SCOPES)
}

/**
 * Pfade, deren Schreibzugriffe für andere nichts sichtbar ändern (oder ständig kommen): Online-Herzschlag,
 * Fehlermeldungen, Push-Abos, Anmeldung, eigene Kontoeinstellungen, Entwurfs-Autosave, gelesen-Markierungen,
 * Entwicklerportal, Cron-Takt.
 */
const QUIET = /^\/api\/(?:presence|errors|push|auth|account|mission-drafts|notifications|dev|cron|features|briefing-templates)(?:[/?.]|$)/

export type LiveWrite = { scopes: string[], galleryImageId?: number }

/**
 * Welche Bereiche eine erfolgreiche Anfrage hochzählt. GET/HEAD/OPTIONS und Fehlerantworten nie.
 * Bilder (/api/gallery/<bild>) gehören zu einer Mission, die der Server erst nachschlagen muss: dann `galleryImageId`.
 */
export function liveScopesForWrite(method: string, path: string, status: number): LiveWrite | null {
  const m = method.toUpperCase()
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return null
  if (status >= 400) return null
  const p = path.split('?')[0]!
  if (!p.startsWith('/api/') || QUIET.test(p)) return null
  const mission = /^\/api\/missions\/(\d+)(?:\/|$)/.exec(p)
  if (mission) return { scopes: [`mission:${Number(mission[1])}`, 'missions'] }
  if (/^\/api\/missions\/?$/.test(p)) return { scopes: ['missions'] }
  const image = /^\/api\/gallery\/(\d+)(?:\/|$)/.exec(p)
  if (image) return { scopes: ['portal'], galleryImageId: Number(image[1]) }
  return { scopes: ['portal'] }
}

/**
 * Hat sich gegenüber dem zuletzt gesehenen Stand etwas geändert? Neue Bereiche (noch nie gesehen) und Bereiche, die
 * diese Abfrage nicht enthielt, zählen nicht.
 */
export function liveChanged(seen: Readonly<Record<string, number>>, now: Readonly<Record<string, number>>, scopes: readonly string[]): boolean {
  return scopes.some(k => k in seen && k in now && now[k] !== seen[k])
}

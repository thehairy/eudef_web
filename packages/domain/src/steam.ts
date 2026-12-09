/**
 * Steam-Verknüpfung im Konto (Punkteshop, Paket 1): Steam meldet sich per OpenID 2.0 zurück, das Portal lässt die
 * Antwort von Steam bestätigen (check_authentication) und speichert nur die SteamID64. Ein Steam-API-Schlüssel ist
 * dafür nicht nötig. Reine Regeln ohne Netzwerk: Anmelde-Adresse, Prüfung der Rückkehr, Bestätigungsanfrage.
 */

export const STEAM_OPENID_ENDPOINT = 'https://steamcommunity.com/openid/login'
const OPENID_NS = 'http://specs.openid.net/auth/2.0'
const IDENTIFIER_SELECT = 'http://specs.openid.net/auth/2.0/identifier_select'

/** SteamID64 eines Einzelkontos: 17 Ziffern, beginnt mit 7656 (Basis 76561197960265728) */
export const STEAM_ID64 = /^7656\d{13}$/

export const isSteamId64 = (v: unknown): v is string => typeof v === 'string' && STEAM_ID64.test(v)

/** Link aufs Steam-Profil (nur zur Anzeige) */
export const steamProfileUrl = (steamId: string) => `https://steamcommunity.com/profiles/${steamId}`

/** Adresse, zu der „Mit Steam verknüpfen“ weiterleitet */
export function steamLoginUrl(opts: { endpoint?: string, returnTo: string, realm: string }): string {
  const u = new URL(opts.endpoint || STEAM_OPENID_ENDPOINT)
  u.searchParams.set('openid.ns', OPENID_NS)
  u.searchParams.set('openid.mode', 'checkid_setup')
  u.searchParams.set('openid.return_to', opts.returnTo)
  u.searchParams.set('openid.realm', opts.realm)
  u.searchParams.set('openid.identity', IDENTIFIER_SELECT)
  u.searchParams.set('openid.claimed_id', IDENTIFIER_SELECT)
  return u.toString()
}

/** Alle openid.*-Werte der Rückkehr (Mehrfachwerte und Nicht-Texte fallen weg) */
export function openIdParams(query: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(query)) {
    if (k.startsWith('openid.') && typeof v === 'string') out[k] = v
  }
  return out
}

export type SteamReturnCheck
  = | { ok: true, steamId: string }
    | { ok: false, reason: 'cancelled' | 'invalid' }

/**
 * Prüft die Rückkehr von Steam, bevor Steam sie bestätigt: positive Antwort, richtiger Anbieter, Rücksprung an genau
 * die erwartete Adresse, signierte Pflichtfelder und eine SteamID64 als claimed_id. `expectedReturnTo` ist die
 * Adresse, die das Portal beim Start als openid.return_to geschickt hat (mit state).
 */
export function checkSteamReturn(params: Record<string, string>, opts: { endpoint?: string, expectedReturnTo: string }): SteamReturnCheck {
  if (params['openid.mode'] === 'cancel') return { ok: false, reason: 'cancelled' }
  if (params['openid.mode'] !== 'id_res' || params['openid.ns'] !== OPENID_NS) return { ok: false, reason: 'invalid' }
  if (params['openid.op_endpoint'] !== (opts.endpoint || STEAM_OPENID_ENDPOINT)) return { ok: false, reason: 'invalid' }
  if (params['openid.return_to'] !== opts.expectedReturnTo) return { ok: false, reason: 'invalid' }
  const claimed = params['openid.claimed_id'] ?? ''
  if (params['openid.identity'] !== claimed) return { ok: false, reason: 'invalid' }
  const signed = (params['openid.signed'] ?? '').split(',')
  for (const field of ['op_endpoint', 'claimed_id', 'identity', 'return_to', 'response_nonce', 'assoc_handle']) {
    if (!signed.includes(field)) return { ok: false, reason: 'invalid' }
  }
  if (!params['openid.sig']) return { ok: false, reason: 'invalid' }
  const steamId = steamIdFromClaimedId(claimed)
  return steamId ? { ok: true, steamId } : { ok: false, reason: 'invalid' }
}

/** SteamID64 aus „https://steamcommunity.com/openid/id/<id>“, sonst null */
export function steamIdFromClaimedId(claimed: string): string | null {
  const m = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d+)$/.exec(claimed)
  return m && isSteamId64(m[1]) ? m[1]! : null
}

/** Formular für die Bestätigung bei Steam: dieselben Werte, nur openid.mode=check_authentication */
export function checkAuthenticationBody(params: Record<string, string>): URLSearchParams {
  const body = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) body.set(k, v)
  body.set('openid.mode', 'check_authentication')
  return body
}

/** Antwort von check_authentication (Schlüssel:Wert je Zeile): gültig nur bei „is_valid:true“ */
export function isValidAssertion(text: string): boolean {
  return text.split(/\r?\n/).some(line => line.trim() === 'is_valid:true')
}

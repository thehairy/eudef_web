import { randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'
import { STEAM_OPENID_ENDPOINT } from '@eudef/domain'

/**
 * Kurzlebiges Cookie zwischen „Mit Steam verknüpfen“ und der Rückkehr von Steam (wie eudef_oauth beim Discord-Login).
 * Der state steckt auch in openid.return_to; nur wer ihn im eigenen Browser hat, kann eine Steam-Antwort einlösen.
 * Damit kann niemand einem anderen über einen präparierten Link sein eigenes Steam-Konto unterschieben.
 */
const STATE_COOKIE = 'eudef_steam'
const COOKIE_PATH = '/auth/steam'

/** Anbieter-Adresse: Steam, in den Browser-Tests die Attrappe (NUXT_STEAM_OPENID_URL) */
export function useSteamOpenIdEndpoint(): string {
  const steam = useRuntimeConfig().steam as { openidUrl?: string } | undefined
  return String(steam?.openidUrl || STEAM_OPENID_ENDPOINT)
}

/** Feste Seiten-Adresse (NUXT_PUBLIC_SITE_URL), sonst die Adresse der Anfrage; ohne Schrägstrich am Ende */
export function steamSiteBase(event: H3Event): string {
  const { public: pub } = useRuntimeConfig()
  return String(pub.siteUrl || getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin).replace(/\/+$/, '')
}

export function steamReturnTo(event: H3Event, state: string): string {
  return `${steamSiteBase(event)}/auth/steam/callback?state=${encodeURIComponent(state)}`
}

export function startSteamState(event: H3Event): string {
  const state = randomBytes(24).toString('base64url')
  const { session } = useRuntimeConfig()
  setCookie(event, STATE_COOKIE, state, {
    httpOnly: true,
    // lax, damit das Cookie beim Rücksprung von steamcommunity.com (Top-Level-GET) mitkommt
    sameSite: 'lax',
    secure: String(session.cookieSecure) !== 'false',
    path: COOKIE_PATH,
    maxAge: 10 * 60,
  })
  return state
}

/** Liest und löscht das State-Cookie; true nur, wenn es zum state der Rückkehr passt */
export function takeSteamState(event: H3Event, state: unknown): boolean {
  const raw = getCookie(event, STATE_COOKIE)
  deleteCookie(event, STATE_COOKIE, { path: COOKIE_PATH })
  return typeof state === 'string' && !!raw && raw === state
}

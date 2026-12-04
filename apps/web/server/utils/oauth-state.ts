import { randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'

/** Kurzlebiges Cookie zwischen „Mit Discord anmelden“ und der Rückkehr von Discord */
const STATE_COOKIE = 'eudef_oauth'

export interface OAuthState {
  state: string
  persistent: boolean
  redirect: string
}

export function startOAuthState(event: H3Event, input: Omit<OAuthState, 'state'>): string {
  const state = randomBytes(24).toString('base64url')
  const { session } = useRuntimeConfig()
  setCookie(event, STATE_COOKIE, JSON.stringify({ ...input, state }), {
    httpOnly: true,
    // lax, damit das Cookie beim Rücksprung von discord.com (Top-Level-GET) mitkommt
    sameSite: 'lax',
    secure: String(session.cookieSecure) !== 'false',
    path: '/auth/discord',
    maxAge: 10 * 60,
  })
  return state
}

/** Liest und löscht das State-Cookie; null bei fehlendem oder falschem State (CSRF-Schutz) */
export function takeOAuthState(event: H3Event, state: unknown): OAuthState | null {
  const raw = getCookie(event, STATE_COOKIE)
  deleteCookie(event, STATE_COOKIE, { path: '/auth/discord' })
  if (!raw || typeof state !== 'string') return null
  try {
    const parsed = JSON.parse(raw) as Partial<OAuthState>
    if (typeof parsed.state !== 'string' || parsed.state !== state) return null
    return { state: parsed.state, persistent: parsed.persistent === true, redirect: typeof parsed.redirect === 'string' ? parsed.redirect : '/portal' }
  }
  catch {
    return null
  }
}

/** Rücksprung-Adresse für Discord: feste Seiten-URL, sonst die Adresse der Anfrage */
export function discordRedirectUri(event: H3Event): string {
  const { public: pub } = useRuntimeConfig()
  const base = String(pub.siteUrl || getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin).replace(/\/+$/, '')
  return `${base}/auth/discord/callback`
}

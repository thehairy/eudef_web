import type { H3Event } from 'h3'
import type { AccessState, PermissionKey } from '@eudef/domain'
import { type AccessContext, findSession, loadAccess, loadMemberCard, loadPermissions, type MemberCard, type SessionRow, touchSession } from '../lib/accounts'
import { type DiscordConfig, parseRoleIds, roleCheckEnabled } from '../lib/discord'
import { type DiscordRuntime, loadDiscordRuntime } from '../lib/discord-settings'
import { resolveViewAs, type ViewAsInfo } from '../lib/view-as'

export const SESSION_COOKIE = 'eudef_session'

export interface Auth extends AccessContext {
  session: SessionRow
  /**
   * Entwicklerportal › 08 Als Mitglied ansehen: läuft eine Ansicht, ist der Zugang oben der des Mitglieds (nur lesen,
   * die Middleware view-as.ts sperrt alles Ändernde); `session` bleibt die eigene Sitzung des Superusers.
   */
  viewAs: ViewAsInfo | null
}

/** Discord-Werte aus der Umgebung (NUXT_DISCORD_*); gelten, solange im Adminpanel (06.8) nichts eingetragen ist */
export function useEnvDiscordConfig(): DiscordConfig {
  const { discord } = useRuntimeConfig()
  return {
    clientId: String(discord.clientId ?? ''),
    clientSecret: String(discord.clientSecret ?? ''),
    guildId: String(discord.guildId ?? ''),
    memberRoleIds: parseRoleIds(discord.memberRoleIds as string | string[]),
    botToken: String(discord.botToken ?? ''),
    apiBase: String(discord.apiBase).replace(/\/+$/, ''),
    authorizeUrl: String(discord.authorizeUrl),
  }
}

/** Wirksame Discord-Konfiguration: Adminpanel vor Umgebung, Bot-Schalter und Funktionen (lib/discord-settings.ts) */
export function useDiscordRuntime(): Promise<DiscordRuntime> {
  return loadDiscordRuntime(useDb(), useEnvDiscordConfig(), useSecretKey())
}

/** Login und Freischaltung: wie bisher, aber mit den Werten aus dem Adminpanel */
export async function useDiscordConfig(): Promise<DiscordConfig> {
  return (await useDiscordRuntime()).config
}

function cookieSecure(): boolean {
  const { session } = useRuntimeConfig()
  return session.cookieSecure !== false && String(session.cookieSecure) !== 'false'
}

/** Cookie trägt nur die Sitzungs-ID. Ohne „Angemeldet bleiben“ endet es mit dem Browser. */
export function setSessionCookie(event: H3Event, token: string, persistentUntil: Date | null) {
  setCookie(event, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: 'lax',
    path: '/',
    ...(persistentUntil ? { expires: persistentUntil } : {}),
  })
}

export function clearSessionCookie(event: H3Event) {
  deleteCookie(event, SESSION_COOKIE, { path: '/', httpOnly: true, secure: cookieSecure(), sameSite: 'lax' })
}

export function requestIp(event: H3Event): string {
  // Hinter dem Reverse Proxy (Caddy) steht die echte Adresse in X-Forwarded-For.
  return getRequestIP(event, { xForwardedFor: true }) ?? ''
}

/**
 * Sitzung und Zugang der aktuellen Anfrage, einmal je Request berechnet.
 * Prüft bei jeder Anfrage Sitzung und Akte (Entlassung sperrt sofort).
 * Läuft in der Sitzung eine Ansicht als Mitglied (08, lib/view-as.ts), gilt stattdessen dessen Zugang; die Sitzung
 * wird dann nicht verlängert, damit für niemanden ein „zuletzt gesehen“ entsteht.
 */
export async function getAuth(event: H3Event): Promise<Auth | null> {
  if (event.context.auth !== undefined) return event.context.auth as Auth | null
  let auth: Auth | null = null
  const token = getCookie(event, SESSION_COOKIE)
  if (token) {
    const db = useDb()
    const session = await findSession(db, token)
    if (session) {
      const access = await loadAccess(db, session.discordId, { roleCheck: roleCheckEnabled(await useDiscordConfig()) })
      const view = session.viewAsId !== null ? await resolveViewAs(db, session, access) : null
      if (view) {
        auth = { ...view.access, session, viewAs: view.info }
      }
      else {
        auth = { ...access, session, viewAs: null }
        const extended = await touchSession(db, session)
        if (extended && session.persistent) setSessionCookie(event, token, extended)
      }
    }
  }
  event.context.auth = auth
  return auth
}

export async function requireAuth(event: H3Event, states?: readonly AccessState[]): Promise<Auth> {
  const auth = await getAuth(event)
  if (!auth) throw createError({ statusCode: 401, statusMessage: 'Nicht angemeldet' })
  if (states && !states.includes(auth.state)) throw createError({ statusCode: 403, statusMessage: 'Kein Zugang' })
  return auth
}

export interface MemberAuth extends Auth {
  memberId: number
  card: MemberCard
  permissions: PermissionKey[]
}

/** Freigeschaltetes Mitglied mit wirksamen Rechten; `states` erweitert z. B. um Entlassene (Kontoseite) */
export async function requireMember(event: H3Event, states: readonly AccessState[] = ['member']): Promise<MemberAuth> {
  const auth = await requireAuth(event, states)
  if (auth.memberId === null) throw createError({ statusCode: 403, statusMessage: 'Kein Zugang' })
  if (event.context.memberAuth) return event.context.memberAuth as MemberAuth
  const db = useDb()
  const card = await loadMemberCard(db, auth.memberId)
  if (!card) throw createError({ statusCode: 403, statusMessage: 'Kein Zugang' })
  const permissions = auth.state === 'member' ? await loadPermissions(db, card) : []
  const memberAuth: MemberAuth = { ...auth, memberId: auth.memberId, card, permissions }
  event.context.memberAuth = memberAuth
  return memberAuth
}

export async function requirePermission(event: H3Event, key: PermissionKey): Promise<MemberAuth> {
  const auth = await requireMember(event)
  if (!auth.permissions.includes(key)) throw createError({ statusCode: 403, statusMessage: 'Fehlende Berechtigung' })
  return auth
}

/** Mindestens eine der Funktionen (z. B. 03.3 Beförderungen: Übersicht oder Ränge ändern) */
export async function requireAnyPermission(event: H3Event, keys: readonly PermissionKey[]): Promise<MemberAuth> {
  const auth = await requireMember(event)
  if (!keys.some(k => auth.permissions.includes(k))) throw createError({ statusCode: 403, statusMessage: 'Fehlende Berechtigung' })
  return auth
}

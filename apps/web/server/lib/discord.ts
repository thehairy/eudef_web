/**
 * Discord OAuth2 (Authorization Code) ohne Zusatzbibliothek.
 * Scopes: `identify` (ID und Name) und `guilds.members.read` (Mitgliedschaft und Rollen auf dem EUDEF-Server).
 * Endpunkte sind konfigurierbar, damit die Browser-Tests gegen eine Discord-Attrappe laufen.
 */

export interface DiscordConfig {
  clientId: string
  clientSecret: string
  /** EUDEF-Server; leer = Mitgliedschaft wird nicht geprüft */
  guildId: string
  /** Rollen, die das Portal freischalten; leer = keine Rollenprüfung (nur für lokale Entwicklung) */
  memberRoleIds: string[]
  /** Optional: Bot-Token für „Freischaltung erneut prüfen“ ohne neuen Login */
  botToken: string
  apiBase: string
  authorizeUrl: string
}

export const DISCORD_SCOPES = ['identify', 'guilds.members.read'] as const

export interface DiscordUser {
  id: string
  username: string
  /** Anzeigename; fällt auf den Benutzernamen zurück */
  name: string
}

export interface GuildStatus {
  onServer: boolean
  hasMemberRole: boolean
}

export class DiscordError extends Error {}

const TIMEOUT_MS = 10_000

export function parseRoleIds(value: string | readonly string[] | undefined): string[] {
  const list = Array.isArray(value) ? value : String(value ?? '').split(',')
  return list.map(v => String(v).trim()).filter(Boolean)
}

/** Ohne Rollen-Konfiguration gilt jede bestätigte Akte als freigeschaltet (lokale Entwicklung). */
export function roleCheckEnabled(cfg: Pick<DiscordConfig, 'guildId' | 'memberRoleIds'>): boolean {
  return cfg.guildId !== '' && cfg.memberRoleIds.length > 0
}

export function isConfigured(cfg: DiscordConfig): boolean {
  return cfg.clientId !== '' && cfg.clientSecret !== ''
}

export function buildAuthorizeUrl(cfg: DiscordConfig, opts: { state: string, redirectUri: string }): string {
  const url = new URL(cfg.authorizeUrl)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('client_id', cfg.clientId)
  url.searchParams.set('scope', DISCORD_SCOPES.join(' '))
  url.searchParams.set('redirect_uri', opts.redirectUri)
  url.searchParams.set('state', opts.state)
  // Ohne erneute Zustimmung, wenn die Person die App schon autorisiert hat (sonst fragt Discord)
  url.searchParams.set('prompt', 'none')
  return url.toString()
}

async function call(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) })
  }
  catch (error) {
    throw new DiscordError(`Discord nicht erreichbar: ${(error as Error).message}`)
  }
}

export async function exchangeCode(cfg: DiscordConfig, code: string, redirectUri: string): Promise<string> {
  const res = await call(`${cfg.apiBase}/oauth2/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Authorization': `Basic ${Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64')}`,
    },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri }),
  })
  if (!res.ok) throw new DiscordError(`Token-Tausch fehlgeschlagen (${res.status})`)
  const body = await res.json() as { access_token?: unknown, scope?: unknown }
  if (typeof body.access_token !== 'string') throw new DiscordError('Antwort ohne Access-Token')
  return body.access_token
}

export async function fetchUser(cfg: DiscordConfig, accessToken: string): Promise<DiscordUser> {
  const res = await call(`${cfg.apiBase}/users/@me`, { headers: { Authorization: `Bearer ${accessToken}` } })
  if (!res.ok) throw new DiscordError(`Benutzer nicht lesbar (${res.status})`)
  const body = await res.json() as { id?: unknown, username?: unknown, global_name?: unknown }
  if (typeof body.id !== 'string' || !/^\d{5,32}$/.test(body.id) || typeof body.username !== 'string') {
    throw new DiscordError('Unerwartete Antwort von /users/@me')
  }
  const name = typeof body.global_name === 'string' && body.global_name.trim() ? body.global_name.trim() : body.username
  return { id: body.id, username: body.username.slice(0, 64), name: name.slice(0, 128) }
}

function statusFromMember(cfg: DiscordConfig, body: { roles?: unknown } | null): GuildStatus {
  if (!body) return { onServer: false, hasMemberRole: false }
  const roles = Array.isArray(body.roles) ? body.roles.map(String) : []
  return { onServer: true, hasMemberRole: cfg.memberRoleIds.some(id => roles.includes(id)) }
}

/** Mitgliedschaft und Rollen mit dem Token der Person (Scope guilds.members.read). */
export async function fetchGuildStatus(cfg: DiscordConfig, accessToken: string): Promise<GuildStatus> {
  if (!cfg.guildId) return { onServer: false, hasMemberRole: false }
  const res = await call(`${cfg.apiBase}/users/@me/guilds/${cfg.guildId}/member`, { headers: { Authorization: `Bearer ${accessToken}` } })
  // 404: nicht auf dem Server (Discord meldet „Unknown Guild“)
  if (res.status === 404) return statusFromMember(cfg, null)
  if (!res.ok) throw new DiscordError(`Server-Mitgliedschaft nicht lesbar (${res.status})`)
  return statusFromMember(cfg, await res.json() as { roles?: unknown })
}

/** Mitgliedschaft und Rollen über den Bot (für „Freischaltung erneut prüfen“). */
export async function fetchGuildStatusByBot(cfg: DiscordConfig, userId: string): Promise<GuildStatus> {
  const res = await call(`${cfg.apiBase}/guilds/${cfg.guildId}/members/${userId}`, { headers: { Authorization: `Bot ${cfg.botToken}` } })
  if (res.status === 404) return statusFromMember(cfg, null)
  if (!res.ok) throw new DiscordError(`Server-Mitgliedschaft nicht lesbar (${res.status})`)
  return statusFromMember(cfg, await res.json() as { roles?: unknown })
}

/** Token nach dem Login sofort zurückgeben: Das Portal speichert keine Discord-Tokens. */
export async function revokeToken(cfg: DiscordConfig, accessToken: string): Promise<void> {
  try {
    await call(`${cfg.apiBase}/oauth2/token/revoke`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': `Basic ${Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64')}`,
      },
      body: new URLSearchParams({ token: accessToken, token_type_hint: 'access_token' }),
    })
  }
  catch {
    // Nicht kritisch: Das Token läuft ohnehin ab.
  }
}

/**
 * Direktnachricht über den Bot. Klappt nur, wenn Bot und Person einen Server teilen und die Person DMs zulässt;
 * Discord antwortet sonst mit 403 (Code 50007). Wirft DiscordError.
 */
export async function sendDirectMessage(cfg: DiscordConfig, userId: string, content: string): Promise<void> {
  const headers = { 'Authorization': `Bot ${cfg.botToken}`, 'Content-Type': 'application/json' }
  const ch = await call(`${cfg.apiBase}/users/@me/channels`, { method: 'POST', headers, body: JSON.stringify({ recipient_id: userId }) })
  if (!ch.ok) throw new DiscordError(`DM-Kanal nicht erreichbar (${ch.status})`)
  const { id } = await ch.json() as { id?: string }
  if (!id) throw new DiscordError('DM-Kanal ohne ID')
  const res = await call(`${cfg.apiBase}/channels/${id}/messages`, { method: 'POST', headers, body: JSON.stringify({ content: content.slice(0, 2000), allowed_mentions: { parse: [] } }) })
  if (!res.ok) throw new DiscordError(`DM nicht zugestellt (${res.status})`)
}

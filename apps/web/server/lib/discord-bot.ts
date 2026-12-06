/**
 * Discord-Bot über die REST-API, ohne Gateway: Das Webhosting hat keinen Dauerprozess, alles läuft im Minutentakt.
 * Nötige Bot-Rechte auf dem Server: Rollen verwalten, Kanäle verwalten, Kanäle ansehen, Nachrichten senden, Links einbetten.
 * Im Developer Portal muss der „Server Members Intent“ an sein, sonst liefert die Mitgliederliste 403.
 * Die Bot-Rolle muss in der Rollenliste über allen Rollen stehen, die er vergeben soll.
 */
import { DiscordError } from './discord.ts'

export interface BotConfig {
  apiBase: string
  botToken: string
}

/** Discord bremst: Der Auftrag wird beim nächsten Takt wiederholt */
export class DiscordRateLimited extends DiscordError {
  constructor(public retryAfterMs: number) {
    super(`Discord-Ratenlimit, erneut in ${Math.ceil(retryAfterMs / 1000)} s`)
  }
}

/** Antwort mit Fehlercode von Discord (403 fehlende Rechte, 404 unbekannt …) */
export class DiscordHttpError extends DiscordError {
  constructor(public status: number, public code: number | null, message: string) {
    super(message)
  }
}

const TIMEOUT_MS = 10_000

export type Fetcher = typeof fetch

export async function botRequest<T>(cfg: BotConfig, method: string, path: string, body?: unknown, opts: { reason?: string, fetcher?: Fetcher } = {}): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bot ${cfg.botToken}` }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (opts.reason) headers['X-Audit-Log-Reason'] = encodeURIComponent(opts.reason.slice(0, 400))
  let res: Response
  try {
    res = await (opts.fetcher ?? fetch)(`${cfg.apiBase}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS) })
  }
  catch (error) {
    throw new DiscordError(`Discord nicht erreichbar: ${(error as Error).message}`)
  }
  if (res.status === 429) {
    const data = await res.json().catch(() => ({})) as { retry_after?: number }
    throw new DiscordRateLimited(Math.max(1, Number(data.retry_after ?? 1)) * 1000)
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({})) as { code?: number, message?: string }
    throw new DiscordHttpError(res.status, typeof data.code === 'number' ? data.code : null, `${method} ${path.replace(/\d{5,}/g, '…')}: ${res.status} ${data.message ?? ''}`.trim())
  }
  if (res.status === 204) return undefined as T
  return await res.json() as T
}

/* ------------------------------------------------------------------ Server, Rollen, Mitglieder */

export interface GuildRole { id: string, name: string, position: number, managed: boolean, color: number }
export interface GuildChannel { id: string, name: string, type: number, parent_id: string | null, position: number, permission_overwrites?: unknown[] }
export interface GuildMember { user?: { id: string }, roles: string[] }

/** Channel-Arten laut Discord */
export const CHANNEL_TEXT = 0
export const CHANNEL_CATEGORY = 4
export const CHANNEL_ANNOUNCEMENT = 5

export function botUser(cfg: BotConfig, f?: Fetcher) {
  return botRequest<{ id: string, username: string }>(cfg, 'GET', '/users/@me', undefined, { fetcher: f })
}

export function guildInfo(cfg: BotConfig, guildId: string, f?: Fetcher) {
  return botRequest<{ id: string, name: string }>(cfg, 'GET', `/guilds/${guildId}`, undefined, { fetcher: f })
}

export function guildRoles(cfg: BotConfig, guildId: string, f?: Fetcher) {
  return botRequest<GuildRole[]>(cfg, 'GET', `/guilds/${guildId}/roles`, undefined, { fetcher: f })
}

export function guildChannels(cfg: BotConfig, guildId: string, f?: Fetcher) {
  return botRequest<GuildChannel[]>(cfg, 'GET', `/guilds/${guildId}/channels`, undefined, { fetcher: f })
}

/** Alle Mitglieder (seitenweise je 1000). Braucht den „Server Members Intent“. */
export async function guildMembers(cfg: BotConfig, guildId: string, f?: Fetcher): Promise<GuildMember[]> {
  const out: GuildMember[] = []
  let after = '0'
  for (let page = 0; page < 50; page++) {
    const batch = await botRequest<GuildMember[]>(cfg, 'GET', `/guilds/${guildId}/members?limit=1000&after=${after}`, undefined, { fetcher: f })
    out.push(...batch)
    if (batch.length < 1000) break
    after = batch[batch.length - 1]!.user!.id
  }
  return out
}

export function addMemberRole(cfg: BotConfig, guildId: string, userId: string, roleId: string, reason: string, f?: Fetcher) {
  return botRequest<void>(cfg, 'PUT', `/guilds/${guildId}/members/${userId}/roles/${roleId}`, undefined, { reason, fetcher: f })
}

export function removeMemberRole(cfg: BotConfig, guildId: string, userId: string, roleId: string, reason: string, f?: Fetcher) {
  return botRequest<void>(cfg, 'DELETE', `/guilds/${guildId}/members/${userId}/roles/${roleId}`, undefined, { reason, fetcher: f })
}

/* ------------------------------------------------------------------ Channels und Nachrichten */

export interface Embed {
  title?: string
  description?: string
  url?: string
  color?: number
  fields?: { name: string, value: string, inline?: boolean }[]
  footer?: { text: string }
  timestamp?: string
}

export interface MessageInput {
  content?: string
  embeds?: Embed[]
  /** Rolle, die gepingt werden darf; sonst pingt die Nachricht niemanden */
  pingRoleId?: string
  /** Personen, die per <@id> im Text gepingt werden dürfen (höchstens 100) */
  mentionUserIds?: string[]
}

export function createTextChannel(cfg: BotConfig, guildId: string, input: { name: string, parentId?: string, topic?: string }, f?: Fetcher) {
  return botRequest<GuildChannel>(cfg, 'POST', `/guilds/${guildId}/channels`, {
    name: input.name,
    type: CHANNEL_TEXT,
    ...(input.parentId ? { parent_id: input.parentId } : {}),
    ...(input.topic ? { topic: input.topic.slice(0, 1024) } : {}),
  }, { reason: 'EUDEF-Portal: Missions-Channel', fetcher: f })
}

/** Channel löschen; ein schon gelöschter Channel (404) gilt als erledigt */
export async function deleteChannel(cfg: BotConfig, channelId: string, f?: Fetcher) {
  try {
    await botRequest<unknown>(cfg, 'DELETE', `/channels/${channelId}`, undefined, { reason: 'EUDEF-Portal: Mission abgeschlossen', fetcher: f })
  }
  catch (e) {
    if (e instanceof DiscordHttpError && e.status === 404) return
    throw e
  }
}

export function getChannel(cfg: BotConfig, channelId: string, f?: Fetcher) {
  return botRequest<GuildChannel>(cfg, 'GET', `/channels/${channelId}`, undefined, { fetcher: f })
}

export function postMessage(cfg: BotConfig, channelId: string, msg: MessageInput, f?: Fetcher) {
  const ping = msg.pingRoleId ? `<@&${msg.pingRoleId}> ` : ''
  const content = `${ping}${msg.content ?? ''}`.trim().slice(0, 2000)
  return botRequest<{ id: string }>(cfg, 'POST', `/channels/${channelId}/messages`, {
    ...(content ? { content } : {}),
    ...(msg.embeds?.length ? { embeds: msg.embeds.slice(0, 10) } : {}),
    allowed_mentions: {
      parse: [],
      ...(msg.pingRoleId ? { roles: [msg.pingRoleId] } : {}),
      ...(msg.mentionUserIds?.length ? { users: [...new Set(msg.mentionUserIds)].slice(0, 100) } : {}),
    },
  }, { fetcher: f })
}

/** Discord-Channelname: klein, Bindestriche, max. 100 Zeichen, Umlaute ausgeschrieben */
export function channelName(parts: string[]): string {
  const raw = parts.join('-').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return (raw || 'mission').slice(0, 100).replace(/-+$/, '')
}

/** Discord-Zeitstempel, den jeder Client in seiner Zeitzone zeigt */
export function discordTime(d: Date, style: 'F' | 'f' | 'R' | 't' | 'D' = 'F'): string {
  return `<t:${Math.floor(d.getTime() / 1000)}:${style}>`
}

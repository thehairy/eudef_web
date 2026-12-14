/**
 * Discord-Bot über die REST-API, ohne Gateway: Das Webhosting hat keinen Dauerprozess, alles läuft im Minutentakt.
 * Nötige Bot-Rechte auf dem Server: Rollen verwalten, Kanäle verwalten, Kanäle ansehen, Nachrichten senden, Links einbetten.
 * Im Developer Portal muss der „Server Members Intent“ an sein, sonst liefert die Mitgliederliste 403.
 * Die Bot-Rolle muss in der Rollenliste über allen Rollen stehen, die er vergeben soll.
 */
import { DISCORD_FLAG_COMPONENTS_V2, type DcTopLevel } from '@eudef/domain'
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
export interface GuildChannel {
  id: string
  name: string
  type: number
  parent_id: string | null
  position: number
  permission_overwrites?: unknown[]
  /** Nur Foren: Tags, die ein Beitrag tragen kann */
  available_tags?: { id: string, name: string }[]
}
export interface GuildMember { user?: { id: string }, roles: string[] }

/** Channel-Arten laut Discord */
export const CHANNEL_TEXT = 0
export const CHANNEL_CATEGORY = 4
export const CHANNEL_ANNOUNCEMENT = 5
export const CHANNEL_FORUM = 15
export const CHANNEL_MEDIA = 16
/** Arten, die Discord innerhalb einer Kategorie gemeinsam über den Sprach-Channels sortiert */
const TEXT_LIKE = new Set([CHANNEL_TEXT, CHANNEL_ANNOUNCEMENT, CHANNEL_FORUM, CHANNEL_MEDIA])

export function isForum(type: number) {
  return type === CHANNEL_FORUM || type === CHANNEL_MEDIA
}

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
  image?: { url: string }
  timestamp?: string
}

export interface MessageInput {
  content?: string
  embeds?: Embed[]
  /** Rolle, die gepingt werden darf; sonst pingt die Nachricht niemanden */
  pingRoleId?: string
  /** @everyone pingen (vor pingRoleId) */
  pingEveryone?: boolean
  /** Der Ping steht schon im Text (Platzhalter {ping}), nicht noch einmal vorne einsetzen */
  pingInline?: boolean
  /** Personen, die per <@id> im Text gepingt werden dürfen (höchstens 100) */
  mentionUserIds?: string[]
  /** Rollen, die per <@&id> im Text gepingt werden dürfen (aus der Vorlage, höchstens 100) */
  mentionRoleIds?: string[]
  /** @everyone/@here steht in der Vorlage selbst und darf pingen */
  mentionEveryone?: boolean
  /** Components V2 (selbst gestaltete Nachricht); schließt content und embeds aus, ein Ping steht dann als eigener Text davor */
  components?: DcTopLevel[]
}

/** Erlaubte Pings einer Nachricht (Auswahl, Erwähnungen aus der Vorlage, erwähnte Personen) */
function mentionsOf(msg: MessageInput) {
  const roles = [...new Set([...(msg.pingRoleId && !msg.pingEveryone ? [msg.pingRoleId] : []), ...(msg.mentionRoleIds ?? [])])].slice(0, 100)
  const users = [...new Set(msg.mentionUserIds ?? [])].slice(0, 100)
  const everyone = !!(msg.pingEveryone || msg.mentionEveryone)
  return { roles, users, everyone }
}

function allowedMentions(m: ReturnType<typeof mentionsOf>) {
  return {
    parse: m.everyone ? ['everyone'] : [],
    ...(m.roles.length ? { roles: m.roles } : {}),
    ...(m.users.length ? { users: m.users } : {}),
  }
}

/**
 * Components V2 kennen kein `content`, dort pingt nichts zuverlässig. Soll eine V2-Nachricht pingen, geht vorher eine
 * eigene Nachricht nur mit den Pings raus (Auswahl, Rollen/Personen/@everyone aus der Vorlage); die V2-Nachricht selbst
 * pingt dann nicht noch einmal. `null` = kein Ping nötig.
 */
export function pingOnlyBody(msg: MessageInput) {
  if (!msg.components?.length) return null
  const m = mentionsOf(msg)
  if (!m.everyone && !m.roles.length && !m.users.length) return null
  const parts = [
    ...(msg.pingEveryone || msg.mentionEveryone ? ['@everyone'] : []),
    ...m.roles.map(r => `<@&${r}>`),
    ...m.users.map(u => `<@${u}>`),
  ]
  return { content: parts.join(' ').slice(0, 2000), allowed_mentions: allowedMentions(m) }
}

/** Nachrichtenkörper für Senden, Bearbeiten und Forenbeiträge (bei Components V2 ohne Ping, siehe pingOnlyBody) */
export function messageBody(msg: MessageInput) {
  if (msg.components?.length) {
    return { flags: DISCORD_FLAG_COMPONENTS_V2, components: msg.components, allowed_mentions: { parse: [] } }
  }
  const m = mentionsOf(msg)
  const pingText = msg.pingInline ? '' : msg.pingEveryone ? '@everyone' : msg.pingRoleId ? `<@&${msg.pingRoleId}>` : ''
  const ping = pingText ? `${pingText} ` : ''
  const content = `${ping}${msg.content ?? ''}`.trim().slice(0, 2000)
  return {
    ...(content ? { content } : {}),
    ...(msg.embeds?.length ? { embeds: msg.embeds.slice(0, 10) } : {}),
    allowed_mentions: allowedMentions(m),
  }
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

/** Channel umbenennen bzw. Thema (Beschreibung) ändern. Discord erlaubt das je Channel nur etwa zweimal in zehn Minuten. */
export function editChannel(cfg: BotConfig, channelId: string, input: { name?: string, topic?: string }, f?: Fetcher) {
  return botRequest<GuildChannel>(cfg, 'PATCH', `/channels/${channelId}`, input, { reason: 'EUDEF-Portal: Mission geändert', fetcher: f })
}

/** Nachricht senden; Components V2 mit Ping: erst die Ping-Nachricht, dann die eigentliche (deren ID kommt zurück) */
export async function postMessage(cfg: BotConfig, channelId: string, msg: MessageInput, f?: Fetcher) {
  const ping = pingOnlyBody(msg)
  if (ping) await botRequest<{ id: string }>(cfg, 'POST', `/channels/${channelId}/messages`, ping, { fetcher: f })
  return botRequest<{ id: string }>(cfg, 'POST', `/channels/${channelId}/messages`, messageBody(msg), { fetcher: f })
}

/**
 * Direktnachricht (auch Components V2). Klappt nur, wenn Bot und Person einen Server teilen und die Person DMs zulässt;
 * Discord antwortet sonst mit 403 (Code 50007).
 */
export async function sendDirect(cfg: BotConfig, userId: string, msg: MessageInput, f?: Fetcher) {
  const ch = await botRequest<{ id: string }>(cfg, 'POST', '/users/@me/channels', { recipient_id: userId }, { fetcher: f })
  return postMessage(cfg, ch.id, msg, f)
}

/**
 * Eigene Nachricht ersetzen. Eine alte Einbettung wird dabei zu Components V2 (content/embeds geleert). Zurück von
 * Components V2 zu Text lässt Discord nicht zu (400): dann löschen und neu senden (siehe discord-sync.ts).
 */
export function editMessage(cfg: BotConfig, channelId: string, messageId: string, msg: MessageInput, f?: Fetcher) {
  const body = messageBody(msg)
  return botRequest<{ id: string }>(cfg, 'PATCH', `/channels/${channelId}/messages/${messageId}`,
    msg.components?.length ? { content: '', embeds: [], ...body } : body, { fetcher: f })
}

export async function deleteMessage(cfg: BotConfig, channelId: string, messageId: string, f?: Fetcher) {
  try {
    await botRequest(cfg, 'DELETE', `/channels/${channelId}/messages/${messageId}`, undefined, { fetcher: f })
  }
  catch (e) {
    if (!(e instanceof DiscordHttpError && e.status === 404)) throw e
  }
}

/** Beitrag in einem Forum (oder Medien-Channel) anlegen; die Antwort ist der Thread, seine ID taugt als Channel für Folgeposts */
/** Forenbeitrag; bei Components V2 mit Ping folgt die Ping-Nachricht im Beitrag (der Beitrag muss mit der Nachricht beginnen) */
export async function startForumThread(cfg: BotConfig, forumId: string, input: { name: string, message: MessageInput, tagIds?: string[] }, f?: Fetcher) {
  const thread = await botRequest<{ id: string }>(cfg, 'POST', `/channels/${forumId}/threads`, {
    name: input.name.slice(0, 100) || 'Mission',
    message: messageBody(input.message),
    ...(input.tagIds?.length ? { applied_tags: input.tagIds.slice(0, 5) } : {}),
  }, { reason: 'EUDEF-Portal: Missions-Archiv', fetcher: f })
  const ping = pingOnlyBody(input.message)
  if (ping) await botRequest<{ id: string }>(cfg, 'POST', `/channels/${thread.id}/messages`, ping, { fetcher: f })
  return thread
}

/** Wohin ein neuer Channel in seiner Kategorie kommt */
export type ChannelPlacement = { mode: 'top' } | { mode: 'bottom' } | { mode: 'below', anchorId: string }

/**
 * Reihenfolge der Text-Channels einer Kategorie nach dem Einfügen von `channelId`: oben, unten oder unter einem Channel.
 * Liefert nur die Channels, deren Position sich ändert (Discord sortiert innerhalb der Kategorie nach Position, dann ID).
 */
export function placementPositions(channels: GuildChannel[], channelId: string, parentId: string, placement: ChannelPlacement) {
  const siblings = channels.filter(c => c.parent_id === parentId && TEXT_LIKE.has(c.type) && c.id !== channelId)
    .sort((a, b) => a.position - b.position || (BigInt(a.id) < BigInt(b.id) ? -1 : 1))
  const me = channels.find(c => c.id === channelId) ?? { id: channelId, position: Number.MAX_SAFE_INTEGER }
  let index = siblings.length
  if (placement.mode === 'top') index = 0
  if (placement.mode === 'below') {
    const at = siblings.findIndex(c => c.id === placement.anchorId)
    index = at < 0 ? 0 : at + 1
  }
  const order = [...siblings.slice(0, index), me, ...siblings.slice(index)]
  const base = siblings.length ? Math.min(...siblings.map(c => c.position)) : 0
  return order.map((c, i) => ({ id: c.id, position: base + i })).filter((p) => {
    const before = p.id === channelId ? me.position : siblings.find(c => c.id === p.id)!.position
    return before !== p.position
  })
}

/** Channel in der Kategorie einsortieren (eine Anfrage für alle verschobenen Channels) */
export async function placeChannel(cfg: BotConfig, guildId: string, channelId: string, parentId: string, placement: ChannelPlacement, f?: Fetcher) {
  if (placement.mode === 'bottom') return
  const positions = placementPositions(await guildChannels(cfg, guildId, f), channelId, parentId, placement)
  if (!positions.length) return
  await botRequest<void>(cfg, 'PATCH', `/guilds/${guildId}/channels`, positions, { reason: 'EUDEF-Portal: Missions-Channel einsortieren', fetcher: f })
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

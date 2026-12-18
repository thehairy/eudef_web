/**
 * Alle Discord-Nachrichten des Portals (Adminpanel → Discord → Nachrichten, Recht „Discord verwalten“): je Nachricht an/aus, Format
 * (normal oder Components V2), Vorlage mit Platzhaltern und bei personenbezogenen das Ziel. Gespeichert in `setting`
 * unter 'discord.messages' als { version: 2, messages }. Katalog und reine Regeln: @eudef/domain (discord-catalog.ts).
 */
import { createHash } from 'node:crypto'
import { and, asc, eq, gt, inArray, isNotNull, schema as s } from '@eudef/db'
import {
  type DcTopLevel, eventTypeLabel, type LegacySwitches, MESSAGE_CATALOG, MESSAGE_DELIVERIES, MESSAGE_FORMATS, MESSAGE_KEYS,
  type MessageConfig, type MessageConfigs, type MessageKey, type MessageMissionInput, type MessageVars, messageProblems,
  MESSAGE_PINGS, MESSAGE_MAX_DELAY_DAYS, MESSAGE_MAX_INTERVAL_MINUTES, missionMessageVars, normalizeMessageConfigs, renderMessage, resolvePing, type TemplateVars,
} from '@eudef/domain'
import { z } from 'zod'
import type { MessageInput } from './discord-bot.ts'
import { type DiscordSettingsStored, loadStoredSettings } from './discord-settings.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { missionImage } from './mission-cover.ts'
import type { Db } from './people.ts'
import { loadStatusSettings, type StatusSettings } from './status/settings.ts'

export const DISCORD_MESSAGES_KEY = 'discord.messages'

/* ------------------------------------------------------------------ Schema (Discord-Format, nur unterstützte Bausteine) */

const Url = z.string().trim().max(512)
const Media = z.object({ url: Url })
/* Ohne transform: Zod entfernt unbekannte Felder (custom_id, id …) ohnehin, und discriminatedUnion meldet so den genauen Fehler */
const LinkButton = z.object({
  type: z.literal(2),
  style: z.literal(5, { message: 'Nur Link-Knöpfe (Stil 5) gehen ohne Bot-Endpunkt.' }),
  label: z.string().max(80).optional(),
  url: Url,
  emoji: z.object({ name: z.string().max(64) }).optional(),
})
const Text = z.object({ type: z.literal(10), content: z.string().max(4000) })
const Thumbnail = z.object({ type: z.literal(11), media: Media, description: z.string().max(1024).optional() })
const Section = z.object({ type: z.literal(9), components: z.array(Text).min(1).max(3), accessory: z.discriminatedUnion('type', [Thumbnail, LinkButton]) })
const Gallery = z.object({ type: z.literal(12), items: z.array(z.object({ media: Media, description: z.string().max(1024).optional() })).min(1).max(10) })
const Separator = z.object({ type: z.literal(14), divider: z.boolean().optional(), spacing: z.union([z.literal(1), z.literal(2)]).optional() })
const ActionRow = z.object({ type: z.literal(1), components: z.array(LinkButton).min(1).max(5) })
const CHILD_TYPES = 'Text (10), Abschnitt (9), Galerie (12), Trenner (14), Knopfzeile (1)'
const Child = z.discriminatedUnion('type', [Text, Section, Gallery, Separator, ActionRow], { message: `Nicht unterstützter Baustein. Erlaubt: ${CHILD_TYPES}.` })
const Container = z.object({ type: z.literal(17), accent_color: z.number().int().min(0).max(0xFFFFFF).nullable().optional(), components: z.array(Child).max(40) })

export const MessageComponents = z.array(z.discriminatedUnion('type', [Container, Text, Section, Gallery, Separator, ActionRow], { message: `Nicht unterstützter Baustein. Erlaubt: Container (17), ${CHILD_TYPES}.` })).max(40)
  .superRefine((list, ctx) => {
    for (const p of messageProblems(list as DcTopLevel[]).filter(x => !x.startsWith('Die Nachricht ist leer'))) ctx.addIssue({ code: 'custom', message: p })
  })

const Snowflake = z.string().trim().regex(/^(\d{5,32})?$/, 'Discord-IDs bestehen nur aus Ziffern')
const EmbedInput = z.object({
  title: z.string().max(256),
  description: z.string().max(4096),
  url: Url,
  color: z.number().int().min(0).max(0xFFFFFF).nullable(),
  image: Url,
  footer: z.string().max(512),
})
const ConfigInput = z.object({
  enabled: z.boolean(),
  format: z.enum(MESSAGE_FORMATS),
  text: z.string().max(4000),
  embed: EmbedInput.nullable(),
  components: MessageComponents,
  delivery: z.enum(MESSAGE_DELIVERIES),
  channelId: Snowflake,
  ping: z.enum(MESSAGE_PINGS),
  pingRoleId: Snowflake,
  delayDays: z.number().int().min(0).max(MESSAGE_MAX_DELAY_DAYS),
  intervalMinutes: z.number().int().min(0).max(MESSAGE_MAX_INTERVAL_MINUTES),
  split: z.boolean().default(false),
})
export const MessagesInput = z.object({
  messages: z.object(Object.fromEntries(MESSAGE_KEYS.map(k => [k, ConfigInput])) as Record<MessageKey, typeof ConfigInput>),
})
export type MessagesInput = z.infer<typeof MessagesInput>

/* ------------------------------------------------------------------ Laden und Speichern */

/** Schalter der Nachrichten aus den Einstellungen von vor dem Reiter „Nachrichten“ (gelten, bis er gespeichert wird) */
function legacySwitches(d: DiscordSettingsStored, st: StatusSettings): LegacySwitches {
  return {
    'mission.signup': d.missions.signupOpen,
    'mission.uptier': d.missions.uptier,
    'mission.uptier2': d.missions.uptier,
    'mission.serverOpen': d.missions.serverOpen,
    'mission.bingo': d.bingo.enabled,
    'person.personnel': d.personnel.enabled,
    'portal.changelog': d.changelog.enabled,
    'portal.statusStart': st.discord.enabled,
    'portal.statusEnd': st.discord.enabled && st.discord.recovery,
  }
}

export async function loadMessageConfigs(db: Db): Promise<MessageConfigs> {
  const [[row], d, st] = await Promise.all([
    db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, DISCORD_MESSAGES_KEY)).limit(1),
    loadStoredSettings(db),
    loadStatusSettings(db),
  ])
  return normalizeMessageConfigs(row?.value, legacySwitches(d, st))
}

/** Eine Nachricht; `null`, wenn sie ausgeschaltet ist */
export async function messageConfig(db: Db, key: MessageKey): Promise<MessageConfig | null> {
  const c = (await loadMessageConfigs(db))[key]
  return c.enabled ? c : null
}

export async function saveMessageConfigs(db: Db, actor: Actor, input: MessagesInput) {
  for (const def of MESSAGE_CATALOG) {
    const c = input.messages[def.key]
    if (!c.enabled) continue
    // Eigener Text (z. B. 2nd UP) zählt nur mit gesetztem Haken
    if (def.splitOf && !input.messages[def.splitOf].split) continue
    const empty = c.format === 'v2' ? !c.components.length : !c.text.trim() && !(c.embed && (c.embed.title.trim() || c.embed.description.trim()))
    if (empty) throw new ServiceError(`„${def.label}“ ist eingeschaltet, aber leer.`, 400)
    if (c.ping === 'role' && !c.pingRoleId) throw new ServiceError(`„${def.label}“: Bitte die Rolle für den Ping wählen.`, 400)
    if (def.personal && c.delivery === 'channel' && !c.channelId && !def.channelFallback) throw new ServiceError(`„${def.label}“: Bitte einen Channel wählen oder Direktnachricht einstellen.`, 400)
  }
  const prev = await loadMessageConfigs(db)
  const value = { version: 2, messages: normalizeMessageConfigs({ messages: input.messages }) }
  await db.insert(s.setting).values({ key: DISCORD_MESSAGES_KEY, value, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
  const changed = MESSAGE_KEYS.filter(k => JSON.stringify(prev[k]) !== JSON.stringify(value.messages[k]))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'discord.messages', entity: 'setting', entityId: DISCORD_MESSAGES_KEY, data: { changed } })
  return value.messages
}

/** Alle Nachrichten zurück zum Standard (Schalter wieder aus den alten Einstellungen) */
export async function resetMessageConfigs(db: Db, actor: Actor) {
  await db.delete(s.setting).where(eq(s.setting.key, DISCORD_MESSAGES_KEY))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'discord.messages.reset', entity: 'setting', entityId: DISCORD_MESSAGES_KEY, data: {} })
  return loadMessageConfigs(db)
}

/* ------------------------------------------------------------------ Nachricht bauen und zustellen */

/**
 * Gefüllte Nachricht im Format für discord-bot.ts. Ping nach der Nachricht (ping): `pingRoleId` ist die Ping-Rolle aus
 * den Einstellungen für „Wie in den Einstellungen“; `dm` = Direktnachricht, nie ein Ping.
 */
export function buildMessage(c: MessageConfig, vars: TemplateVars, extra: { pingRoleId?: string, mentionUserIds?: string[], autoColor?: number, dm?: boolean } = {}): MessageInput {
  const ping = extra.dm ? {} : resolvePing(c, extra.pingRoleId)
  // {ping}: der Ping an der Stelle des Platzhalters statt vorne (im Text pingt er dort; in V2 nur zur Anzeige)
  const pingText = ping.everyone ? '@everyone' : ping.roleId ? `<@&${ping.roleId}>` : ''
  const r = renderMessage(c, { ...vars, ping: pingText }, { autoColor: extra.autoColor })
  const pingInline = !!pingText && c.format === 'text' && c.text.includes('{ping}')
  // Erwähnungen, die in der Vorlage selbst stehen (vom Admin geschrieben), dürfen pingen; eingesetzte Werte nicht
  const own = extra.dm ? null : templateMentions(c)
  const users = [...new Set([...(extra.mentionUserIds ?? []), ...(own?.users ?? [])])]
  return {
    ...(own?.roles.length ? { mentionRoleIds: own.roles } : {}),
    ...(own?.everyone ? { mentionEveryone: true } : {}),
    ...(r.components ? { components: r.components } : {}),
    ...(r.content ? { content: r.content } : {}),
    ...(r.embeds ? { embeds: r.embeds } : {}),
    ...(ping.everyone ? { pingEveryone: true } : {}),
    ...(ping.roleId ? { pingRoleId: ping.roleId } : {}),
    ...(pingInline ? { pingInline: true } : {}),
    ...(users.length ? { mentionUserIds: users } : {}),
  }
}

/** Ping-Rolle aus den Einstellungen für „Wie in den Einstellungen“ (leer, wo es keine gibt) */
export async function settingsPingRole(db: Db, key: MessageKey): Promise<string> {
  const d = await loadStoredSettings(db)
  if (key.startsWith('mission.')) return key === 'mission.bingo' ? d.bingo.pingRoleId : d.missions.pingRoleId
  if (key === 'person.personnel') return d.personnel.pingRoleId
  if (key === 'portal.changelog') return d.changelog.pingRoleId
  if (key === 'portal.statusStart') return (await loadStatusSettings(db)).discord.pingRoleId
  return ''
}

/** Texte einer Vorlage, die Discord anzeigt (Text bzw. Textbausteine der Components V2; Einbettungen pingen nie) */
function templateTexts(c: MessageConfig): string[] {
  if (c.format === 'text') return [c.text]
  const out: string[] = []
  const walk = (x: DcTopLevel | { type: number, content?: string, components?: unknown[] }) => {
    if (x.type === 10 && 'content' in x && typeof x.content === 'string') out.push(x.content)
    if ('components' in x && Array.isArray(x.components)) for (const y of x.components) walk(y as DcTopLevel)
  }
  c.components.forEach(walk)
  return out
}

/** In der Vorlage geschriebene Erwähnungen: <@&Rolle>, <@Person>, @everyone/@here */
export function templateMentions(c: MessageConfig): { roles: string[], users: string[], everyone: boolean } {
  const text = templateTexts(c).join('\n')
  return {
    roles: [...new Set([...text.matchAll(/<@&(\d{5,32})>/g)].map(m => m[1]!))],
    users: [...new Set([...text.matchAll(/<@!?(\d{5,32})>/g)].map(m => m[1]!))],
    everyone: /@(everyone|here)\b/.test(text),
  }
}

/** Nachricht mit Inhalt? (Leere Nachrichten lehnt Discord ab) */
export function hasContent(m: MessageInput): boolean {
  return Boolean(m.components?.length || m.content?.trim() || m.embeds?.length)
}

/** Bestätigt verknüpftes Discord-Konto eines Mitglieds */
export async function discordIdOfMember(db: Db, memberId: number): Promise<string | null> {
  const [row] = await db.select({ id: s.externalIdentity.externalId }).from(s.externalIdentity)
    .where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'discord'), isNotNull(s.externalIdentity.confirmedAt))).limit(1)
  return row?.id ?? null
}

export interface PersonalTarget {
  /** Discord-Konto der Person; ohne Konto keine Direktnachricht (und ohne `announce` auch keine im Channel) */
  discordId: string | null
  /** Für das Ziel „Missions-Channel“ */
  missionId?: number
  /** Ziel „Channel“ ohne eigenen Channel in der Nachricht (MessageDef.channelFallback) */
  fallbackChannelId?: string
  /** Ankündigung: im Channel auch ohne Discord-Konto (dann ohne Erwähnung); ohne Channel nicht als Direktnachricht */
  announce?: boolean
}

/**
 * Personenbezogene Nachricht über die Outbox zustellen: als Direktnachricht, in den eingestellten Channel oder in den
 * Missions-Channel, beide mit Erwähnung ({erwaehnung}). Fehlt der Missions-Channel, geht sie als Direktnachricht.
 * Ausgeschaltet oder ohne Discord-Konto: nichts. Rückgabe: ob etwas in die Outbox kam.
 */
export async function sendPersonal(db: Db, key: MessageKey, to: PersonalTarget, vars: TemplateVars, now = new Date(), cfg?: MessageConfig | null): Promise<boolean> {
  const c = cfg === undefined ? await messageConfig(db, key) : cfg
  if (!c || (!to.discordId && !(to.announce && c.delivery === 'channel'))) return false
  let channelId: string | null = null
  if (c.delivery === 'channel') channelId = c.channelId || to.fallbackChannelId || null
  if (c.delivery === 'mission' && to.missionId) {
    const [d] = await db.select({ channelId: s.discordMission.channelId, archivedAt: s.discordMission.archivedAt }).from(s.discordMission).where(eq(s.discordMission.missionId, to.missionId))
    if (d?.channelId && !d.archivedAt) channelId = d.channelId
  }
  if (channelId) {
    const message = buildMessage(c, { ...vars, erwaehnung: to.discordId ? `<@${to.discordId}>` : '' }, { mentionUserIds: to.discordId ? [to.discordId] : [] })
    if (!hasContent(message)) return false
    // Wie enqueuePost (outbox.ts), ohne Import im Kreis
    await db.insert(s.outbox).values({ kind: 'discord.post', payload: { target: 'channel', channelId, message } as unknown as Record<string, unknown>, runAfter: now, createdAt: now })
    return true
  }
  if (!to.discordId || (to.announce && c.delivery === 'channel')) return false
  const message = buildMessage(c, { ...vars, erwaehnung: '' }, { dm: true })
  if (!hasContent(message)) return false
  await db.insert(s.outbox).values({ kind: 'discord.dm', payload: { discordId: to.discordId, message } as unknown as Record<string, unknown>, runAfter: now, createdAt: now })
  return true
}

/* ------------------------------------------------------------------ Werte aus der Datenbank */

/** Mission mit Kartenname aus dem Katalog (sonst Freitext) und Kartenbild */
export const missionMessageColumns = {
  id: s.mission.id,
  eventNo: s.mission.eventNo,
  title: s.mission.title,
  type: s.mission.type,
  status: s.mission.status,
  startsAt: s.mission.startsAt,
  endsAt: s.mission.endsAt,
  mapName: s.mission.mapName,
  catalogMap: s.catalogMap.name,
  mapImage: s.catalogMap.image,
  coverUploadId: s.mission.coverUploadId,
  modsetVersion: s.mission.modsetVersion,
  signupOpensAt: s.mission.signupOpensAt,
  announceNote: s.mission.announceNote,
  reminderNote: s.mission.reminderNote,
  reminder2Note: s.mission.reminder2Note,
}

export interface MissionMessageRow {
  id: number
  eventNo: number | null
  title: string
  type: string
  status: string
  startsAt: Date
  endsAt: Date
  mapName: string
  catalogMap: string | null
  mapImage: string | null
  /** Eigenes Missionsbild (WUN-44), ersetzt im Platzhalter {karte_bild} das Kartenbild */
  coverUploadId?: number | null
  modsetVersion: string
  signupOpensAt: Date | null
  announceNote: string
  reminderNote: string
  reminder2Note: string
}

export function messageInput(m: MissionMessageRow, ups: { stage: number, at: Date }[], withStatus = false): MessageMissionInput {
  return {
    id: m.id,
    eventNo: m.eventNo,
    title: m.title,
    typeLabel: eventTypeLabel(m.type as never),
    startsAt: m.startsAt,
    endsAt: m.endsAt,
    mapName: m.catalogMap ?? m.mapName,
    mapImageUrl: missionImage(m.id, m.coverUploadId, m.mapImage) ?? '',
    modsetVersion: m.modsetVersion,
    signupOpensAt: m.signupOpensAt,
    ups,
    announceNote: m.announceNote,
    reminderNote: m.reminderNote,
    reminder2Note: m.reminder2Note,
    ...(withStatus ? { status: m.status } : {}),
  }
}

export async function loadMissionMessageRows(db: Db, ids: number[]) {
  if (!ids.length) return new Map<number, MissionMessageRow>()
  const rows = await db.select(missionMessageColumns).from(s.mission).leftJoin(s.catalogMap, eq(s.catalogMap.id, s.mission.mapId))
    .where(inArray(s.mission.id, ids))
  return new Map(rows.map(r => [r.id, r as MissionMessageRow]))
}

/**
 * Adresse des Portals für Links in Nachrichten, die tief im Code entstehen (Slot-Änderungen, Server offen): wie
 * runtimeConfig.public.siteUrl aus NUXT_PUBLIC_SITE_URL; leer = Zeilen mit {link} fallen weg.
 */
export function siteUrlFromEnv(): string {
  return (process.env.NUXT_PUBLIC_SITE_URL ?? '').trim()
}

/** Platzhalter einer Mission (Titel, Termin, Karte, Link …) */
export async function missionVarsOf(db: Db, missionId: number, siteUrl = siteUrlFromEnv()): Promise<MessageVars> {
  const row = (await loadMissionMessageRows(db, [missionId])).get(missionId)
  if (!row) return {}
  const ups = await db.select({ stage: s.missionUptier.stage, at: s.missionUptier.at }).from(s.missionUptier).where(eq(s.missionUptier.missionId, missionId))
  return missionMessageVars(messageInput(row, ups), siteUrl)
}

export function hashMessage(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

/**
 * Beispielwerte für Vorschau und Testnachricht: die nächste veröffentlichte Mission, sonst eine erfundene.
 * `status` zeigt das Archiv wie nach dem AAR.
 */
export async function sampleVars(db: Db, siteUrl: string, now = new Date()): Promise<{ vars: MessageVars, source: string }> {
  const [next] = await db.select({ id: s.mission.id }).from(s.mission)
    .where(and(eq(s.mission.status, 'published'), gt(s.mission.endsAt, now))).orderBy(asc(s.mission.startsAt)).limit(1)
  if (next) {
    const row = (await loadMissionMessageRows(db, [next.id])).get(next.id)!
    const ups = await db.select({ stage: s.missionUptier.stage, at: s.missionUptier.at }).from(s.missionUptier).where(eq(s.missionUptier.missionId, next.id))
    return { vars: missionMessageVars({ ...messageInput(row, ups), status: 'ended' }, siteUrl), source: row.title }
  }
  const start = new Date(now.getTime() + 3 * 86_400_000)
  start.setUTCHours(18, 0, 0, 0)
  return {
    vars: missionMessageVars({
      id: 0,
      eventNo: 42,
      title: 'Unternehmen Beispiel',
      typeLabel: eventTypeLabel('main_event' as never),
      startsAt: start,
      endsAt: new Date(start.getTime() + 3 * 3_600_000),
      mapName: 'Altis',
      mapImageUrl: '',
      modsetVersion: 'v1.0.0',
      signupOpensAt: new Date(start.getTime() - 2 * 86_400_000),
      ups: [{ stage: 1, at: new Date(start.getTime() - 86_400_000) }, { stage: 2, at: new Date(start.getTime() - 43_200_000) }],
      status: 'ended',
    }, siteUrl || 'https://portal.example'),
    source: 'Beispiel (keine veröffentlichte Mission)',
  }
}

/** Eingabe prüfen und den ersten Fehler verständlich melden (statt „Validation Error“), mit Fundstelle */
export function parseMessageInput<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const r = schema.safeParse(body)
  if (r.success) return r.data
  const issue = r.error.issues[0]!
  const KIND: Record<string, string> = Object.fromEntries(MESSAGE_CATALOG.map(d => [d.key, d.label]))
  const FIELD: Record<string, string> = { embed: 'Einbettung', text: 'Text', channelId: 'Channel' }
  const parts = issue.path.filter(x => x !== 'components' && x !== 'messages')
    .map(x => (typeof x === 'number' ? `Baustein ${x + 1}` : KIND[String(x)] ?? FIELD[String(x)] ?? String(x)))
  const where = parts.length ? ` (${parts.join(' › ')})` : ''
  throw new ServiceError(`${issue.message}${where}`, 400)
}

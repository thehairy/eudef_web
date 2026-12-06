/**
 * Selbst gestaltete Missions-Nachrichten für Discord (Adminpanel → Discord → Nachrichten, nur Superuser):
 * Vorlagen im Components-V2-Format mit Platzhaltern, gespeichert in `setting` unter 'discord.messages'.
 * Die reinen Regeln (Platzhalter, Grenzen) stehen in @eudef/domain (discord-message.ts).
 */
import { createHash } from 'node:crypto'
import { and, asc, eq, gt, inArray, schema as s } from '@eudef/db'
import {
  DEFAULT_MESSAGE_TEMPLATES, type DcTopLevel, type DiscordMessageTemplates, eventTypeLabel, type MessageMissionInput,
  type MessageVars, messageProblems, missionMessageVars, renderMessageComponents,
} from '@eudef/domain'
import { z } from 'zod'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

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

export const MessageTemplatesInput = z.object({ mission: MessageComponents, archive: MessageComponents })

/* ------------------------------------------------------------------ Laden und Speichern */

/** Gespeicherte Vorlagen; fehlt eine oder ist sie kaputt, gilt der Standard */
export function normalizeTemplates(value: unknown): DiscordMessageTemplates {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const one = (k: keyof DiscordMessageTemplates) => {
    const r = MessageComponents.safeParse(v[k])
    return r.success && r.data.length ? (r.data as DcTopLevel[]) : DEFAULT_MESSAGE_TEMPLATES[k]
  }
  return { mission: one('mission'), archive: one('archive') }
}

export async function loadMessageTemplates(db: Db): Promise<DiscordMessageTemplates> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, DISCORD_MESSAGES_KEY)).limit(1)
  return normalizeTemplates(row?.value)
}

export async function saveMessageTemplates(db: Db, actor: Actor, input: z.infer<typeof MessageTemplatesInput>) {
  for (const k of ['mission', 'archive'] as const) {
    if (!input[k].length) throw new ServiceError(`Die Vorlage „${k === 'mission' ? 'Missions-Channel' : 'Archiv'}“ ist leer.`, 400)
  }
  const value = { mission: input.mission, archive: input.archive }
  await db.insert(s.setting).values({ key: DISCORD_MESSAGES_KEY, value, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'discord.messages', entity: 'setting', entityId: DISCORD_MESSAGES_KEY, data: {} })
  return value
}

/** Zurück zum Standard */
export async function resetMessageTemplates(db: Db, actor: Actor) {
  await db.delete(s.setting).where(eq(s.setting.key, DISCORD_MESSAGES_KEY))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'discord.messages.reset', entity: 'setting', entityId: DISCORD_MESSAGES_KEY, data: {} })
  return DEFAULT_MESSAGE_TEMPLATES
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
  modsetVersion: s.mission.modsetVersion,
  signupOpensAt: s.mission.signupOpensAt,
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
  modsetVersion: string
  signupOpensAt: Date | null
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
    mapImageUrl: m.mapImage ?? '',
    modsetVersion: m.modsetVersion,
    signupOpensAt: m.signupOpensAt,
    ups,
    ...(withStatus ? { status: m.status } : {}),
  }
}

export async function loadMissionMessageRows(db: Db, ids: number[]) {
  if (!ids.length) return new Map<number, MissionMessageRow>()
  const rows = await db.select(missionMessageColumns).from(s.mission).leftJoin(s.catalogMap, eq(s.catalogMap.id, s.mission.mapId))
    .where(inArray(s.mission.id, ids))
  return new Map(rows.map(r => [r.id, r as MissionMessageRow]))
}

export function renderFor(template: readonly DcTopLevel[], vars: MessageVars): DcTopLevel[] {
  return renderMessageComponents(template, vars)
}

export function hashMessage(components: DcTopLevel[]): string {
  return createHash('sha256').update(JSON.stringify(components)).digest('hex')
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
  const KIND: Record<string, string> = { mission: 'Missions-Channel', archive: 'Archiv' }
  const parts = issue.path.filter(x => x !== 'components').map(x => (typeof x === 'number' ? `Baustein ${x + 1}` : KIND[String(x)] ?? String(x)))
  const where = parts.length ? ` (${parts.join(' › ')})` : ''
  throw new ServiceError(`${issue.message}${where}`, 400)
}

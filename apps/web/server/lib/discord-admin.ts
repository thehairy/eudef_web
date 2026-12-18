/**
 * 06.8 Discord (Recht „Discord verwalten“): Daten für die Seite, Zuordnungen Rang/Laufbahn/Dienstposten/OE → Discord-Rolle,
 * Verbindungstest mit Rollen- und Channel-Liste vom Server.
 */
import { asc, desc, eq, inArray, schema as s } from '@eudef/db'
import { z } from 'zod'
import { CHANNEL_ANNOUNCEMENT, CHANNEL_CATEGORY, CHANNEL_TEXT, botUser, isForum, guildChannels, guildInfo, guildRoles, type Fetcher } from './discord-bot.ts'
import type { DiscordRuntime } from './discord-settings.ts'
import { botConfigOf } from './discord-sync.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

/** Auswahllisten für die Zuordnung */
export async function mappingSources(db: Db) {
  const [ranks, careers, posts, units] = await Promise.all([
    db.select({ id: s.rank.id, name: s.rank.name, track: s.rankTrack.name }).from(s.rank).innerJoin(s.rankTrack, eq(s.rankTrack.id, s.rank.trackId)).orderBy(asc(s.rankTrack.sort), asc(s.rank.sort)),
    db.select({ id: s.career.id, name: s.career.name }).from(s.career).orderBy(asc(s.career.sort)),
    db.select({ id: s.post.id, name: s.post.name }).from(s.post).orderBy(asc(s.post.name)),
    db.select({ id: s.orgUnit.id, name: s.orgUnit.name }).from(s.orgUnit).orderBy(asc(s.orgUnit.sort)),
  ])
  return { ranks, careers, posts, orgUnits: units }
}

export async function discordMappings(db: Db) {
  const rows = await db.select().from(s.roleMapping).where(eq(s.roleMapping.target, 'discord')).orderBy(asc(s.roleMapping.id))
  return rows.map(r => ({ id: r.id, externalId: r.externalId, rankId: r.rankId, careerId: r.careerId, postId: r.postId, orgUnitId: r.orgUnitId, isMemberRole: Boolean(r.isMemberRole) }))
}

export const MappingAction = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('add'),
    externalId: z.string().trim().regex(/^\d{5,32}$/, 'Rollen-ID besteht nur aus Ziffern'),
    source: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('rank'), id: z.number().int().positive() }),
      z.object({ kind: z.literal('career'), id: z.number().int().positive() }),
      z.object({ kind: z.literal('post'), id: z.number().int().positive() }),
      z.object({ kind: z.literal('orgUnit'), id: z.number().int().positive() }),
      z.object({ kind: z.literal('member') }),
    ]),
  }),
  z.object({ op: z.literal('remove'), id: z.number().int().positive() }),
])
export type MappingAction = z.infer<typeof MappingAction>

export async function applyMapping(db: Db, actor: Actor, a: MappingAction) {
  if (a.op === 'remove') {
    const [res] = await db.delete(s.roleMapping).where(eq(s.roleMapping.id, a.id))
    if (!res.affectedRows) throw new ServiceError('Zuordnung nicht gefunden.', 404)
    await db.insert(s.auditLog).values({ actorId: actor.id, action: 'discord.mapping.remove', entity: 'role_mapping', entityId: String(a.id), data: {} })
    return { id: a.id }
  }
  const src = a.source
  const values = {
    target: 'discord' as const,
    externalId: a.externalId,
    rankId: src.kind === 'rank' ? src.id : null,
    careerId: src.kind === 'career' ? src.id : null,
    postId: src.kind === 'post' ? src.id : null,
    orgUnitId: src.kind === 'orgUnit' ? src.id : null,
    isMemberRole: src.kind === 'member',
  }
  const existing = await discordMappings(db)
  if (existing.some(m => m.externalId === values.externalId && m.rankId === values.rankId && m.careerId === values.careerId && m.postId === values.postId && m.orgUnitId === values.orgUnitId && m.isMemberRole === values.isMemberRole)) {
    throw new ServiceError('Diese Zuordnung gibt es schon.', 409)
  }
  try {
    const [res] = await db.insert(s.roleMapping).values(values)
    await db.insert(s.auditLog).values({ actorId: actor.id, action: 'discord.mapping.add', entity: 'role_mapping', entityId: String(res.insertId), data: { externalId: a.externalId, kind: src.kind } })
    return { id: res.insertId }
  }
  catch (e) {
    if (/foreign key/i.test(String((e as { cause?: Error }).cause?.message ?? (e as Error).message))) throw new ServiceError('Rang, Laufbahn, Dienstposten oder OE gibt es nicht.', 400)
    throw e
  }
}

/**
 * Verbindung prüfen und Rollen/Channels des Servers für die Auswahllisten holen.
 * `override`: noch nicht gespeicherte Werte aus dem Formular (Server-ID, Bot-Token), damit „Verbindung testen“
 * genau den Server lädt, der gerade im Feld steht.
 */
export async function inspectGuild(rt: DiscordRuntime, f?: Fetcher, override: { guildId?: string, botToken?: string } = {}) {
  const botToken = override.botToken?.trim() || rt.config.botToken
  const guildId = override.guildId?.trim() || rt.config.guildId
  if (!botToken) throw new ServiceError('Kein Bot-Token eingetragen.', 409)
  if (!guildId) throw new ServiceError('Keine Server-ID eingetragen.', 409)
  const cfg = { ...botConfigOf(rt), botToken }
  try {
    const [bot, guild, roles, channels] = await Promise.all([botUser(cfg, f), guildInfo(cfg, guildId, f), guildRoles(cfg, guildId, f), guildChannels(cfg, guildId, f)])
    const categoryName = (id: string | null) => channels.find(p => p.id === id)?.name ?? null
    const categoryPos = (id: string | null) => channels.find(p => p.id === id)?.position ?? -1
    // Reihenfolge wie in Discord: Kategorie, dann Position in der Kategorie
    const sorted = [...channels].sort((a, b) => categoryPos(a.parent_id) - categoryPos(b.parent_id) || a.position - b.position)
    return {
      bot: { id: bot.id, name: bot.username },
      guild: { id: guild.id, name: guild.name },
      roles: roles.filter(r => !r.managed && r.id !== guild.id).sort((a, b) => b.position - a.position).map(r => ({ id: r.id, name: r.name, color: r.color ? `#${r.color.toString(16).padStart(6, '0')}` : null })),
      categories: channels.filter(c => c.type === CHANNEL_CATEGORY).sort((a, b) => a.position - b.position).map(c => ({ id: c.id, name: c.name })),
      channels: sorted.filter(c => c.type === CHANNEL_TEXT || c.type === CHANNEL_ANNOUNCEMENT)
        .map(c => ({ id: c.id, name: c.name, category: categoryName(c.parent_id), parentId: c.parent_id })),
      /** Foren (auch Medien-Channels) für das Archiv, mit ihren Tags */
      forums: sorted.filter(c => isForum(c.type))
        .map(c => ({ id: c.id, name: c.name, category: categoryName(c.parent_id), parentId: c.parent_id, tags: (c.available_tags ?? []).map(t => ({ id: t.id, name: t.name })) })),
    }
  }
  catch (e) {
    throw new ServiceError(`Discord: ${(e as Error).message}`, 502)
  }
}

/** Letzte Fehler und offene Aufträge der Outbox und der Discord-Jobs, damit man im Panel sieht, ob etwas hakt */
export async function discordHealth(db: Db) {
  const jobs = await db.select().from(s.jobRun).where(inArray(s.jobRun.name, ['discord:outbox', 'discord:roles', 'discord:missions']))
  const failed = await db.select({ id: s.outbox.id, kind: s.outbox.kind, lastError: s.outbox.lastError, at: s.outbox.processedAt })
    .from(s.outbox).where(eq(s.outbox.status, 'failed')).orderBy(desc(s.outbox.id)).limit(5)
  const pending = await db.select({ id: s.outbox.id }).from(s.outbox).where(eq(s.outbox.status, 'pending'))
  return {
    jobs: jobs.map(j => ({ name: j.name, lastOk: j.lastOkAt?.toISOString() ?? null, lastError: j.lastError })),
    failed: failed.filter(x => x.kind.startsWith('discord.')).map(x => ({ kind: x.kind, error: x.lastError, at: x.at?.toISOString() ?? null })),
    pending: pending.length,
  }
}

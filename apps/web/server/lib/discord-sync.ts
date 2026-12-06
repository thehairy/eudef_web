/**
 * Discord-Sync im Minutentakt (Jobs `discord:roles` und `discord:missions`, siehe jobs.ts), ohne Event-Hooks:
 * Der Soll-Zustand kommt bei jedem Takt aus der Datenbank (Reconcile), wie beim TeamSpeak-Sync (role-sync.ts).
 *
 * - Rollen: Rang, Laufbahn, Dienstposten, OE und „alle Mitglieder“ → Discord-Rollen laut `role_mapping` (target 'discord').
 *   Nur verknüpfte Konten (external_identity) werden angefasst, nur verwaltete Rollen gesetzt oder entfernt.
 * - Missionen: veröffentlichte Mission → eigener Text-Channel; „Anmeldung offen“, 1st/2nd UP zum Zeitpunkt;
 *   nach dem Ende (AAR, Absage oder 24 h nach Ende) Zusammenfassung in den Archiv-Channel (falls gesetzt), Channel löschen.
 *   Mit veröffentlichtem AAR kommt die Abschlussstatistik dazu (discord-stats.ts), bei spätem AAR als eigener Post.
 * - Posts auf Knopfdruck (Changelog, „Server offen“) und die Personalankündigung gehen über die Outbox (outbox.ts).
 */
import { and, eq, gt, inArray, isNotNull, isNull, lte, or, schema as s } from '@eudef/db'
import { eventTypeLabel } from '@eudef/domain'
import type { DiscordRuntime } from './discord-settings.ts'
import {
  addMemberRole, type BotConfig, channelName, createTextChannel, deleteChannel, DiscordRateLimited, discordTime, type Embed, type Fetcher,
  guildMembers, postMessage, removeMemberRole,
} from './discord-bot.ts'
import { loadMissionStats, statsEmbed } from './discord-stats.ts'
import type { Db } from './people.ts'
import { desiredExternalIds, diffRoles, loadMappings, managedExternalIds } from './role-sync.ts'

const HOUR = 3_600_000
/** Höchstens so viele Rollenänderungen je Takt; der Rest folgt beim nächsten (Ratenlimit, Schutz vor Fehlkonfiguration) */
export const MAX_ROLE_CHANGES_PER_RUN = 60
/** UPs, die länger als das her sind (z. B. nach einer Pause des Bots), werden nicht mehr gepostet */
const UP_LATE_MS = 2 * HOUR
/** Spätestens so lange nach dem Ende wird der Missions-Channel abgeschlossen (gelöscht), auch ohne AAR */
export const ARCHIVE_AFTER_MS = 24 * HOUR
/** Kommt der AAR erst nach dem Abschluss, wird die Abschlussstatistik bis so lange nach Veröffentlichung nachgereicht */
export const LATE_STATS_MS = 7 * 24 * HOUR
/** „Server offen“ höchstens alle 5 Minuten */
export const SERVER_OPEN_COOLDOWN_MS = 5 * 60_000

export const EUDEF_COLOR = 0x8DB8E8

export function botConfigOf(rt: DiscordRuntime): BotConfig {
  return { apiBase: rt.config.apiBase, botToken: rt.config.botToken }
}

/* ------------------------------------------------------------------ Rollen */

export interface RoleChange {
  discordId: string
  memberId: number
  callsign: string
  add: string[]
  remove: string[]
}

export interface RoleSyncResult {
  /** Geplante (dryRun) bzw. ausgeführte Änderungen */
  changes: RoleChange[]
  applied: number
  /** Verknüpfte Konten, die nicht (mehr) auf dem Server sind */
  notOnServer: number
  errors: string[]
  /** Mehr Änderungen als erlaubt: Rest folgt beim nächsten Takt */
  truncated: boolean
}

/** Verknüpfte und von der Person bestätigte Discord-Konten: Discord-ID → Mitglied */
async function linkedAccounts(db: Db) {
  return db.select({ discordId: s.externalIdentity.externalId, memberId: s.member.id, callsign: s.member.callsign })
    .from(s.externalIdentity).innerJoin(s.member, eq(s.member.id, s.externalIdentity.memberId))
    .where(and(eq(s.externalIdentity.provider, 'discord'), isNotNull(s.externalIdentity.confirmedAt)))
}

/**
 * Rollen abgleichen. `dryRun` liest nur und liefert, was sich ändern würde (Vorschau im Adminpanel).
 * Ohne Zuordnung und ohne früher gesetzte Rollen passiert nichts.
 */
export async function syncDiscordRoles(db: Db, rt: DiscordRuntime, opts: { dryRun?: boolean, fetcher?: Fetcher } = {}): Promise<RoleSyncResult> {
  const result: RoleSyncResult = { changes: [], applied: 0, notOnServer: 0, errors: [], truncated: false }
  const guildId = rt.config.guildId
  if (!guildId) {
    result.errors.push('Keine Server-ID eingetragen.')
    return result
  }
  const mappings = await loadMappings(db, 'discord')
  const managed = managedExternalIds(mappings)
  const states = new Map((await db.select().from(s.discordRoleState)).map(r => [r.discordId, r.roles]))
  if (!managed.size && !states.size) return result

  const cfg = botConfigOf(rt)
  const links = await linkedAccounts(db)
  const desired = await desiredExternalIds(db, 'discord', links.map(l => l.memberId))
  const onServer = new Map((await guildMembers(cfg, guildId, opts.fetcher)).filter(m => m.user?.id).map(m => [m.user!.id, m.roles]))

  for (const link of links) {
    const current = onServer.get(link.discordId)
    if (!current) {
      result.notOnServer++
      continue
    }
    const want = desired.get(link.memberId) ?? new Set<string>()
    const prev = states.get(link.discordId) ?? []
    const diff = diffRoles(current, want, managed, prev)
    const wantList = [...want].sort()
    const stateChanged = JSON.stringify([...prev].sort()) !== JSON.stringify(wantList)
    if (diff.add.length || diff.remove.length) result.changes.push({ discordId: link.discordId, memberId: link.memberId, callsign: link.callsign, ...diff })
    if (opts.dryRun) continue
    if (!diff.add.length && !diff.remove.length) {
      if (stateChanged) await saveState(db, link.discordId, wantList)
      continue
    }
    if (result.applied + diff.add.length + diff.remove.length > MAX_ROLE_CHANGES_PER_RUN) {
      result.truncated = true
      break
    }
    let ok = true
    for (const [op, roles] of [['add', diff.add], ['remove', diff.remove]] as const) {
      for (const roleId of roles) {
        try {
          if (op === 'add') await addMemberRole(cfg, guildId, link.discordId, roleId, `EUDEF-Portal: ${link.callsign}`, opts.fetcher)
          else await removeMemberRole(cfg, guildId, link.discordId, roleId, `EUDEF-Portal: ${link.callsign}`, opts.fetcher)
          result.applied++
        }
        catch (e) {
          if (e instanceof DiscordRateLimited) throw e
          ok = false
          result.errors.push(`${link.callsign}: Rolle ${roleId} ${op === 'add' ? 'nicht vergeben' : 'nicht entzogen'} (${(e as Error).message})`)
        }
      }
    }
    // Nur nach vollem Erfolg merken, sonst versucht der nächste Takt es erneut
    if (ok) await saveState(db, link.discordId, wantList)
  }
  return result
}

async function saveState(db: Db, discordId: string, roles: string[]) {
  await db.insert(s.discordRoleState).values({ discordId, roles }).onDuplicateKeyUpdate({ set: { roles } })
}

/* ------------------------------------------------------------------ Missionen */

export interface MissionSyncResult {
  created: number
  posted: number
  archived: number
  /** Gepostete Abschlussstatistiken */
  stats: number
  errors: string[]
}

function missionUrl(siteUrl: string, missionId: number): string {
  return siteUrl ? `${siteUrl.replace(/\/+$/, '')}/portal/missionen/${missionId}` : ''
}

const fmtDayShort = (d: Date) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit' }).format(d).replace('.', '-').replace(/\.$/, '')

/** Erste Nachricht im Missions-Channel */
export function missionIntro(m: { id: number, title: string, type: string, startsAt: Date, endsAt: Date, mapName: string, signupOpensAt: Date | null }, ups: { stage: number, at: Date }[], siteUrl: string): Embed {
  const url = missionUrl(siteUrl, m.id)
  const fields = [
    { name: 'Beginn', value: discordTime(m.startsAt), inline: true },
    { name: 'Ende', value: discordTime(m.endsAt, 't'), inline: true },
    ...(m.mapName ? [{ name: 'Karte', value: m.mapName, inline: true }] : []),
    ...ups.map(u => ({ name: u.stage === 1 ? '1st UP' : '2nd UP', value: discordTime(u.at, 'f'), inline: true })),
    ...(m.signupOpensAt ? [{ name: 'Anmeldung ab', value: discordTime(m.signupOpensAt, 'f'), inline: true }] : []),
  ]
  return { title: m.title, url: url || undefined, description: `${eventTypeLabel(m.type as never)}${url ? `\nAnmeldung und Briefing im Portal: ${url}` : ''}`, color: EUDEF_COLOR, fields }
}

/** Zusammenfassung im Archiv-Channel: dieselben Angaben wie die erste Nachricht im Missions-Channel, dazu der Ausgang */
export function archiveSummary(m: Parameters<typeof missionIntro>[0] & { status: string }, ups: { stage: number, at: Date }[], siteUrl: string): Embed {
  const e = missionIntro(m, ups, siteUrl)
  const outcome = m.status === 'cancelled' ? 'Abgesagt' : m.status === 'ended' ? 'Abgeschlossen (AAR geschrieben)' : 'Beendet'
  return { ...e, color: m.status === 'cancelled' ? 0x8A8F98 : e.color, fields: [{ name: 'Status', value: outcome, inline: true }, ...(e.fields ?? []).filter(x => x.name !== 'Anmeldung ab')] }
}

/**
 * Ein Takt für die Missions-Channels. Jeder Schritt merkt sich seinen Erfolg in `discord_mission`;
 * schlägt einer fehl, wird er beim nächsten Takt wiederholt.
 */
export async function syncDiscordMissions(db: Db, rt: DiscordRuntime, siteUrl: string, now = new Date(), f?: Fetcher): Promise<MissionSyncResult> {
  const res: MissionSyncResult = { created: 0, posted: 0, archived: 0, stats: 0, errors: [] }
  const cfg = botConfigOf(rt)
  const ms = rt.settings.missions
  const guildId = rt.config.guildId
  if (!guildId) {
    res.errors.push('Keine Server-ID eingetragen.')
    return res
  }
  const ping = ms.pingRoleId || undefined
  const step = async (label: string, fn: () => Promise<void>) => {
    try {
      await fn()
    }
    catch (e) {
      if (e instanceof DiscordRateLimited) throw e
      res.errors.push(`${label}: ${(e as Error).message}`)
    }
  }

  // 1) Channels für veröffentlichte, noch nicht beendete Missionen
  const open = await db.select({ m: s.mission, d: s.discordMission }).from(s.mission)
    .leftJoin(s.discordMission, eq(s.discordMission.missionId, s.mission.id))
    .where(and(eq(s.mission.status, 'published'), gt(s.mission.endsAt, now)))
  const ids = open.map(o => o.m.id)
  const ups = ids.length ? await db.select().from(s.missionUptier).where(inArray(s.missionUptier.missionId, ids)) : []
  const upsOf = (id: number) => ups.filter(u => u.missionId === id).sort((a, b) => a.stage - b.stage)

  for (const { m, d } of open) {
    let channelId = d?.channelId ?? null
    if (!channelId) {
      await step(`Channel für „${m.title}“`, async () => {
        const ch = await createTextChannel(cfg, guildId, {
          name: channelName([fmtDayShort(m.startsAt), m.title]),
          parentId: ms.categoryId || undefined,
          topic: `${m.title} · ${missionUrl(siteUrl, m.id)}`,
        }, f)
        await db.insert(s.discordMission).values({ missionId: m.id, channelId: ch.id, createdAt: now })
          .onDuplicateKeyUpdate({ set: { channelId: ch.id, createdAt: now } })
        channelId = ch.id
        res.created++
        await postMessage(cfg, ch.id, { embeds: [missionIntro(m, upsOf(m.id), siteUrl)] }, f)
        res.posted++
      })
    }
    if (!channelId) continue
    const chId = channelId

    // 2) Anmeldung offen
    if (ms.signupOpen && !d?.signupPostedAt && (!m.signupOpensAt || m.signupOpensAt <= now)) {
      await step(`Anmeldung „${m.title}“`, async () => {
        const url = missionUrl(siteUrl, m.id)
        await postMessage(cfg, chId, { content: `**Die Anmeldung ist offen.**${url ? ` Slots wählen: ${url}` : ''}`, pingRoleId: ping }, f)
        await db.update(s.discordMission).set({ signupPostedAt: now }).where(eq(s.discordMission.missionId, m.id))
        res.posted++
      })
    }

    // 3) 1st UP / 2nd UP zum Zeitpunkt
    for (const up of upsOf(m.id)) {
      const col = up.stage === 1 ? 'up1PostedAt' : up.stage === 2 ? 'up2PostedAt' : null
      if (!col || d?.[col] || up.at > now) continue
      const late = now.getTime() - up.at.getTime() > UP_LATE_MS
      await step(`UP „${m.title}“`, async () => {
        if (ms.uptier && !late) {
          const label = up.stage === 1 ? '1st UP' : '2nd UP'
          await postMessage(cfg, chId, { content: `**${label}:** Slots mit Freigabe „${label}“ sind ab jetzt offen.`, pingRoleId: ping }, f)
          res.posted++
        }
        await db.update(s.discordMission).set({ [col]: now }).where(eq(s.discordMission.missionId, m.id))
      })
    }
  }

  // 4) Abschluss: AAR geschrieben (ended), abgesagt (auch vor dem Ende) oder 24 h nach Ende.
  //    Mit Archiv-Channel: dort eine Zusammenfassung wie die erste Nachricht posten. Dann den Missions-Channel löschen.
  const done = await db.select({ m: s.mission, channelId: s.discordMission.channelId })
    .from(s.discordMission).innerJoin(s.mission, eq(s.mission.id, s.discordMission.missionId))
    .where(and(isNotNull(s.discordMission.channelId), isNull(s.discordMission.archivedAt), or(lte(s.mission.endsAt, now), eq(s.mission.status, 'cancelled'))))
  const due = done.filter(x => x.m.status === 'ended' || x.m.status === 'cancelled' || now.getTime() - x.m.endsAt.getTime() >= ARCHIVE_AFTER_MS)
  const dueUps = due.length ? await db.select().from(s.missionUptier).where(inArray(s.missionUptier.missionId, due.map(x => x.m.id))) : []
  for (const { m, channelId } of due) {
    await step(`Abschluss „${m.title}“`, async () => {
      let statsAt: Date | null = null
      if (ms.archiveChannelId) {
        const mups = dueUps.filter(u => u.missionId === m.id).sort((a, b) => a.stage - b.stage)
        const stats = m.status === 'cancelled' ? null : await loadMissionStats(db, m.id)
        await postMessage(cfg, ms.archiveChannelId, { embeds: [archiveSummary(m, mups, siteUrl), ...(stats ? [statsEmbed(stats, siteUrl)] : [])] }, f)
        res.posted++
        if (stats) {
          statsAt = now
          res.stats++
        }
      }
      await deleteChannel(cfg, channelId!, f)
      await db.update(s.discordMission).set({ archivedAt: now, ...(statsAt ? { statsPostedAt: statsAt } : {}) }).where(eq(s.discordMission.missionId, m.id))
      res.archived++
    })
  }

  // 5) AAR erst nach dem Abschluss veröffentlicht (z. B. nach den 24 h): Abschlussstatistik nachreichen
  if (ms.archiveChannelId) {
    const late = await db.select({ missionId: s.discordMission.missionId, title: s.mission.title }).from(s.discordMission)
      .innerJoin(s.mission, eq(s.mission.id, s.discordMission.missionId))
      .innerJoin(s.operation, eq(s.operation.missionId, s.mission.id))
      .innerJoin(s.aar, eq(s.aar.operationId, s.operation.id))
      .where(and(isNotNull(s.discordMission.archivedAt), isNull(s.discordMission.statsPostedAt), eq(s.aar.status, 'final'),
        gt(s.aar.finalizedAt, new Date(now.getTime() - LATE_STATS_MS))))
    for (const { missionId, title } of late) {
      await step(`Abschlussstatistik „${title}“`, async () => {
        const stats = await loadMissionStats(db, missionId)
        if (stats) {
          await postMessage(cfg, ms.archiveChannelId, { embeds: [statsEmbed(stats, siteUrl)] }, f)
          res.posted++
          res.stats++
        }
        await db.update(s.discordMission).set({ statsPostedAt: now }).where(eq(s.discordMission.missionId, missionId))
      })
    }
  }
  return res
}

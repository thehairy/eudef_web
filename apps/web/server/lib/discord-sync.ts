/**
 * Discord-Sync im Minutentakt (Jobs `discord:roles` und `discord:missions`, siehe jobs.ts), ohne Event-Hooks:
 * Der Soll-Zustand kommt bei jedem Takt aus der Datenbank (Reconcile), wie beim TeamSpeak-Sync (role-sync.ts).
 *
 * - Rollen: Rang, Laufbahn, Dienstposten, OE und „alle Mitglieder“ → Discord-Rollen laut `role_mapping` (target 'discord').
 *   Nur verknüpfte Konten (external_identity) werden angefasst, nur verwaltete Rollen gesetzt oder entfernt.
 * - Missionen: veröffentlichte Mission → eigener Text-Channel (oben, unten oder unter einem Channel der Kategorie) mit
 *   selbst gestalteter erster Nachricht (Components V2, discord-messages.ts), die bei Änderungen bearbeitet wird;
 *   „Anmeldung offen“, 1st/2nd UP zum Zeitpunkt; nach dem Ende (AAR, Absage oder 24 h nach Ende) Zusammenfassung in den
 *   Archiv-Channel bzw. als neuer Beitrag im Archiv-Forum (falls gesetzt), Channel löschen.
 *   Mit veröffentlichtem AAR kommt die Abschlussstatistik dazu (discord-stats.ts), bei spätem AAR als eigener Post.
 * - Posts auf Knopfdruck (Changelog, „Server offen“) und die Personalankündigung gehen über die Outbox (outbox.ts).
 */
import { and, eq, gt, inArray, isNotNull, isNull, lte, or, schema as s } from '@eudef/db'
import { missionMessageVars, splitMessage } from '@eudef/domain'
import type { DiscordRuntime } from './discord-settings.ts'
import {
  addMemberRole, type BotConfig, type ChannelPlacement, channelName, createTextChannel, deleteChannel, deleteMessage, DiscordHttpError, editChannel,
  DiscordRateLimited, editMessage, type Fetcher, getChannel, guildMembers, isForum, type MessageInput, placeChannel, postMessage, removeMemberRole,
  startForumThread,
} from './discord-bot.ts'
import { buildMessage, hashMessage, hasContent, loadMessageConfigs, loadMissionMessageRows, messageInput, missionVarsOf } from './discord-messages.ts'
import { loadMissionStats, statsColor, statsVars } from './discord-stats.ts'
import { feedbackResultDue, feedbackResultVars } from './aar-discord.ts'
import type { Db } from './people.ts'
import { desiredExternalIds, diffRoles, loadMappings, managedExternalIds } from './role-sync.ts'

const HOUR = 3_600_000
/** Höchstens so viele Rollenänderungen je Takt; der Rest folgt beim nächsten (Ratenlimit, Schutz vor Fehlkonfiguration) */
export const MAX_ROLE_CHANGES_PER_RUN = 60
/** UPs, die länger als das her sind (z. B. nach einer Pause des Bots), werden nicht mehr gepostet */
const UP_LATE_MS = 2 * HOUR

/** Werte für den UP-Post: {up} und {erinnerung} = Erinnerung des Missionserstellers zu genau diesem UP */
function upVars<T extends Record<string, string>>(vars: T, stage: number): T & { up: string } {
  return { ...vars, up: stage === 1 ? '1st UP' : '2nd UP', ...(stage === 2 ? { erinnerung: vars.erinnerung_2 ?? '' } : {}) }
}
/** Spätestens so lange nach dem Ende wird der Missions-Channel abgeschlossen (gelöscht), auch ohne AAR */
export const ARCHIVE_AFTER_MS = 24 * HOUR
/** Kommt der AAR erst nach dem Abschluss, wird die Abschlussstatistik bis so lange nach Veröffentlichung nachgereicht */
export const LATE_STATS_MS = 7 * 24 * HOUR
/** Feedback-Ergebnisse von AARs, die länger als das her sind, werden nicht mehr geprüft */
const FEEDBACK_RESULT_MAX_AGE_MS = 60 * 24 * HOUR
/** „Server offen“ höchstens alle 5 Minuten */
export const SERVER_OPEN_COOLDOWN_MS = 5 * 60_000
/** „Server offen“ frühestens so lange vor dem Beginn (Wunsch Leitung: ab einer Stunde vorher) */
export const SERVER_OPEN_LEAD_MS = HOUR

export const EUDEF_COLOR = 0x8DB8E8
/** introHash für Missions-Channels, die vor den eigenen Nachrichten-Vorlagen angelegt wurden (Migration 0036) */
export const LEGACY_INTRO = 'legacy'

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
  /** Bearbeitete erste Nachrichten (Mission oder Vorlage geändert) */
  edited: number
  archived: number
  /** Gepostete Abschlussstatistiken */
  stats: number
  /** Umbenannte Channels (Titel oder Datum geändert) */
  renamed: number
  errors: string[]
}

function missionUrl(siteUrl: string, missionId: number): string {
  return siteUrl ? `${siteUrl.replace(/\/+$/, '')}/portal/missionen/${missionId}` : ''
}

const fmtDayShort = (d: Date) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit' }).format(d).replace('.', '-').replace(/\.$/, '')
const fmtDate = (d: Date) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d)

/** Name des Forenbeitrags im Archiv: Datum und Titel */
/** Fingerabdruck der ersten Nachricht; bei Components V2 wie bisher, damit bestehende Channels nicht neu bearbeitet werden */
function introHash(m: MessageInput): string {
  return m.components?.length ? hashMessage(m.components) : hashMessage({ content: m.content ?? '', embeds: m.embeds ?? [] })
}

export function archiveThreadName(m: { title: string, startsAt: Date }): string {
  return `${fmtDate(m.startsAt)} · ${m.title}`.slice(0, 100)
}

/** Name und Thema eines Missions-Channels */
export function channelHead(m: { id: number, title: string, startsAt: Date }, siteUrl: string): { name: string, topic: string } {
  return { name: channelName([fmtDayShort(m.startsAt), m.title]), topic: `${m.title} · ${missionUrl(siteUrl, m.id)}` }
}

export function placementOf(ms: DiscordRuntime['settings']['missions']): ChannelPlacement {
  if (ms.placement === 'below' && ms.placementAnchorId) return { mode: 'below', anchorId: ms.placementAnchorId }
  return { mode: ms.placement === 'bottom' ? 'bottom' : 'top' }
}

/**
 * Ein Takt für die Missions-Channels. Jeder Schritt merkt sich seinen Erfolg in `discord_mission`;
 * schlägt einer fehl, wird er beim nächsten Takt wiederholt.
 */
export async function syncDiscordMissions(db: Db, rt: DiscordRuntime, siteUrl: string, now = new Date(), f?: Fetcher): Promise<MissionSyncResult> {
  const res: MissionSyncResult = { created: 0, posted: 0, edited: 0, archived: 0, stats: 0, renamed: 0, errors: [] }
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
  const msgs = await loadMessageConfigs(db)
  const on = (k: keyof typeof msgs) => (msgs[k].enabled ? msgs[k] : null)
  const introCfg = on('mission.intro')
  const signupCfg = on('mission.signup')
  // 2nd UP mit eigenem Text (Haken bei 1st UP / 2nd UP), sonst dieselbe Vorlage
  const upCfgOf = (stage: number) => splitMessage(msgs, 'mission.uptier', stage === 2)
  const archiveCfg = on('mission.archive')
  const statsCfg = on('mission.stats')

  // 1) Channels für veröffentlichte, noch nicht beendete Missionen (auch in der Überziehung)
  const open = await db.select({ m: s.mission, d: s.discordMission }).from(s.mission)
    .leftJoin(s.discordMission, eq(s.discordMission.missionId, s.mission.id))
    .where(and(eq(s.mission.status, 'published'), or(isNull(s.mission.closedAt), gt(s.mission.closedAt, now))))
  const ids = open.map(o => o.m.id)
  const ups = ids.length ? await db.select().from(s.missionUptier).where(inArray(s.missionUptier.missionId, ids)) : []
  const upsOf = (id: number) => ups.filter(u => u.missionId === id).sort((a, b) => a.stage - b.stage)
  const rows = await loadMissionMessageRows(db, ids)
  const varsOf = (id: number) => missionMessageVars(messageInput(rows.get(id)!, upsOf(id)), siteUrl)

  for (const { m, d } of open) {
    // Name und Thema folgen Titel und Datum der Mission (BUG-20)
    const head = channelHead(m, siteUrl)
    const headHash = hashMessage(head)
    let channelId = d?.channelId ?? null
    if (!channelId) {
      await step(`Channel für „${m.title}“`, async () => {
        const ch = await createTextChannel(cfg, guildId, { ...head, parentId: ms.categoryId || undefined }, f)
        await db.insert(s.discordMission).values({ missionId: m.id, channelId: ch.id, createdAt: now, channelHash: headHash })
          .onDuplicateKeyUpdate({ set: { channelId: ch.id, createdAt: now, channelHash: headHash } })
        channelId = ch.id
        res.created++
      })
      if (channelId && ms.categoryId) {
        const chId = channelId
        // Einsortieren darf scheitern (z. B. fehlendes Recht), der Channel ist trotzdem nutzbar
        await step(`Channel einsortieren „${m.title}“`, () => placeChannel(cfg, guildId, chId, ms.categoryId, placementOf(ms), f))
      }
    }
    if (!channelId) continue
    const chId = channelId

    // Erste Nachricht: senden bzw. bearbeiten, wenn sich Mission oder Vorlage geändert haben (ausgeschaltet: nichts)
    const intro = introCfg ? buildMessage(introCfg, varsOf(m.id)) : null
    const hash = intro && hasContent(intro) ? introHash(intro) : null
    // Missions-Channels aus der Zeit vor den eigenen Vorlagen tragen introHash 'legacy': ihre Nachricht kennen wir nicht
    if (intro && hash && !d?.introMessageId && d?.introHash !== LEGACY_INTRO) {
      await step(`Erste Nachricht „${m.title}“`, async () => {
        const msg = await postMessage(cfg, chId, intro, f)
        await db.update(s.discordMission).set({ introMessageId: msg.id, introHash: hash }).where(eq(s.discordMission.missionId, m.id))
        res.posted++
      })
    }
    else if (intro && hash && d?.introMessageId && d.introHash !== hash) {
      const messageId = d.introMessageId
      await step(`Erste Nachricht bearbeiten „${m.title}“`, async () => {
        try {
          await editMessage(cfg, chId, messageId, intro, f)
          await db.update(s.discordMission).set({ introHash: hash }).where(eq(s.discordMission.missionId, m.id))
        }
        catch (e) {
          // Von Components V2 zurück zu Text geht nicht per Bearbeiten: alte Nachricht löschen, neue senden
          if (!(e instanceof DiscordHttpError && e.status === 400)) throw e
          await deleteMessage(cfg, chId, messageId, f)
          const msg = await postMessage(cfg, chId, intro, f)
          await db.update(s.discordMission).set({ introMessageId: msg.id, introHash: hash }).where(eq(s.discordMission.missionId, m.id))
        }
        res.edited++
      })
    }

    // 2) Anmeldung offen
    if (signupCfg && !d?.signupPostedAt && (!m.signupOpensAt || m.signupOpensAt <= now)) {
      await step(`Anmeldung „${m.title}“`, async () => {
        const msg = buildMessage(signupCfg, varsOf(m.id), { pingRoleId: ping })
        if (hasContent(msg)) await postMessage(cfg, chId, msg, f)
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
        const upCfg = upCfgOf(up.stage)
        const msg = upCfg && !late ? buildMessage(upCfg, upVars(varsOf(m.id), up.stage), { pingRoleId: ping }) : null
        if (msg && hasContent(msg)) {
          await postMessage(cfg, chId, msg, f)
          res.posted++
        }
        await db.update(s.discordMission).set({ [col]: now }).where(eq(s.discordMission.missionId, m.id))
      })
    }

    // 4) Titel oder Datum geändert: Channel umbenennen und Thema anpassen. Zuletzt, damit ein Ratenlimit (Discord erlaubt
    //    nur wenige Umbenennungen je Channel) keine Posts aufhält; der Takt danach versucht es erneut.
    if (d && d.channelHash !== headHash) {
      try {
        await editChannel(cfg, chId, head, f)
        await db.update(s.discordMission).set({ channelHash: headHash }).where(eq(s.discordMission.missionId, m.id))
        res.renamed++
      }
      catch (e) {
        res.errors.push(`Channel umbenennen „${m.title}“: ${(e as Error).message}`)
      }
    }
  }

  // Archiv-Ziel einmal je Takt nachsehen: Text-Channel (Post) oder Forum (neuer Beitrag je Mission)
  // Channel aus der Nachricht „Archiv“, sonst aus den Einstellungen
  const archiveChannelId = archiveCfg?.channelId || ms.archiveChannelId
  let archiveIsForum: boolean | null = null
  const archiveForum = async () => {
    if (archiveIsForum === null) archiveIsForum = isForum((await getChannel(cfg, archiveChannelId, f)).type)
    return archiveIsForum
  }

  // 4) Abschluss: AAR geschrieben (ended), abgesagt (auch vor dem Ende) oder 24 h nach dem Beenden der Mission.
  //    Mit Archiv: dort eine Zusammenfassung nach der Archiv-Vorlage posten (im Forum als neuer Beitrag). Dann den Missions-Channel löschen.
  const done = await db.select({ m: s.mission, channelId: s.discordMission.channelId, threadId: s.discordMission.archiveThreadId })
    .from(s.discordMission).innerJoin(s.mission, eq(s.mission.id, s.discordMission.missionId))
    .where(and(isNotNull(s.discordMission.channelId), isNull(s.discordMission.archivedAt), or(lte(s.mission.closedAt, now), inArray(s.mission.status, ['ended', 'cancelled']))))
  const due = done.filter(x => x.m.status === 'ended' || x.m.status === 'cancelled' || (!!x.m.closedAt && now.getTime() - x.m.closedAt.getTime() >= ARCHIVE_AFTER_MS))
  const dueIds = due.map(x => x.m.id)
  const dueUps = dueIds.length ? await db.select().from(s.missionUptier).where(inArray(s.missionUptier.missionId, dueIds)) : []
  const dueRows = await loadMissionMessageRows(db, dueIds)
  for (const { m, channelId, threadId: knownThread } of due) {
    await step(`Abschluss „${m.title}“`, async () => {
      let statsAt: Date | null = null
      if (archiveChannelId || statsCfg?.channelId) {
        const mups = dueUps.filter(u => u.missionId === m.id).sort((a, b) => a.stage - b.stage)
        const vars = missionMessageVars(messageInput(dueRows.get(m.id)!, mups, true), siteUrl)
        const summary = archiveCfg ? buildMessage(archiveCfg, vars) : null
        const stats = m.status === 'cancelled' || !statsCfg ? null : await loadMissionStats(db, m.id)
        // Ohne Archiv-Channel nur die Statistik in ihren eigenen Channel
        let target: string | null = archiveChannelId || null
        if (!archiveChannelId) target = null
        else if (knownThread) target = knownThread // Beitrag steht schon, ein Schritt danach war gescheitert
        else if (!summary || !hasContent(summary)) {
          // Ohne Zusammenfassung: im Forum kein Beitrag (also auch keine Statistik), im Channel nur die Statistik
          if (await archiveForum()) target = null
        }
        else if (await archiveForum()) {
          // Tags gehören zum Forum aus den Einstellungen
          const tag = archiveChannelId !== ms.archiveChannelId ? '' : m.status === 'cancelled' ? ms.archiveTagCancelled : ms.archiveTagDone
          const thread = await startForumThread(cfg, archiveChannelId, { name: archiveThreadName(m), message: summary, tagIds: tag ? [tag] : [] }, f)
          target = thread.id
          // Beitrag sofort merken: Scheitert danach etwas, entsteht beim nächsten Takt kein zweiter
          await db.update(s.discordMission).set({ archiveThreadId: thread.id }).where(eq(s.discordMission.missionId, m.id))
          res.posted++
        }
        else {
          await postMessage(cfg, archiveChannelId, summary, f)
          res.posted++
        }
        // Statistik mit eigenem Channel dorthin, sonst zur Zusammenfassung (Beitrag im Forum)
        const statsTarget = statsCfg?.channelId || target
        const statsMsg = stats && statsCfg && statsTarget ? buildMessage(statsCfg, { ...vars, ...statsVars(stats, siteUrl) }, { autoColor: statsColor(stats) }) : null
        if (statsMsg && hasContent(statsMsg) && statsTarget) {
          await postMessage(cfg, statsTarget, statsMsg, f)
          statsAt = now
          res.stats++
        }
      }
      await deleteChannel(cfg, channelId!, f)
      await db.update(s.discordMission).set({ archivedAt: now, ...(statsAt ? { statsPostedAt: statsAt } : {}) }).where(eq(s.discordMission.missionId, m.id))
      res.archived++
    })
  }

  // 5) AAR erst nach dem Abschluss veröffentlicht (z. B. nach den 24 h): Abschlussstatistik nachreichen,
  //    im Forum in den Beitrag der Mission
  if ((archiveChannelId || statsCfg?.channelId) && statsCfg) {
    const late = await db.select({ missionId: s.discordMission.missionId, title: s.mission.title, threadId: s.discordMission.archiveThreadId }).from(s.discordMission)
      .innerJoin(s.mission, eq(s.mission.id, s.discordMission.missionId))
      .innerJoin(s.operation, eq(s.operation.missionId, s.mission.id))
      .innerJoin(s.aar, eq(s.aar.operationId, s.operation.id))
      .where(and(isNotNull(s.discordMission.archivedAt), isNull(s.discordMission.statsPostedAt), eq(s.aar.status, 'final'),
        gt(s.aar.finalizedAt, new Date(now.getTime() - LATE_STATS_MS))))
    for (const { missionId, title, threadId } of late) {
      await step(`Abschlussstatistik „${title}“`, async () => {
        const target = statsCfg.channelId || (threadId ?? (!archiveChannelId || (await archiveForum()) ? null : archiveChannelId))
        const stats = target ? await loadMissionStats(db, missionId) : null
        const msg = stats ? buildMessage(statsCfg, { ...(await missionVarsOf(db, missionId, siteUrl)), ...statsVars(stats, siteUrl) }, { autoColor: statsColor(stats) }) : null
        if (stats && msg && hasContent(msg)) {
          await postMessage(cfg, target!, msg, f)
          res.posted++
          res.stats++
        }
        await db.update(s.discordMission).set({ statsPostedAt: now }).where(eq(s.discordMission.missionId, missionId))
      })
    }
  }
  // 6) Feedback-Ergebnis: nach der ersten Feedback-Frist (ohne Staffel 7 Tage nach dem AAR) Bewertungen mit Vergleich zur
  //    letzten Mission derselben Art, im Forum in den Beitrag der Mission. Ältere als 7 Tage nach Fälligkeit nicht nachholen.
  const resultCfg = on('mission.feedbackResult')
  if ((archiveChannelId || resultCfg?.channelId) && resultCfg) {
    const open = await db.select({ missionId: s.discordMission.missionId, title: s.mission.title, threadId: s.discordMission.archiveThreadId, operationId: s.operation.id, feedbackRequired: s.aar.feedbackRequired, finalizedAt: s.aar.finalizedAt })
      .from(s.discordMission)
      .innerJoin(s.mission, eq(s.mission.id, s.discordMission.missionId))
      .innerJoin(s.operation, eq(s.operation.missionId, s.mission.id))
      .innerJoin(s.aar, eq(s.aar.operationId, s.operation.id))
      .where(and(isNotNull(s.discordMission.archivedAt), isNull(s.discordMission.feedbackPostedAt), eq(s.aar.status, 'final'),
        gt(s.aar.finalizedAt, new Date(now.getTime() - FEEDBACK_RESULT_MAX_AGE_MS))))
    for (const r of open) {
      const due = await feedbackResultDue(db, { feedbackRequired: r.feedbackRequired, finalizedAt: r.finalizedAt! })
      if (due > now) continue
      await step(`Feedback-Ergebnis „${r.title}“`, async () => {
        const target = resultCfg.channelId || (r.threadId ?? (!archiveChannelId || (await archiveForum()) ? null : archiveChannelId))
        const late = now.getTime() - due.getTime() > LATE_STATS_MS
        const vars = target && !late ? await feedbackResultVars(db, r.operationId) : null
        const msg = vars ? buildMessage(resultCfg, { ...(await missionVarsOf(db, r.missionId, siteUrl)), ...vars }) : null
        if (msg && hasContent(msg)) {
          await postMessage(cfg, target!, msg, f)
          res.posted++
        }
        // Auch ohne Post (zu wenig Bewertungen, kein Ziel) erledigt: sonst prüft jeder Takt erneut
        await db.update(s.discordMission).set({ feedbackPostedAt: now }).where(eq(s.discordMission.missionId, r.missionId))
      })
    }
  }
  return res
}

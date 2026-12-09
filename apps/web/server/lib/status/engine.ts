/**
 * Job `status:check` (jede Minute): alle eingerichteten Dienste prüfen, Zustand fortschreiben, Messwert speichern.
 * Wird ein Dienst nach FAILS_UNTIL_DOWN Fehlversuchen als ausgefallen erkannt, legt der Job eine Störungsmeldung an
 * (Discord und Glocke laut Einstellung); kommt er zurück, wird sie als behoben markiert. Außerdem postet er Beginn und
 * Ende von Meldungen mit „In Discord posten“ und schickt die Glocke an alle, wenn eine Meldung das verlangt.
 */
import { and, eq, gte, inArray, isNull, lt, notInArray, or, schema as s, type Database } from '@eudef/db'
import {
  formatOutage, gameserverIdOf, gameserverKey, gameserverOffAllowed, gameserverQueryPort, maintenanceActive, missionGameserver, nextServiceState,
  NOTICE_KIND_LABEL, noticePhase, type ProbeContext, STATUS_SAMPLE_RETENTION_DAYS, STATUS_SERVICE_LABEL, STATUS_SERVICES, type StatusServiceKey,
  type StatusState, statusTransition,
} from '@eudef/domain'
import { buildMessage, messageConfig } from '../discord-messages.ts'
import { ensureLegacyGameserver, type GameServerRow, listGameservers } from '../gameservers.ts'
import { loadStoredSettings } from '../discord-settings.ts'
import { notifyMembers, resolveAudience } from '../notifications.ts'
import { enqueuePost } from '../outbox.ts'
import type { Db } from '../people.ts'
import { loadSkilltree } from '../skilltree.ts'
import type { TsEnvDefaults } from '../teamspeak/config.ts'
import { type Probe, probeGameserver, probeHttp, probePortal, probeTeamspeak, type ProbeResult } from './probes.ts'
import { loadStatusSettings, type StatusEnv, type StatusSettings } from './settings.ts'

export interface StatusDeps {
  /** Für Tests: Prüfungen ersetzen (Schlüssel wie im Status, Gameserver `gs:<id>`) */
  probes?: Partial<Record<string, Probe>>
}

/** Anzeigename eines Dienstes; Gameserver mit ihrem Namen */
export function statusLabel(key: string, servers: readonly Pick<GameServerRow, 'id' | 'name'>[]): string {
  const gs = gameserverIdOf(key)
  if (gs !== null) return servers.find(x => x.id === gs)?.name ?? 'Gameserver'
  return STATUS_SERVICE_LABEL[key as StatusServiceKey] ?? key
}

type NoticeRow = typeof s.statusNotice.$inferSelect

/** Laufende und künftige Meldungen sowie die der letzten Stunden (für Discord-Ende) */
async function openNotices(db: Db, now: Date): Promise<NoticeRow[]> {
  const recent = new Date(now.getTime() - 24 * 3_600_000)
  return db.select().from(s.statusNotice).where(or(isNull(s.statusNotice.resolvedAt), gte(s.statusNotice.resolvedAt, recent)))
}

function buildProbes(db: Database, st: StatusSettings, servers: readonly GameServerRow[], ts: TsEnvDefaults, skilltreeUrl: string, now: Date): Record<string, Probe | null> {
  const games = Object.fromEntries(servers.filter(x => x.statusCheck && !x.disabled).map(x => [
    gameserverKey(x.id),
    st.gameserver.enabled ? () => probeGameserver({ host: x.host, port: gameserverQueryPort(x) }, { players: st.gameserver.playerList }) : null,
  ]))
  return {
    teamspeak: st.teamspeak.enabled ? () => probeTeamspeak(db, ts, now) : null,
    ...games,
    skilltree: st.skilltree.enabled
      ? async () => {
        const [row] = await db.select({ info: s.statusService.info }).from(s.statusService).where(eq(s.statusService.key, 'skilltree'))
        const prev = (row?.info?.cert as { at: string, until: string | null } | undefined) ?? null
        return probeHttp(skilltreeUrl, { slowMs: st.skilltree.slowMs, previousCert: prev }, now)
      }
      : null,
    portal: st.portal.enabled ? () => probePortal(db, now) : null,
  }
}

/** Mitglieder für die Glocke bei Ausfall: alle mit „Serverstatus: Meldungen schreiben“ und Superuser */
async function managers(db: Db) {
  return resolveAudience(db, { careerIds: [], postIds: [], memberIds: [], permissions: ['status.manage'] })
}

export async function runStatusCheck(db: Database, env: StatusEnv, ts: TsEnvDefaults, siteUrl: string, now = new Date(), deps: StatusDeps = {}) {
  const st = await loadStatusSettings(db)
  await ensureLegacyGameserver(db, env)
  const servers = await listGameservers(db)
  const skilltree = st.skilltree.url || (await loadSkilltree(db, { defaultUrl: env.skilltreeUrl, secretKey: '' })).url
  const probes: Record<string, Probe | null | undefined> = { ...buildProbes(db, st, servers, ts, skilltree, now), ...deps.probes }
  const notices = await openNotices(db, now)

  // Einsatzfenster je Gameserver: veröffentlichte Missionen von gestern bis morgen auf diesem Server (ohne Wahl: Standard)
  const offAllowed = new Map<number, boolean>()
  if (st.gameserver.offWithoutEvent) {
    const from = new Date(now.getTime() - 36 * 3_600_000)
    const to = new Date(now.getTime() + 36 * 3_600_000)
    const rows = await db.select({ status: s.mission.status, startsAt: s.mission.startsAt, endsAt: s.mission.endsAt, closedAt: s.mission.closedAt, gameServerId: s.mission.gameServerId }).from(s.mission)
      .where(and(inArray(s.mission.status, ['published', 'ended']), or(gte(s.mission.endsAt, from), isNull(s.mission.closedAt)), lt(s.mission.startsAt, to)))
    for (const srv of servers) {
      // Überzogene, noch nicht beendete Missionen zählen bis jetzt als Einsatz
      const missions = rows.filter(m => missionGameserver(servers, m.gameServerId)?.id === srv.id)
        .map(m => ({ startsAt: m.startsAt, endsAt: m.status === 'published' && !m.closedAt && m.endsAt < now ? now : m.endsAt }))
      offAllowed.set(srv.id, gameserverOffAllowed(missions, now, st.gameserver.leadHours))
    }
  }

  const keys = [...STATUS_SERVICES, ...Object.keys(probes).filter(k => gameserverIdOf(k) !== null)].filter(k => probes[k])
  const results = await Promise.all(keys.map(async (k): Promise<[string, ProbeResult | null]> => {
    try {
      return [k, await probes[k]!()]
    }
    catch (e) {
      return [k, { outcome: 'unknown', latencyMs: null, info: {}, error: e instanceof Error ? e.message.slice(0, 480) : String(e) }]
    }
  }))

  // Nicht (mehr) eingerichtete Dienste verschwinden von der Statusseite
  const active = results.filter(([, r]) => r).map(([k]) => k)
  if (active.length) await db.delete(s.statusService).where(notInArray(s.statusService.key, active))
  else await db.delete(s.statusService)

  const prevRows = new Map((await db.select().from(s.statusService)).map(r => [r.key, r]))
  const out: Record<string, StatusState> = {}
  for (const [key, res] of results) {
    if (!res) continue
    const prev = prevRows.get(key)
    const gsId = gameserverIdOf(key)
    const ctx: ProbeContext = { maintenance: maintenanceActive(notices, key, now), offAllowed: gsId !== null && (offAllowed.get(gsId) ?? false) }
    const next = nextServiceState(prev ? { state: prev.state, failCount: prev.failCount } : null, res.outcome, ctx)
    const transition = statusTransition(prev?.state ?? null, next.state)
    const changed = !prev || prev.state !== next.state
    // Bei einem Fehlversuch die letzten Kennzahlen behalten (z. B. letzte Mission), aber als veraltet markieren
    const info = res.outcome === 'fail' && prev?.info ? { ...prev.info, stale: true } : res.info
    let noticeId = prev?.noticeId ?? null

    if (transition === 'down') noticeId = await openOutage(db, st, key, statusLabel(key, servers), prev?.lastOkAt ?? null, now)
    if (transition === 'recovered' && noticeId) {
      await closeOutage(db, noticeId, next.state, now)
      noticeId = null
    }

    const row = {
      state: next.state,
      failCount: next.failCount,
      since: changed ? now : prev!.since,
      checkedAt: now,
      lastOkAt: res.outcome === 'ok' || res.outcome === 'slow' ? now : prev?.lastOkAt ?? null,
      latencyMs: res.latencyMs,
      info,
      error: res.error?.slice(0, 500) ?? null,
      noticeId,
    }
    await db.insert(s.statusService).values({ key, ...row }).onDuplicateKeyUpdate({ set: row })
    await db.insert(s.statusSample).values({ service: key, at: now, state: next.state, latencyMs: res.latencyMs })
    out[key] = next.state
  }

  const posted = await postNotices(db, st, servers, siteUrl, now)
  return { states: out, posted }
}

/** Ausfall erkannt: automatische Störungsmeldung, Glocke an die Zuständigen; Discord über postNotices */
async function openOutage(db: Db, st: StatusSettings, key: string, label: string, lastOkAt: Date | null, now: Date): Promise<number> {
  const [res] = await db.insert(s.statusNotice).values({
    kind: 'incident',
    title: `${label} nicht erreichbar`,
    body: 'Automatisch erkannt: Die Prüfung schlägt mehrmals in Folge fehl.',
    services: [key],
    // Beginn = erster Fehlversuch nach der letzten erfolgreichen Prüfung (höchstens drei Minuten zurück)
    startsAt: lastOkAt && now.getTime() - lastOkAt.getTime() < 10 * 60_000 ? new Date(lastOkAt.getTime() + 60_000) : now,
    auto: true,
    discordPost: Boolean(st.discord.channelId),
    createdAt: now,
    updatedAt: now,
  })
  const id = res.insertId
  await db.insert(s.statusNoticeUpdate).values({ noticeId: id, at: now, text: 'Automatisch erkannt nach mehreren Fehlversuchen in Folge.' })
  if (st.bell) {
    const ids = await managers(db)
    if (ids.length) {
      await notifyMembers(db, ids, {
        title: `${label} ausgefallen`,
        body: `Die Statusprüfung erreicht ${label} seit einigen Minuten nicht. Details und Verlauf auf der Statusseite (Symbol oben rechts).`,
        link: '/portal/status',
        dedupeKey: `status.down.${id}`,
      }, now)
    }
  }
  return id
}

async function closeOutage(db: Db, noticeId: number, state: StatusState, now: Date) {
  const [n] = await db.select().from(s.statusNotice).where(eq(s.statusNotice.id, noticeId))
  if (!n || n.resolvedAt) return
  // Von Hand angelegte oder schon beendete Meldungen nicht anfassen; automatische schließen
  if (!n.auto) return
  await db.update(s.statusNotice).set({ resolvedAt: now, updatedAt: now }).where(eq(s.statusNotice.id, noticeId))
  const text = state === 'maint'
    ? 'Wartung begonnen; die Störung ist damit beendet.'
    : `Wieder erreichbar nach ${formatOutage(now.getTime() - n.startsAt.getTime())}.`
  await db.insert(s.statusNoticeUpdate).values({ noticeId, at: now, text })
}

function discordTimeTag(d: Date) {
  return `<t:${Math.floor(d.getTime() / 1000)}:f>`
}

/**
 * Discord und Glocke für Meldungen: Beginn, sobald sie läuft; Ende (nur mit „Entwarnung posten“), sobald sie vorbei ist.
 * Ohne Bot bzw. Channel passiert nichts und es wird auch nichts nachgeholt.
 */
async function postNotices(db: Db, st: StatusSettings, servers: readonly GameServerRow[], siteUrl: string, now: Date) {
  const discord = await loadStoredSettings(db)
  const [startTpl, endTpl] = await Promise.all([messageConfig(db, 'portal.statusStart'), messageConfig(db, 'portal.statusEnd')])
  // Channel aus der Nachricht, sonst aus Verbindungen → Status; die Entwarnung ohne eigenen Channel dorthin, wo die Meldung stand
  const startChannel = startTpl?.channelId || st.discord.channelId
  const endChannel = endTpl?.channelId || startChannel
  const canPost = discord.enabled && Boolean(startTpl) && Boolean(startChannel)
  let posted = 0
  const list = await db.select().from(s.statusNotice).where(and(
    or(isNull(s.statusNotice.discordEndedAt), and(eq(s.statusNotice.notifyAll, true), isNull(s.statusNotice.notifiedAt))),
    or(eq(s.statusNotice.discordPost, true), eq(s.statusNotice.notifyAll, true)),
    gte(s.statusNotice.createdAt, new Date(now.getTime() - 30 * 86_400_000)),
  ))
  const link = siteUrl ? `${siteUrl.replace(/\/$/, '')}/portal/status` : ''
  for (const n of list) {
    const phase = noticePhase(n, now)
    const services = n.services.map(k => statusLabel(k, servers)).join(', ')
    if (n.notifyAll && !n.notifiedAt && phase !== 'planned') {
      if (phase === 'active') {
        const ids = await resolveAudience(db, null)
        if (ids.length) await notifyMembers(db, ids, { title: `${NOTICE_KIND_LABEL[n.kind]}: ${n.title}`, body: n.body || services, link: '/portal/status', dedupeKey: `status.notice.${n.id}` }, now)
      }
      await db.update(s.statusNotice).set({ notifiedAt: now }).where(eq(s.statusNotice.id, n.id))
    }
    if (!n.discordPost) continue
    if (!canPost) continue
    const ping = st.discord.pingRoleId || undefined
    if (!n.discordStartedAt && phase === 'active') {
      const kopf = n.kind === 'incident' ? `🔴 Störung: ${n.title}` : n.kind === 'maintenance' ? `🔧 Wartung: ${n.title}` : `ℹ️ ${n.title}`
      const vars = {
        kopf,
        art: n.kind === 'incident' ? 'Störung' : n.kind === 'maintenance' ? 'Wartung' : 'Info',
        titel: n.title,
        dienste: services,
        seit: discordTimeTag(n.startsAt),
        bis: n.endsAt && n.kind !== 'incident' ? ` bis ${discordTimeTag(n.endsAt)}` : '',
        text: n.body,
        link,
      }
      await enqueuePost(db, { target: 'channel', channelId: startChannel, message: buildMessage(startTpl!, vars, { pingRoleId: n.kind === 'info' ? undefined : ping }) }, now)
      await db.update(s.statusNotice).set({ discordStartedAt: now }).where(eq(s.statusNotice.id, n.id))
      posted++
    }
    else if (n.discordStartedAt && !n.discordEndedAt && phase === 'past') {
      if (endTpl) {
        const kopf = n.kind === 'incident' ? `🟢 Behoben: ${n.title}` : n.kind === 'maintenance' ? `🟢 Wartung beendet: ${n.title}` : `Beendet: ${n.title}`
        const dauer = formatOutage((n.resolvedAt ?? n.endsAt ?? now).getTime() - n.startsAt.getTime())
        await enqueuePost(db, { target: 'channel', channelId: endChannel, message: buildMessage(endTpl, { kopf, titel: n.title, dienste: services, dauer, link }) }, now)
        posted++
      }
      await db.update(s.statusNotice).set({ discordEndedAt: now }).where(eq(s.statusNotice.id, n.id))
    }
    else if (!n.discordStartedAt && phase === 'past') {
      // Nie gepostet (z. B. Discord war aus): auch kein Ende nachholen
      await db.update(s.statusNotice).set({ discordStartedAt: now, discordEndedAt: now }).where(eq(s.statusNotice.id, n.id))
    }
  }
  return posted
}

/** Job `status:prune` (täglich): alte Messwerte löschen, Meldungen nach einem Jahr */
export async function pruneStatus(db: Db, now = new Date()) {
  const cutoff = new Date(now.getTime() - STATUS_SAMPLE_RETENTION_DAYS * 86_400_000)
  const [samples] = await db.delete(s.statusSample).where(lt(s.statusSample.at, cutoff))
  const yearAgo = new Date(now.getTime() - 365 * 86_400_000)
  const [notices] = await db.delete(s.statusNotice).where(and(lt(s.statusNotice.startsAt, yearAgo), lt(s.statusNotice.createdAt, yearAgo)))
  return { samples: samples.affectedRows, notices: notices.affectedRows }
}

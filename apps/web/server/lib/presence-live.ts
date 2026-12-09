/*
 * Entwicklerportal › 11 Im Portal (nur Superuser): wer wo im Portal ist. Jeder offene Tab meldet mit dem Herzschlag
 * (POST /api/presence) Seite, Reiter, Gerät, Stand und ob gerade getippt wird; beim Seitenwechsel sofort. Je Tab eine
 * Zeile in presence_client, dazu die Spur der letzten 30 Minuten (presence_trail) und ein Verlauf ohne Namen
 * (presence_sample). Der Job presence:tick zählt und löscht. Regeln und Zeiten: @eudef/domain presence.ts.
 * Bewusst ohne Nitro-Abhängigkeiten (Datenbank und Server-Build als Parameter).
 */
import { and, count, desc, eq, gt, gte, inArray, isNull, lt, ne, or, schema as s, sql, type Database } from '@eudef/db'
import {
  PRESENCE_OFFLINE_MS, PRESENCE_ORDER, PRESENCE_SAMPLE_DAYS, PRESENCE_SAMPLE_MS, PRESENCE_SETTING_KEY, PRESENCE_TRAIL_MS,
  presenceBucket, presenceMissionId, presencePath, presenceSettings, presenceState, type PresenceDevice, type PresenceSettings, type PresenceState,
} from '@eudef/domain'
import { type Db, loadRanks, rankView } from './people.ts'

/** Was ein Tab mit dem Herzschlag meldet; alte Tabs schicken nur `active` */
export interface Beat {
  active: boolean
  client?: string
  path?: string
  tab?: string | null
  typing?: boolean
  device?: PresenceDevice
  browser?: string
  os?: string
  viewport?: string
  app?: boolean
  build?: string
  errors?: number
}

/* Einstellung je Prozess kurz zwischenspeichern: der Herzschlag kommt von jedem Tab jede Minute */
let cached: { at: number, value: PresenceSettings } | null = null
export async function loadPresenceSettings(db: Database, now = Date.now()): Promise<PresenceSettings> {
  if (cached && now - cached.at < 30_000) return cached.value
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, PRESENCE_SETTING_KEY)).limit(1)
  cached = { at: now, value: presenceSettings(row?.value) }
  return cached.value
}

export async function savePresenceSettings(db: Database, actorId: number, value: PresenceSettings): Promise<PresenceSettings> {
  const v = presenceSettings(value)
  await db.insert(s.setting).values({ key: PRESENCE_SETTING_KEY, value: v, updatedById: actorId })
    .onDuplicateKeyUpdate({ set: { value: v, updatedById: actorId } })
  await db.insert(s.auditLog).values({ actorId, action: 'dev.presence.settings', entity: 'setting', entityId: PRESENCE_SETTING_KEY, data: { ...v } })
  // Erfassung aus: Spur und Orte sofort löschen, nicht erst nach 30 Minuten
  if (!v.place) {
    await db.delete(s.presenceTrail)
    await db.update(s.presenceClient).set({ path: null, tab: null, placeSince: null })
  }
  cached = { at: Date.now(), value: v }
  return v
}

const clip = (v: string | null | undefined, n: number) => (v ? v.slice(0, n) : '')

/**
 * Herzschlag eines Tabs: Ort und Gerät festhalten, bei Orts- oder Reiterwechsel eine Spur schreiben.
 * Antwort `reload`: Der Tab läuft mit einem alten Stand und ein Superuser hat zum Neuladen aufgefordert.
 */
export async function recordBeat(db: Database, memberId: number, beat: Beat, serverBuild: string, now = new Date()): Promise<{ reload: boolean }> {
  if (!beat.client) return { reload: false }
  const settings = await loadPresenceSettings(db, now.getTime())
  const path = settings.place && beat.path ? presencePath(beat.path) : null
  const tab = path && beat.tab ? beat.tab.slice(0, 160) : null
  const [prev] = await db.select({ path: s.presenceClient.path, tab: s.presenceClient.tab, nudgedAt: s.presenceClient.nudgedAt, placeSince: s.presenceClient.placeSince })
    .from(s.presenceClient).where(and(eq(s.presenceClient.memberId, memberId), eq(s.presenceClient.clientId, beat.client))).limit(1)
  const moved = !!path && (!prev || prev.path !== path || (prev.tab ?? null) !== tab)
  const values = {
    lastSeenAt: now,
    ...(beat.active ? { lastActiveAt: now } : {}),
    path,
    tab,
    placeSince: path ? (moved ? now : prev?.placeSince ?? now) : null,
    typing: !!beat.typing,
    device: beat.device ?? 'desktop',
    browser: clip(beat.browser, 24),
    os: clip(beat.os, 24),
    viewport: clip(beat.viewport, 16),
    app: !!beat.app,
    build: clip(beat.build, 64),
    errors: Math.max(0, Math.min(999, Math.floor(beat.errors ?? 0))),
  }
  await db.insert(s.presenceClient)
    .values({ memberId, clientId: beat.client, startedAt: now, lastActiveAt: beat.active ? now : null, ...values })
    .onDuplicateKeyUpdate({ set: values })
  if (moved && path) await db.insert(s.presenceTrail).values({ memberId, path, tab, at: now })
  const old = !!beat.build && !!serverBuild && beat.build !== serverBuild
  return { reload: old && !!prev?.nudgedAt }
}

/** Job presence:tick: Verlauf je Viertelstunde (höchster Stand), alte Tabs, Spuren und Verlauf löschen */
export async function presenceTick(db: Database, now = new Date()): Promise<string> {
  const alive = new Date(now.getTime() - PRESENCE_OFFLINE_MS)
  const rows = await db.select({ seen: s.memberPresence.lastSeenAt, active: s.memberPresence.lastActiveAt })
    .from(s.memberPresence).where(gte(s.memberPresence.lastSeenAt, alive))
  const states = rows.map(r => presenceState({ lastSeenAt: r.seen, lastActiveAt: r.active }, now))
  const online = states.filter(x => x === 'online').length
  const present = states.filter(x => x !== 'offline').length
  const bucket = presenceBucket(now)
  await db.insert(s.presenceSample).values({ bucket, online, present })
    .onDuplicateKeyUpdate({ set: { online: sql`GREATEST(${s.presenceSample.online}, ${online})`, present: sql`GREATEST(${s.presenceSample.present}, ${present})` } })
  const cut = new Date(now.getTime() - PRESENCE_TRAIL_MS)
  await db.delete(s.presenceClient).where(lt(s.presenceClient.lastSeenAt, cut))
  await db.delete(s.presenceTrail).where(lt(s.presenceTrail.at, cut))
  await db.delete(s.presenceSample).where(lt(s.presenceSample.bucket, new Date(now.getTime() - PRESENCE_SAMPLE_DAYS * 86_400_000)))
  return `${present} im Portal`
}

/** „Zum Neuladen auffordern“: alle Tabs mit altem Stand (oder nur die der genannten Personen) */
export async function nudgeReload(db: Database, actorId: number, serverBuild: string, memberIds: number[] | null, now = new Date()): Promise<number> {
  const alive = new Date(now.getTime() - PRESENCE_OFFLINE_MS)
  const where = and(
    gte(s.presenceClient.lastSeenAt, alive),
    ne(s.presenceClient.build, ''),
    ne(s.presenceClient.build, serverBuild),
    isNull(s.presenceClient.nudgedAt),
    memberIds ? inArray(s.presenceClient.memberId, memberIds.length ? memberIds : [0]) : undefined,
  )
  const [res] = await db.update(s.presenceClient).set({ nudgedAt: now }).where(where)
  const n = (res as { affectedRows?: number }).affectedRows ?? 0
  await db.insert(s.auditLog).values({ actorId, action: 'dev.presence.nudge', entity: 'presence', entityId: null, data: { tabs: n, members: memberIds ?? 'alle' } })
  return n
}

/** Aufruf von 11 Im Portal protokollieren (höchstens alle 10 Minuten je Person) */
export async function logPresenceView(db: Database, actorId: number, now = new Date()): Promise<void> {
  const [last] = await db.select({ at: s.auditLog.at }).from(s.auditLog)
    .where(and(eq(s.auditLog.action, 'dev.presence.view'), eq(s.auditLog.actorId, actorId), gte(s.auditLog.at, new Date(now.getTime() - 10 * 60_000))))
    .limit(1)
  if (!last) await db.insert(s.auditLog).values({ actorId, action: 'dev.presence.view', entity: 'presence', entityId: null, data: {} })
}

export interface PresencePlace { path: string, tab: string | null, at: string }

export interface PresencePerson {
  id: number
  callsign: string
  rank: ReturnType<typeof rankView>
  superuser: boolean
  state: PresenceState
  lastSeenAt: string
  /** Erster Herzschlag eines noch offenen (oder bis 30 min zurück) Tabs */
  startedAt: string
  /** Ort des zuletzt benutzten Tabs; null = Erfassung aus oder unbekannt */
  place: PresencePlace | null
  tabs: number
  typing: boolean
  device: PresenceDevice
  browser: string
  os: string
  viewport: string
  app: boolean
  /** Mindestens ein offener Tab läuft mit einem anderen Stand als der Server */
  old: boolean
  nudged: boolean
  errors: number
  /** Läuft gerade „Als Mitglied ansehen“: als wen */
  viewAs: string | null
  /** Spur der letzten 30 Minuten, neueste zuerst */
  trail: PresencePlace[]
}

export interface PresenceBoard {
  now: string
  settings: PresenceSettings
  people: PresencePerson[]
  /** Titel der Missionen, die in Orten und Spuren vorkommen */
  missions: Record<number, string>
  /** Läuft eine Mission gerade, sonst die nächste veröffentlichte */
  mission: { running: { id: number, title: string } | null, next: { id: number, title: string, startsAt: string } | null }
  /** Letzte 24 Stunden je Viertelstunde und der Schnitt derselben Viertelstunde der sieben Tage davor */
  chart: { at: string, present: number, avg: number | null }[]
  day: { people: number, peak: number, peakAt: string | null }
  views: { callsign: string, at: string }[]
}

/** Alles für 11 Im Portal: Personen mit Ort und Spur, Verlauf, Mission, Protokoll */
export async function loadPresenceBoard(db: Database, serverBuild: string, now = new Date()): Promise<PresenceBoard> {
  const settings = await loadPresenceSettings(db, now.getTime())
  const cut = new Date(now.getTime() - PRESENCE_TRAIL_MS)
  const alive = now.getTime() - PRESENCE_OFFLINE_MS
  const rows = await db.select({
    c: s.presenceClient,
    callsign: s.member.callsign,
    rankId: s.member.rankId,
    superuser: s.member.isSuperuser,
    seen: s.memberPresence.lastSeenAt,
    active: s.memberPresence.lastActiveAt,
  }).from(s.presenceClient)
    .innerJoin(s.member, eq(s.member.id, s.presenceClient.memberId))
    .leftJoin(s.memberPresence, eq(s.memberPresence.memberId, s.presenceClient.memberId))
    .where(and(gte(s.presenceClient.lastSeenAt, cut), eq(s.member.kind, 'person'), isNull(s.member.dischargedOn)))
  const byMember = new Map<number, typeof rows>()
  for (const r of rows) byMember.set(r.c.memberId, [...(byMember.get(r.c.memberId) ?? []), r])
  const ids = [...byMember.keys()]
  const trails = settings.place && ids.length
    ? await db.select().from(s.presenceTrail).where(and(inArray(s.presenceTrail.memberId, ids), gte(s.presenceTrail.at, cut))).orderBy(desc(s.presenceTrail.at))
    : []
  const views = ids.length
    ? await db.select({ viewerId: s.devViewAs.viewerId, callsign: s.member.callsign }).from(s.devViewAs)
        .innerJoin(s.member, eq(s.member.id, s.devViewAs.memberId))
        .where(and(inArray(s.devViewAs.viewerId, ids), isNull(s.devViewAs.endedAt), gt(s.devViewAs.expiresAt, now)))
    : []
  const viewAs = new Map(views.map(v => [v.viewerId, v.callsign]))
  const ranks = ids.length ? await loadRanks(db) : null
  const iso = (d: Date) => d.toISOString()
  const people: PresencePerson[] = ids.map((id) => {
    const list = byMember.get(id)!
    const first = list[0]!
    const open = list.filter(r => r.c.lastSeenAt.getTime() >= alive)
    // Der zuletzt benutzte Tab bestimmt Ort und Gerät
    const main = [...(open.length ? open : list)].sort((a, b) => (b.c.lastActiveAt?.getTime() ?? 0) - (a.c.lastActiveAt?.getTime() ?? 0) || b.c.lastSeenAt.getTime() - a.c.lastSeenAt.getTime())[0]!.c
    const lastSeen = new Date(Math.max(...list.map(r => r.c.lastSeenAt.getTime())))
    const state = presenceState({ lastSeenAt: first.seen ?? lastSeen, lastActiveAt: first.active ?? null }, now)
    return {
      id,
      callsign: first.callsign,
      rank: rankView(first.rankId ? ranks!.byId.get(first.rankId) : null),
      superuser: first.superuser,
      state,
      lastSeenAt: iso(first.seen ?? lastSeen),
      startedAt: iso(new Date(Math.min(...list.map(r => r.c.startedAt.getTime())))),
      place: main.path ? { path: main.path, tab: main.tab, at: iso(main.placeSince ?? main.lastSeenAt) } : null,
      tabs: open.length,
      typing: state !== 'offline' && open.some(r => r.c.typing),
      device: main.device,
      browser: main.browser,
      os: main.os,
      viewport: main.viewport,
      app: main.app,
      old: open.some(r => !!r.c.build && !!serverBuild && r.c.build !== serverBuild),
      nudged: open.some(r => !!r.c.nudgedAt && r.c.build !== serverBuild),
      errors: list.reduce((n, r) => n + r.c.errors, 0),
      viewAs: viewAs.get(id) ?? null,
      trail: trails.filter(t => t.memberId === id).slice(0, 15).map(t => ({ path: t.path, tab: t.tab, at: iso(t.at) })),
    }
  }).sort((a, b) => PRESENCE_ORDER[a.state] - PRESENCE_ORDER[b.state] || a.callsign.localeCompare(b.callsign, 'de'))

  /* Missionstitel für Orte und Spuren */
  const missionIds = [...new Set(people.flatMap(p => [p.place?.path ?? null, ...p.trail.map(t => t.path)]).map(presenceMissionId).filter((x): x is number => x != null))]
  const missions: Record<number, string> = {}
  if (missionIds.length) {
    for (const m of await db.select({ id: s.mission.id, title: s.mission.title }).from(s.mission).where(inArray(s.mission.id, missionIds))) missions[m.id] = m.title
  }
  const [running] = await db.select({ id: s.mission.id, title: s.mission.title }).from(s.mission)
    .where(and(eq(s.mission.status, 'published'), lt(s.mission.startsAt, now), or(isNull(s.mission.closedAt), gt(s.mission.closedAt, now)))).limit(1)
  const [next] = running
    ? []
    : await db.select({ id: s.mission.id, title: s.mission.title, startsAt: s.mission.startsAt }).from(s.mission)
        .where(and(eq(s.mission.status, 'published'), gt(s.mission.startsAt, now))).orderBy(s.mission.startsAt).limit(1)

  /* Verlauf: 24 Stunden je Viertelstunde, dazu der Schnitt derselben Uhrzeit an den sieben Tagen davor */
  const dayMs = 86_400_000
  const end = presenceBucket(now).getTime()
  const start = end - dayMs + PRESENCE_SAMPLE_MS
  const samples = await db.select().from(s.presenceSample).where(gte(s.presenceSample.bucket, new Date(start - 7 * dayMs)))
  const byBucket = new Map(samples.map(x => [x.bucket.getTime(), x.present]))
  const chart: PresenceBoard['chart'] = []
  for (let t = start; t <= end; t += PRESENCE_SAMPLE_MS) {
    const prev = [1, 2, 3, 4, 5, 6, 7].map(d => byBucket.get(t - d * dayMs)).filter((x): x is number => x != null)
    chart.push({ at: iso(new Date(t)), present: byBucket.get(t) ?? 0, avg: prev.length ? Math.round(prev.reduce((a, b) => a + b, 0) / prev.length * 10) / 10 : null })
  }
  const peak = chart.reduce((best, c) => (c.present > best.present ? c : best), { at: '', present: 0, avg: null as number | null })
  const [day] = await db.select({ n: count() }).from(s.memberPresence).where(gte(s.memberPresence.lastSeenAt, new Date(now.getTime() - dayMs)))

  const viewLog = settings.log
    ? await db.select({ callsign: s.member.callsign, at: s.auditLog.at }).from(s.auditLog)
        .innerJoin(s.member, eq(s.member.id, s.auditLog.actorId))
        .where(eq(s.auditLog.action, 'dev.presence.view')).orderBy(desc(s.auditLog.at)).limit(6)
    : []

  return {
    now: iso(now),
    settings,
    people,
    missions,
    mission: { running: running ?? null, next: next ? { id: next.id, title: next.title, startsAt: iso(next.startsAt) } : null },
    chart,
    day: { people: day?.n ?? 0, peak: peak.present, peakAt: peak.at || null },
    views: viewLog.map(v => ({ callsign: v.callsign, at: iso(v.at) })),
  }
}

/** 01 Übersicht: Kachel „Im Portal“ */
export async function loadPresenceSummary(db: Database, serverBuild: string, now = new Date()) {
  const alive = new Date(now.getTime() - PRESENCE_OFFLINE_MS)
  const rows = await db.select({ seen: s.memberPresence.lastSeenAt, active: s.memberPresence.lastActiveAt }).from(s.memberPresence)
    .innerJoin(s.member, eq(s.member.id, s.memberPresence.memberId))
    .where(and(gte(s.memberPresence.lastSeenAt, alive), eq(s.member.kind, 'person'), isNull(s.member.dischargedOn)))
  const states = rows.map(r => presenceState({ lastSeenAt: r.seen, lastActiveAt: r.active }, now))
  const old = serverBuild
    ? await db.selectDistinct({ id: s.presenceClient.memberId }).from(s.presenceClient)
        .where(and(gte(s.presenceClient.lastSeenAt, alive), ne(s.presenceClient.build, ''), ne(s.presenceClient.build, serverBuild)))
    : []
  return {
    online: states.filter(x => x === 'online').length,
    idle: states.filter(x => x === 'idle').length,
    old: old.length,
  }
}

/** DSGVO-Auskunft: offene Tabs und Spur einer Person */
export async function presenceOfMember(db: Db, memberId: number) {
  const clients = await db.select().from(s.presenceClient).where(eq(s.presenceClient.memberId, memberId))
  const trail = await db.select().from(s.presenceTrail).where(eq(s.presenceTrail.memberId, memberId)).orderBy(desc(s.presenceTrail.at))
  return { clients, trail }
}

/**
 * Daten für 05.3 Serverstatus (Mitglieder), die öffentliche Seite /status, Dashboard und Lexikon.
 * Öffentlich: nur Zustand, Verlauf, Verfügbarkeit und Meldungen – keine Adressen, keine Namen, keine Fehlertexte.
 */
import { and, asc, eq, gte, inArray, isNull, or, schema as s, sql } from '@eudef/db'
import {
  availability, dailyHistory, type HistoryDay, noticeEnd, type NoticeKind, noticePhase, type NoticePhase, overallState, type OverallState,
  sortNotices, STATUS_HISTORY_DAYS, STATUS_SERVICE_LABEL, STATUS_SERVICES, type StatusSample, type StatusServiceKey, type StatusState,
} from '@eudef/domain'
import type { Db } from '../people.ts'
import { loadStatusSettings } from './settings.ts'

export type StatusAudience = 'public' | 'member' | 'manager'

export interface ServiceView {
  key: StatusServiceKey
  label: string
  state: StatusState
  since: string
  checkedAt: string | null
  latencyMs: number | null
  info: Record<string, unknown>
  /** Nur für die Leitung */
  error: string | null
  history: HistoryDay[]
  availability: number | null
}

export interface NoticeView {
  id: number
  kind: NoticeKind
  title: string
  body: string
  services: StatusServiceKey[]
  startsAt: string
  endsAt: string | null
  resolvedAt: string | null
  /** Tatsächliches Ende (behoben oder geplantes Ende vorbei) */
  endedAt: string | null
  phase: NoticePhase
  auto: boolean
  discordPost: boolean
  notifyAll: boolean
  author: string | null
  updates: { id: number, at: string, text: string, author: string | null }[]
}

/** Messwerte der letzten Tage, je Stunde und Zustand gezählt (die Stunden passen auf Berliner Tage) */
async function hourlySamples(db: Db, now: Date): Promise<Map<string, StatusSample[]>> {
  const from = new Date(now.getTime() - (STATUS_HISTORY_DAYS + 1) * 86_400_000)
  const hour = sql<string>`DATE_FORMAT(${s.statusSample.at}, '%Y-%m-%d %H:00:00')`
  const rows = await db.select({ service: s.statusSample.service, state: s.statusSample.state, hour, n: sql<number>`COUNT(*)` })
    .from(s.statusSample).where(gte(s.statusSample.at, from))
    .groupBy(s.statusSample.service, s.statusSample.state, hour)
  const out = new Map<string, StatusSample[]>()
  for (const r of rows) {
    const list = out.get(r.service) ?? []
    list.push({ at: new Date(`${String(r.hour).replace(' ', 'T')}Z`), state: r.state, count: Number(r.n) })
    out.set(r.service, list)
  }
  return out
}

/** Kennzahlen je Zielgruppe filtern */
function infoFor(key: StatusServiceKey, info: Record<string, unknown>, audience: StatusAudience, opts: { showCount: boolean, playerList: boolean }, callsigns: Map<string, number>, myId: number | null) {
  if (audience === 'public') {
    if (key === 'teamspeak' && opts.showCount) return { online: info.online ?? null }
    if (key === 'gameserver') return { players: info.players ?? null, max: info.max ?? null }
    return {}
  }
  const out: Record<string, unknown> = { ...info }
  if (key === 'teamspeak' && !opts.showCount) delete out.online
  if (key === 'gameserver') {
    const names = Array.isArray(info.playerNames) && opts.playerList ? info.playerNames as string[] : null
    out.playerNames = names
      ? names.map((name) => {
          const lower = name.toLowerCase()
          let memberId: number | null = null
          for (const [cs, id] of callsigns) {
            if (cs.length >= 3 && lower.includes(cs)) {
              memberId = id
              break
            }
          }
          return { name, member: memberId !== null, me: memberId !== null && memberId === myId }
        })
      : null
  }
  if (key === 'skilltree') {
    const cert = info.cert as { until?: string | null } | undefined
    out.certUntil = cert?.until ?? null
    delete out.cert
  }
  return out
}

export async function loadNotices(db: Db, audience: StatusAudience, now = new Date(), opts: { days?: number } = {}): Promise<NoticeView[]> {
  const since = new Date(now.getTime() - (opts.days ?? STATUS_HISTORY_DAYS) * 86_400_000)
  const rows = await db.select({ n: s.statusNotice, author: s.member.callsign }).from(s.statusNotice)
    .leftJoin(s.member, eq(s.member.id, s.statusNotice.createdById))
    .where(or(isNull(s.statusNotice.resolvedAt), gte(s.statusNotice.startsAt, since), gte(s.statusNotice.resolvedAt, since)))
  const visible = rows.filter(r => noticePhase(r.n, now) !== 'past' || (noticeEnd(r.n, now) ?? r.n.startsAt) >= since)
  const ids = visible.map(r => r.n.id)
  const updates = ids.length
    ? await db.select({ u: s.statusNoticeUpdate, author: s.member.callsign }).from(s.statusNoticeUpdate)
        .leftJoin(s.member, eq(s.member.id, s.statusNoticeUpdate.authorId))
        .where(inArray(s.statusNoticeUpdate.noticeId, ids)).orderBy(asc(s.statusNoticeUpdate.at), asc(s.statusNoticeUpdate.id))
    : []
  const sorted = sortNotices(visible.map(r => ({ ...r.n, author: r.author })), now)
  return sorted.map((n) => {
    const end = noticeEnd(n, now)
    return {
      id: n.id,
      kind: n.kind,
      title: n.title,
      body: n.body,
      services: n.services.filter((k): k is StatusServiceKey => (STATUS_SERVICES as readonly string[]).includes(k)),
      startsAt: n.startsAt.toISOString(),
      endsAt: n.endsAt?.toISOString() ?? null,
      resolvedAt: n.resolvedAt?.toISOString() ?? null,
      endedAt: end?.toISOString() ?? null,
      phase: noticePhase(n, now),
      auto: n.auto,
      discordPost: audience === 'manager' ? n.discordPost : false,
      notifyAll: audience === 'manager' ? n.notifyAll : false,
      author: audience === 'public' ? null : n.author,
      updates: updates.filter(u => u.u.noticeId === n.id).map(u => ({ id: u.u.id, at: u.u.at.toISOString(), text: u.u.text, author: audience === 'public' ? null : u.author })),
    }
  })
}

export interface StatusPageView {
  checkedAt: string | null
  overall: OverallState
  services: ServiceView[]
  notices: NoticeView[]
  publicPage: boolean
}

/** Ganze Statusseite für Mitglieder, Leitung oder Gäste */
export async function statusPage(db: Db, audience: StatusAudience, viewer: { memberId: number | null } = { memberId: null }, now = new Date()): Promise<StatusPageView> {
  const st = await loadStatusSettings(db)
  const rows = await db.select().from(s.statusService)
  const samples = await hourlySamples(db, now)
  const callsigns = new Map<string, number>()
  if (audience !== 'public' && rows.some(r => r.key === 'gameserver')) {
    const ms = await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member)
      .where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn)))
    for (const m of ms) callsigns.set(m.callsign.toLowerCase(), m.id)
  }
  const services: ServiceView[] = STATUS_SERVICES.flatMap((key) => {
    const r = rows.find(x => x.key === key)
    if (!r) return []
    const smp = samples.get(key) ?? []
    return [{
      key,
      label: STATUS_SERVICE_LABEL[key],
      state: r.state,
      since: r.since.toISOString(),
      checkedAt: r.checkedAt?.toISOString() ?? null,
      latencyMs: audience === 'public' ? null : r.latencyMs,
      info: infoFor(key, r.info ?? {}, audience, { showCount: st.teamspeak.showCount, playerList: st.gameserver.playerList }, callsigns, viewer.memberId),
      error: audience === 'manager' ? r.error : null,
      history: dailyHistory(smp, now),
      availability: availability(smp),
    }]
  })
  const checked = rows.map(r => r.checkedAt).filter((d): d is Date => Boolean(d)).sort((a, b) => b.getTime() - a.getTime())[0] ?? null
  return {
    checkedAt: checked?.toISOString() ?? null,
    overall: overallState(services.map(x => x.state)),
    services,
    notices: await loadNotices(db, audience, now),
    publicPage: st.public,
  }
}

/** Kurzfassung für Dashboard und Lexikon: Zustand und zwei Kennzahlen je Dienst, laufende Meldungen */
export async function statusSummary(db: Db, now = new Date()) {
  const rows = await db.select().from(s.statusService)
  const st = await loadStatusSettings(db)
  const all = await loadNotices(db, 'member', now, { days: 1 })
  const notices = all.filter(n => n.phase === 'active')
  // Geplante Wartungen der nächsten 24 Stunden (für das Statussymbol im Seitenkopf)
  const planned = all.filter(n => n.phase === 'planned' && n.kind === 'maintenance' && Date.parse(n.startsAt) - now.getTime() <= 86_400_000)
  return {
    overall: overallState(rows.map(r => r.state)),
    services: STATUS_SERVICES.flatMap((key) => {
      const r = rows.find(x => x.key === key)
      if (!r) return []
      const info = r.info ?? {}
      return [{
        key,
        label: STATUS_SERVICE_LABEL[key],
        state: r.state,
        since: r.since.toISOString(),
        online: key === 'teamspeak' && st.teamspeak.showCount ? (info.online as number | undefined) ?? null : null,
        players: key === 'gameserver' ? (info.players as number | undefined) ?? null : null,
        max: key === 'gameserver' ? (info.max as number | undefined) ?? null : null,
        map: key === 'gameserver' ? (info.map as string | undefined) ?? null : null,
      }]
    }),
    notices: notices.map(n => ({ id: n.id, kind: n.kind, title: n.title, services: n.services, startsAt: n.startsAt, endsAt: n.endsAt })),
    planned: planned.map(n => ({ id: n.id, title: n.title, services: n.services, startsAt: n.startsAt, endsAt: n.endsAt })),
  }
}

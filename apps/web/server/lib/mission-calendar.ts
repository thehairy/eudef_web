/**
 * Kalender zur Missionsvorplanung (WUN-49, 02.3 Kalender; Regeln in @eudef/domain mission-calendar.ts).
 * - Alle Mitglieder sehen Genehmigtes, Missionen und Sperrtage. Mit „Missionen erstellen“ sieht man fremde Anträge
 *   nur als „Angefragt“ (Zeit belegt); Details sehen Antragsteller, Hauptzeus, Bauer und die Vorplanung.
 * - Mit „Missionen erstellen“ beantragt man Einträge; mit „Missionsvorplanung“ (mission.plan) ist ein Eintrag sofort
 *   genehmigt, und man genehmigt, verschiebt, tauscht, sagt ab und legt Sperrtage an.
 * - Genehmigte Einträge verschieben oder tauschen Eigentümer nur per Änderungsantrag; absagen dürfen sie selbst.
 * - Aus einem genehmigten Eintrag entsteht im Assistenten eine Mission (missionId). Missionen ohne Eintrag erscheinen
 *   trotzdem im Kalender und belegen ihre Zeit.
 */
import { and, asc, eq, gte, inArray, isNotNull, isNull, schema as s } from '@eudef/db'
import {
  berlinDate, canPlanMissions, canRequestPlans, clashMessage, type EventType, findClashes, germanDay, isIsoDay, localRange,
  MISSION_CALENDAR_SETTING, type MissionCalendarSettings, mayPlanType, normalizeMissionCalendarSettings, ownsPlan,
  type OutcomeInput, type PastKind, pastKind, PLAN_LIMITS, type PlanOccupant, type PlanStatItem, type PlanStatus,
  planUntil, slotError, statKind, timeSpan, toBerlin,
} from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import { sortByName } from './mission-admin.ts'
import { notifyMembers, resolveAudience } from './notifications.ts'
import type { Db } from './people.ts'

export interface CalendarViewer extends Actor { permissions: readonly string[], isSuperuser: boolean }

type PlanRow = typeof s.missionPlan.$inferSelect
type BlockRow = typeof s.missionPlanBlock.$inferSelect

const LINK = (id: number) => `/portal/kalender?eintrag=${id}`

/* ── Einstellungen ─────────────────────────────────────────────────────────── */

export async function loadCalendarSettings(db: Db): Promise<MissionCalendarSettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, MISSION_CALENDAR_SETTING)).limit(1)
  return normalizeMissionCalendarSettings(row?.value)
}

export async function saveCalendarSettings(db: Db, actor: Actor, input: { until: string | null }): Promise<MissionCalendarSettings> {
  if (input.until !== null && !isIsoDay(input.until)) throw new ServiceError('Bitte ein gültiges Datum wählen.')
  const value: MissionCalendarSettings = { until: input.until }
  await db.insert(s.setting).values({ key: MISSION_CALENDAR_SETTING, value, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'missionCalendar.settings', entity: 'setting', entityId: MISSION_CALENDAR_SETTING, data: { ...value } })
  return value
}

/* ── Laden ─────────────────────────────────────────────────────────────────── */

const SHOWN_MISSION = ['published', 'ended', 'cancelled'] as const
/** Missionen, die Zeit belegen (laufend geplant oder wartend auf Genehmigung) */
const BUSY_MISSION = new Set(['published', 'pending_approval'])

interface MissionLite {
  id: number
  eventNo: number | null
  type: EventType
  status: string
  title: string
  startsAt: Date
  endsAt: Date
  aborted: boolean
  mapId: number | null
  mapName: string
  loadoutId: number | null
  builderId: number | null
  zeusId: number | null
}

const localMinute = (d: Date) => {
  const b = toBerlin(d)
  return Date.UTC(b.year, b.month - 1, b.day) / 60_000 + b.hour * 60 + b.minute
}
const hhmm = (d: Date) => {
  const b = toBerlin(d)
  return `${String(b.hour).padStart(2, '0')}:${String(b.minute).padStart(2, '0')}`
}

interface World {
  plans: PlanRow[]
  blocks: BlockRow[]
  missions: Map<number, MissionLite>
  names: Map<number, string>
  maps: Map<number, string>
  loadouts: Map<number, string>
  settings: MissionCalendarSettings
}

async function loadWorld(db: Db, missionIds: 'all' | 'busy' = 'all'): Promise<World> {
  const statuses = missionIds === 'all' ? [...SHOWN_MISSION, 'pending_approval'] as const : ['published', 'pending_approval'] as const
  const [plans, blocks, missions, maps, loadouts, settings] = await Promise.all([
    db.select().from(s.missionPlan).orderBy(asc(s.missionPlan.day), asc(s.missionPlan.startTime), asc(s.missionPlan.id)),
    db.select().from(s.missionPlanBlock).orderBy(asc(s.missionPlanBlock.day)),
    db.select({
      id: s.mission.id, eventNo: s.mission.eventNo, type: s.mission.type, status: s.mission.status, title: s.mission.title,
      startsAt: s.mission.startsAt, endsAt: s.mission.endsAt, abortedAt: s.mission.abortedAt, mapId: s.mission.mapId,
      mapName: s.mission.mapName, loadoutId: s.mission.loadoutId, builderId: s.mission.builderId,
    }).from(s.mission).where(inArray(s.mission.status, [...statuses])),
    db.select({ id: s.catalogMap.id, name: s.catalogMap.name }).from(s.catalogMap),
    db.select({ id: s.catalogLoadout.id, name: s.catalogLoadout.name }).from(s.catalogLoadout),
    loadCalendarSettings(db),
  ])
  const linked = plans.map(p => p.missionId).filter((x): x is number => x !== null)
  const extra = linked.filter(id => !missions.some(m => m.id === id))
  const more = extra.length
    ? await db.select({
        id: s.mission.id, eventNo: s.mission.eventNo, type: s.mission.type, status: s.mission.status, title: s.mission.title,
        startsAt: s.mission.startsAt, endsAt: s.mission.endsAt, abortedAt: s.mission.abortedAt, mapId: s.mission.mapId,
        mapName: s.mission.mapName, loadoutId: s.mission.loadoutId, builderId: s.mission.builderId,
      }).from(s.mission).where(inArray(s.mission.id, extra))
    : []
  const all = [...missions, ...more]
  const zeus = all.length
    ? await db.select({ missionId: s.missionZeus.missionId, memberId: s.missionZeus.memberId }).from(s.missionZeus)
        .where(and(inArray(s.missionZeus.missionId, all.map(m => m.id)), eq(s.missionZeus.position, 1)))
    : []
  const zeusOf = new Map(zeus.map(z => [z.missionId, z.memberId]))
  const ids = new Set<number>()
  for (const p of plans) for (const x of [p.mainZeusId, p.builderId, p.createdById, p.decidedById]) if (x) ids.add(x)
  for (const m of all) {
    if (m.builderId) ids.add(m.builderId)
    const z = zeusOf.get(m.id)
    if (z) ids.add(z)
  }
  const people = ids.size ? await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, [...ids])) : []
  return {
    plans,
    blocks,
    missions: new Map(all.map(m => [m.id, { ...m, aborted: !!m.abortedAt, zeusId: zeusOf.get(m.id) ?? null }])),
    names: new Map(people.map(p => [p.id, p.callsign])),
    maps: new Map(maps.map(m => [m.id, m.name])),
    loadouts: new Map(loadouts.map(l => [l.id, l.name])),
    settings,
  }
}

const isLive = (p: PlanRow) => p.status === 'pending' || p.status === 'approved'

/** Zeitraum, den ein Eintrag belegt: bei verknüpfter Mission die der Mission */
function planRange(p: PlanRow, w: World): [number, number] | null {
  const m = p.missionId ? w.missions.get(p.missionId) : null
  if (m) return [localMinute(m.startsAt), localMinute(m.endsAt)]
  return localRange(p.day, p.startTime, p.endTime)
}

/** Belegt der Eintrag Zeit? Offen oder genehmigt, und eine verknüpfte Mission ist nicht abgesagt */
function planBusy(p: PlanRow, w: World): boolean {
  if (!isLive(p)) return false
  const m = p.missionId ? w.missions.get(p.missionId) : null
  return !m || m.status !== 'cancelled'
}

function occupants(w: World, viewer: CalendarViewer): PlanOccupant[] {
  const plan = canPlanMissions(viewer)
  const label = (p: PlanRow, range: [number, number], what = '') => {
    const shown = p.status === 'approved' || plan || ownsPlan(viewer, p)
    const span = spanOf(range)
    return shown ? `„${p.title}“ ${span}${what}` : `einem Antrag ${span}`
  }
  const out: PlanOccupant[] = []
  const linked = new Set<number>()
  for (const p of w.plans) {
    if (p.missionId) linked.add(p.missionId)
    if (!planBusy(p, w)) continue
    const r = planRange(p, w)
    if (r) out.push({ key: `p${p.id}`, planId: p.id, label: label(p, r), range: r })
    if (p.changeKind === 'move' && p.changeDay && p.changeStart && p.changeEnd) {
      const c = localRange(p.changeDay, p.changeStart, p.changeEnd)
      if (c) out.push({ key: `c${p.id}`, planId: p.id, label: label(p, c, ' (beantragte Verschiebung)'), range: c })
    }
  }
  for (const m of w.missions.values()) {
    if (linked.has(m.id) || !BUSY_MISSION.has(m.status)) continue
    out.push({ key: `m${m.id}`, planId: null, label: `der Mission „${m.title}“ ${hhmm(m.startsAt)}–${hhmm(m.endsAt)}`, range: [localMinute(m.startsAt), localMinute(m.endsAt)] })
  }
  return out
}

function spanOf(r: [number, number]): string {
  const t = (x: number) => {
    const m = ((x % 1440) + 1440) % 1440
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  }
  return timeSpan(t(r[0]), t(r[1]))
}

function ctx(w: World, viewer: CalendarViewer, today: string, skip: number[] = []) {
  return {
    today,
    until: planUntil(w.settings, today),
    blockedDays: new Set(w.blocks.map(b => b.day)),
    occupants: occupants(w, viewer),
    skipPlanIds: skip,
  }
}

export const berlinToday = (now = new Date()) => berlinDate(now) as string

/* ── Ansicht ──────────────────────────────────────────────────────────────── */

export interface CalPerson { id: number, name: string }

export interface CalItem {
  /** „p12“ = Eintrag 12, „m40“ = Mission 40 ohne Eintrag */
  key: string
  planId: number | null
  missionId: number | null
  eventNo: number | null
  day: string
  start: string
  end: string
  type: EventType
  title: string
  zeus: CalPerson | null
  builder: CalPerson | null
  mapId: number | null
  mapName: string
  map: string
  loadoutId: number | null
  loadout: string
  comment: string
  /** Eintragsstatus; null = Mission ohne Kalendereintrag */
  status: PlanStatus | null
  statusNote: string
  mission: { status: string, aborted: boolean } | null
  past: PastKind | null
  /** Fremder Antrag: nur „Angefragt“ mit Zeit */
  masked: boolean
  mine: boolean
  change: null | { kind: 'move', day: string, start: string, end: string } | { kind: 'swap', withId: number, withTitle: string, withDay: string }
  log: { at: string, who: string, text: string }[]
  can: {
    edit: boolean
    editZeus: boolean
    move: boolean
    /** Ohne Vorplanung wird aus Verschieben/Tauschen ein Antrag */
    moveNeedsApproval: boolean
    swap: boolean
    cancel: boolean
    decide: boolean
    decideChange: boolean
    withdrawChange: boolean
    createMission: boolean
    retry: boolean
  }
}

const NO_CAN: CalItem['can'] = { edit: false, editZeus: false, move: false, moveNeedsApproval: false, swap: false, cancel: false, decide: false, decideChange: false, withdrawChange: false, createMission: false, retry: false }

function person(w: World, id: number | null): CalPerson | null {
  return id ? { id, name: w.names.get(id) ?? 'Ehemaliges Mitglied' } : null
}

function planItem(p: PlanRow, w: World, viewer: CalendarViewer, today: string, logs: Map<number, CalItem['log']>): CalItem | null {
  const plan = canPlanMissions(viewer)
  const mine = ownsPlan(viewer, p)
  const request = canRequestPlans(viewer)
  if (p.status === 'rejected' && !plan && !mine) return null
  if (p.status === 'pending' && !plan && !mine && !request) return null
  const masked = p.status === 'pending' && !plan && !mine
  const m = p.missionId ? w.missions.get(p.missionId) ?? null : null
  const day = m ? berlinDate(m.startsAt) as string : p.day
  const start = m ? hhmm(m.startsAt) : p.startTime
  const end = m ? hhmm(m.endsAt) : p.endTime
  const outcome: OutcomeInput = { day, status: p.status, mission: m ? { status: m.status, aborted: m.aborted } : null }
  const future = day >= today
  const free = future && isLive(p) && !m
  let change: CalItem['change'] = null
  if (p.changeKind === 'move' && p.changeDay && p.changeStart && p.changeEnd) change = { kind: 'move', day: p.changeDay, start: p.changeStart, end: p.changeEnd }
  if (p.changeKind === 'swap' && p.changeSwapId) {
    const o = w.plans.find(x => x.id === p.changeSwapId)
    if (o) change = { kind: 'swap', withId: o.id, withTitle: o.title, withDay: o.day }
  }
  if (change && !plan && !mine) change = null
  if (masked) {
    return {
      key: `p${p.id}`, planId: p.id, missionId: null, eventNo: null, day, start, end, type: p.type, title: 'Angefragt', zeus: null, builder: null,
      mapId: null, mapName: '', map: '', loadoutId: null, loadout: '', comment: '', status: 'pending', statusNote: '', mission: null, past: null,
      masked: true, mine: false, change: null, log: [], can: NO_CAN,
    }
  }
  const canTouch = (plan || mine) && free
  return {
    key: `p${p.id}`,
    planId: p.id,
    missionId: m?.id ?? null,
    eventNo: m?.eventNo ?? null,
    day,
    start,
    end,
    type: m?.type ?? p.type,
    title: m?.title ?? p.title,
    zeus: person(w, m ? m.zeusId ?? p.mainZeusId : p.mainZeusId),
    builder: person(w, m ? m.builderId : p.builderId),
    mapId: p.mapId,
    mapName: p.mapName,
    map: m ? (m.mapId ? w.maps.get(m.mapId) ?? m.mapName : m.mapName) : (p.mapId ? w.maps.get(p.mapId) ?? p.mapName : p.mapName),
    loadoutId: p.loadoutId,
    loadout: (m ? m.loadoutId : p.loadoutId) ? w.loadouts.get((m ? m.loadoutId : p.loadoutId)!) ?? '' : '',
    comment: p.comment,
    status: p.status,
    statusNote: p.status === 'rejected' || p.status === 'cancelled' ? p.statusNote : '',
    mission: m ? { status: m.status, aborted: m.aborted } : null,
    past: pastKind(outcome, today),
    masked: false,
    mine,
    change,
    log: logs.get(p.id) ?? [],
    can: {
      edit: canTouch && !change,
      editZeus: canTouch && !change && (plan || p.status === 'pending'),
      move: canTouch && !change,
      moveNeedsApproval: !plan && p.status === 'approved',
      swap: canTouch && !change && p.status === 'approved',
      cancel: canTouch && !change,
      decide: plan && p.status === 'pending' && future,
      decideChange: plan && !!change,
      withdrawChange: !!change && (mine || plan),
      createMission: free && p.status === 'approved' && !change && (mine || plan) && viewer.permissions.includes('mission.create'),
      retry: mine && p.status === 'rejected',
    },
  }
}

function missionItem(m: MissionLite, w: World, today: string): CalItem {
  const day = berlinDate(m.startsAt) as string
  return {
    key: `m${m.id}`, planId: null, missionId: m.id, eventNo: m.eventNo, day, start: hhmm(m.startsAt), end: hhmm(m.endsAt), type: m.type, title: m.title,
    zeus: person(w, m.zeusId), builder: person(w, m.builderId), mapId: m.mapId, mapName: m.mapName,
    map: m.mapId ? w.maps.get(m.mapId) ?? m.mapName : m.mapName, loadoutId: m.loadoutId, loadout: m.loadoutId ? w.loadouts.get(m.loadoutId) ?? '' : '',
    comment: '', status: null, statusNote: '', mission: { status: m.status, aborted: m.aborted },
    past: pastKind({ day, status: null, mission: { status: m.status, aborted: m.aborted } }, today), masked: false, mine: false, change: null, log: [], can: NO_CAN,
  }
}

async function loadLogs(db: Db, planIds: number[], names: Map<number, string>): Promise<Map<number, CalItem['log']>> {
  const out = new Map<number, CalItem['log']>()
  if (!planIds.length) return out
  const rows = await db.select().from(s.missionPlanLog).where(inArray(s.missionPlanLog.planId, planIds)).orderBy(asc(s.missionPlanLog.at), asc(s.missionPlanLog.id))
  const missing = [...new Set(rows.map(r => r.actorId).filter((x): x is number => !!x && !names.has(x)))]
  if (missing.length) for (const p of await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, missing))) names.set(p.id, p.callsign)
  for (const r of rows) {
    const list = out.get(r.planId) ?? []
    list.push({ at: r.at.toISOString(), who: r.actorId ? names.get(r.actorId) ?? 'Ehemaliges Mitglied' : 'Portal', text: r.text })
    out.set(r.planId, list)
  }
  return out
}

/** Gesamter Kalender für eine Person (Einträge, Missionen, Sperrtage, Grenze, Rechte, Statistik-Rohdaten) */
export async function loadCalendar(db: Db, viewer: CalendarViewer, now = new Date()) {
  const today = berlinToday(now)
  const w = await loadWorld(db)
  const plan = canPlanMissions(viewer)
  const request = canRequestPlans(viewer)
  const logs = await loadLogs(db, w.plans.map(p => p.id), w.names)
  const items: CalItem[] = []
  const linked = new Set<number>()
  for (const p of w.plans) {
    if (p.missionId) linked.add(p.missionId)
    const it = planItem(p, w, viewer, today, logs)
    if (it) items.push(it)
  }
  for (const m of w.missions.values()) {
    if (linked.has(m.id) || m.status === 'pending_approval') continue
    items.push(missionItem(m, w, today))
  }
  items.sort((a, b) => a.day.localeCompare(b.day) || a.start.localeCompare(b.start))
  // Statistik je Hauptzeus (für alle mit „Missionen erstellen“): auch fremde Anträge zählen, ohne Details
  const stats: PlanStatItem[] = []
  if (request) {
    for (const p of w.plans) {
      const m = p.missionId ? w.missions.get(p.missionId) ?? null : null
      const day = m ? berlinDate(m.startsAt) as string : p.day
      const kind = statKind({ day, status: p.status, mission: m ? { status: m.status, aborted: m.aborted } : null }, today)
      if (kind) stats.push({ day, type: m?.type ?? p.type, zeus: person(w, m ? m.zeusId ?? p.mainZeusId : p.mainZeusId)?.name ?? null, builder: person(w, m ? m.builderId : p.builderId)?.name ?? null, kind })
    }
    for (const m of w.missions.values()) {
      if (linked.has(m.id) || m.status === 'pending_approval') continue
      const day = berlinDate(m.startsAt) as string
      const kind = statKind({ day, status: null, mission: { status: m.status, aborted: m.aborted } }, today)
      if (kind) stats.push({ day, type: m.type, zeus: person(w, m.zeusId)?.name ?? null, builder: person(w, m.builderId)?.name ?? null, kind })
    }
  }
  return {
    today,
    until: planUntil(w.settings, today),
    untilSet: w.settings.until !== null,
    items,
    blocks: w.blocks.map(b => ({ id: b.id, day: b.day, label: b.label, note: b.note })),
    stats,
    can: { plan, request, superuser: viewer.isSuperuser, training: mayPlanType(viewer, 'training'), drill: mayPlanType(viewer, 'drill') },
  }
}

/** Auswahllisten fürs Formular (nur mit „Missionen erstellen“ oder „Missionsvorplanung“) */
export async function calendarLists(db: Db) {
  const [maps, loadouts, members] = await Promise.all([
    db.select({ id: s.catalogMap.id, name: s.catalogMap.name }).from(s.catalogMap),
    db.select({ id: s.catalogLoadout.id, name: s.catalogLoadout.name }).from(s.catalogLoadout).orderBy(asc(s.catalogLoadout.sort)),
    db.select({ id: s.member.id, name: s.member.callsign }).from(s.member).where(and(eq(s.member.kind, 'person'), isNotNull(s.member.callsign))).orderBy(asc(s.member.callsign)),
  ])
  const active = await resolveAudience(db, null)
  const set = new Set(active)
  return { maps: sortByName(maps), loadouts, members: members.filter(m => set.has(m.id)) }
}

/* ── Ändern ───────────────────────────────────────────────────────────────── */

export interface PlanFields {
  type: EventType
  title: string
  mainZeusId: number | null
  builderId: number | null
  mapId: number | null
  mapName: string
  loadoutId: number | null
  comment: string
}

async function addLog(db: Db, planId: number, actorId: number | null, text: string) {
  await db.insert(s.missionPlanLog).values({ planId, actorId, text: text.slice(0, 300) })
}

async function planners(db: Db, except: number): Promise<number[]> {
  const ids = await resolveAudience(db, { careerIds: [], postIds: [], memberIds: [], permissions: ['mission.plan'] })
  return ids.filter(id => id !== except)
}

const owners = (p: PlanRow, except: number) => [...new Set([p.createdById, p.mainZeusId, p.builderId].filter((x): x is number => !!x && x !== except))]

async function tell(db: Db, ids: number[], title: string, body: string, planId: number) {
  if (ids.length) await notifyMembers(db, ids, { title, body, link: LINK(planId) })
}

function checkFields(v: CalendarViewer, f: PlanFields): PlanFields {
  const title = f.title.trim()
  const mapName = f.mapId ? '' : f.mapName.trim()
  const errors: string[] = []
  if (!title) errors.push('Titel fehlt.')
  if (title.length > PLAN_LIMITS.title) errors.push(`Titel: höchstens ${PLAN_LIMITS.title} Zeichen.`)
  if (!f.mainZeusId) errors.push('Hauptzeus fehlt.')
  if (!f.mapId && !mapName) errors.push('Karte fehlt.')
  if (mapName.length > PLAN_LIMITS.mapName) errors.push('Karte: zu lang.')
  if (f.comment.length > PLAN_LIMITS.comment) errors.push(`Kommentar: höchstens ${PLAN_LIMITS.comment} Zeichen.`)
  if (!mayPlanType(v, f.type)) errors.push(f.type === 'training' ? 'Ausbildungen planen nur Personen mit „Ausbildungen erstellen“.' : 'Manöver planen nur Personen mit „Manöver erstellen“.')
  if (errors.length) throw new ServiceError(errors.join(' '))
  return { ...f, title, mapName, comment: f.comment.trim() }
}

async function refsExist(db: Db, f: PlanFields) {
  const ids = [f.mainZeusId, f.builderId].filter((x): x is number => !!x)
  if (ids.length) {
    const found = await db.select({ id: s.member.id }).from(s.member).where(inArray(s.member.id, ids))
    if (found.length !== new Set(ids).size) throw new ServiceError('Unbekannte Person.')
  }
  if (f.mapId && !(await db.select({ id: s.catalogMap.id }).from(s.catalogMap).where(eq(s.catalogMap.id, f.mapId))).length) throw new ServiceError('Unbekannte Karte.')
  if (f.loadoutId && !(await db.select({ id: s.catalogLoadout.id }).from(s.catalogLoadout).where(eq(s.catalogLoadout.id, f.loadoutId))).length) throw new ServiceError('Unbekannte Ausrüstung.')
}

const at = (day: string, start: string, end: string) => `${germanDay(day)} ${timeSpan(start, end)}`

export async function createPlan(db: Db, v: CalendarViewer, input: PlanFields & { day: string, start: string, end: string }, now = new Date()) {
  if (!canRequestPlans(v)) throw new ServiceError('Vorplanen nur mit „Missionen erstellen“.', 403)
  const f = checkFields(v, input)
  await refsExist(db, f)
  const today = berlinToday(now)
  const w = await loadWorld(db, 'busy')
  const err = slotError(input, ctx(w, v, today))
  if (err) throw new ServiceError(err)
  const plan = canPlanMissions(v)
  const [r] = await db.insert(s.missionPlan).values({
    day: input.day, startTime: input.start, endTime: input.end, ...f, status: plan ? 'approved' : 'pending',
    decidedById: plan ? v.id : null, decidedAt: plan ? now : null, createdById: v.id,
  }).$returningId()
  const id = r!.id
  await addLog(db, id, v.id, plan ? 'eingetragen und genehmigt' : 'beantragt')
  const when = at(input.day, input.start, input.end)
  if (plan) {
    if (f.mainZeusId && f.mainZeusId !== v.id) await tell(db, [f.mainZeusId], 'Mission vorgeplant', `„${f.title}“ am ${when} steht im Kalender, mit dir als Hauptzeus (verantwortlich).`, id)
    if (f.builderId && f.builderId !== v.id && f.builderId !== f.mainZeusId) await tell(db, [f.builderId], 'Mission vorgeplant', `„${f.title}“ am ${when} steht im Kalender, mit dir als Missionsbauer.`, id)
  }
  else {
    await tell(db, await planners(db, v.id), 'Neuer Kalender-Antrag', `${v.callsign} möchte „${f.title}“ am ${when} vorplanen.`, id)
  }
  return { id, status: plan ? 'approved' as const : 'pending' as const }
}

export type PlanAction
  = | { action: 'edit', fields: PlanFields }
    | { action: 'approve' }
    | { action: 'reject', note: string }
    | { action: 'cancel', note: string }
    | { action: 'move', day: string, start: string, end: string }
    | { action: 'swap', withId: number }
    | { action: 'approveChange' }
    | { action: 'rejectChange', note: string }
    | { action: 'withdrawChange' }
    | { action: 'retry', day: string, start: string, end: string }

async function getPlan(db: Db, id: number): Promise<PlanRow> {
  const [p] = await db.select().from(s.missionPlan).where(eq(s.missionPlan.id, id)).limit(1)
  if (!p) throw new ServiceError('Eintrag nicht gefunden.', 404)
  return p
}

const clearChange = { changeKind: null, changeDay: null, changeStart: null, changeEnd: null, changeSwapId: null, changeById: null } as const

export async function planAction(db: Db, v: CalendarViewer, id: number, a: PlanAction, now = new Date()) {
  const p = await getPlan(db, id)
  const plan = canPlanMissions(v)
  const mine = ownsPlan(v, p)
  const today = berlinToday(now)
  const w = await loadWorld(db, 'busy')
  if (!plan && !mine) throw new ServiceError('Nur Antragsteller, Hauptzeus, Missionsbauer und die Vorplanung ändern diesen Eintrag.', 403)
  const open = isLive(p) && !p.missionId && p.day >= today
  const needOpen = () => {
    if (!open) throw new ServiceError(p.missionId ? 'Aus dem Eintrag ist schon eine Mission entstanden; Änderungen an der Mission.' : 'Der Eintrag ist nicht mehr änderbar.')
    if (p.changeKind) throw new ServiceError('Es liegt schon ein Änderungsantrag vor.')
  }
  const needPlan = () => {
    if (!plan) throw new ServiceError('Nur mit „Missionsvorplanung“.', 403)
  }
  const when = at(p.day, p.startTime, p.endTime)

  switch (a.action) {
    case 'edit': {
      needOpen()
      const f = checkFields(v, a.fields)
      await refsExist(db, f)
      if (f.mainZeusId !== p.mainZeusId && p.status === 'approved' && !plan) throw new ServiceError('Den Hauptzeus eines genehmigten Eintrags ändert nur die Vorplanung.', 403)
      if (f.type !== p.type && !mayPlanType(v, f.type)) throw new ServiceError('Diese Art darfst du nicht planen.', 403)
      await db.update(s.missionPlan).set(f).where(eq(s.missionPlan.id, id))
      await addLog(db, id, v.id, f.mainZeusId !== p.mainZeusId ? `bearbeitet, Hauptzeus jetzt ${w.names.get(f.mainZeusId!) ?? '?'}` : 'bearbeitet')
      if (f.mainZeusId && f.mainZeusId !== p.mainZeusId && f.mainZeusId !== v.id) await tell(db, [f.mainZeusId], 'Du bist Hauptzeus', `„${f.title}“ am ${when}: du bist jetzt Hauptzeus (verantwortlich).`, id)
      return { ok: true }
    }
    case 'approve': {
      needPlan()
      if (p.status !== 'pending') throw new ServiceError('Der Antrag ist nicht mehr offen.')
      const err = slotError({ day: p.day, start: p.startTime, end: p.endTime }, { ...ctx(w, v, today, [p.id]) })
      if (err) throw new ServiceError(err)
      await db.update(s.missionPlan).set({ status: 'approved', decidedById: v.id, decidedAt: now, statusNote: '' }).where(eq(s.missionPlan.id, id))
      await addLog(db, id, v.id, 'genehmigt')
      await tell(db, owners(p, v.id), 'Kalender-Antrag genehmigt', `„${p.title}“ am ${when} ist genehmigt.`, id)
      return { ok: true }
    }
    case 'reject': {
      needPlan()
      if (p.status !== 'pending') throw new ServiceError('Der Antrag ist nicht mehr offen.')
      const note = a.note.trim()
      if (!note) throw new ServiceError('Bitte kurz begründen.')
      await db.update(s.missionPlan).set({ status: 'rejected', statusNote: note.slice(0, PLAN_LIMITS.note), decidedById: v.id, decidedAt: now }).where(eq(s.missionPlan.id, id))
      await addLog(db, id, v.id, `abgelehnt: ${note}`)
      await tell(db, owners(p, v.id), 'Kalender-Antrag abgelehnt', `„${p.title}“ am ${when}: ${note}`, id)
      return { ok: true }
    }
    case 'cancel': {
      needOpen()
      const note = a.note.trim().slice(0, PLAN_LIMITS.note)
      const withdrawn = p.status === 'pending'
      await db.update(s.missionPlan).set({ status: 'cancelled', statusNote: note, ...clearChange }).where(eq(s.missionPlan.id, id))
      await db.update(s.missionPlan).set(clearChange).where(eq(s.missionPlan.changeSwapId, id))
      await addLog(db, id, v.id, withdrawn ? 'Antrag zurückgezogen' : `abgesagt${note ? `: ${note}` : ''}`)
      if (!withdrawn) {
        const to = plan ? owners(p, v.id) : await planners(db, v.id)
        await tell(db, to, 'Vorgeplante Mission abgesagt', `${v.callsign} hat „${p.title}“ am ${when} abgesagt${note ? `: ${note}` : '.'}`, id)
      }
      return { ok: true }
    }
    case 'move':
    case 'retry': {
      if (a.action === 'retry') {
        if (p.status !== 'rejected' || !mine) throw new ServiceError('Nur abgelehnte eigene Anträge lassen sich neu beantragen.')
      }
      else needOpen()
      if (a.day === p.day && a.start === p.startTime && a.end === p.endTime && a.action === 'move') throw new ServiceError('Nichts geändert.')
      const err = slotError(a, ctx(w, v, today, [p.id]))
      if (err) throw new ServiceError(err)
      const to = at(a.day, a.start, a.end)
      if (a.action === 'retry') {
        const direct = plan
        await db.update(s.missionPlan).set({ day: a.day, startTime: a.start, endTime: a.end, status: direct ? 'approved' : 'pending', statusNote: '', decidedById: direct ? v.id : null, decidedAt: direct ? now : null }).where(eq(s.missionPlan.id, id))
        await addLog(db, id, v.id, `neu beantragt für ${to}`)
        if (!direct) await tell(db, await planners(db, v.id), 'Neuer Kalender-Antrag', `${v.callsign} möchte „${p.title}“ am ${to} vorplanen.`, id)
        return { ok: true }
      }
      if (plan || p.status === 'pending') {
        await db.update(s.missionPlan).set({ day: a.day, startTime: a.start, endTime: a.end }).where(eq(s.missionPlan.id, id))
        await addLog(db, id, v.id, p.status === 'pending' && !plan ? `Antrag auf ${to} geändert` : `verschoben von ${when} auf ${to}`)
        if (plan && p.status === 'approved') await tell(db, owners(p, v.id), 'Vorgeplante Mission verschoben', `„${p.title}“ liegt jetzt am ${to} (vorher ${when}).`, id)
        return { ok: true, direct: true }
      }
      await db.update(s.missionPlan).set({ changeKind: 'move', changeDay: a.day, changeStart: a.start, changeEnd: a.end, changeSwapId: null, changeById: v.id }).where(eq(s.missionPlan.id, id))
      await addLog(db, id, v.id, `Verschiebung auf ${to} beantragt`)
      await tell(db, await planners(db, v.id), 'Verschiebung beantragt', `${v.callsign} möchte „${p.title}“ von ${when} auf ${to} verschieben.`, id)
      return { ok: true, direct: false }
    }
    case 'swap': {
      needOpen()
      if (p.status !== 'approved') throw new ServiceError('Tauschen geht nur mit genehmigten Einträgen.')
      const o = await getPlan(db, a.withId)
      if (o.id === p.id || o.status !== 'approved' || o.missionId || o.day < today || o.changeKind) throw new ServiceError('Mit diesem Eintrag kann nicht getauscht werden (nur genehmigte, kommende Einträge ohne Mission und ohne offenen Antrag).')
      if (plan) {
        await swapSlots(db, w, v, p, o, today)
        await addLog(db, p.id, v.id, `getauscht mit „${o.title}“ (jetzt ${at(o.day, o.startTime, o.endTime)})`)
        await addLog(db, o.id, v.id, `getauscht mit „${p.title}“ (jetzt ${when})`)
        await tell(db, [...new Set([...owners(p, v.id), ...owners(o, v.id)])], 'Vorgeplante Missionen getauscht', `„${p.title}“ und „${o.title}“ haben Datum und Uhrzeit getauscht.`, p.id)
        return { ok: true, direct: true }
      }
      await db.update(s.missionPlan).set({ changeKind: 'swap', changeSwapId: o.id, changeDay: null, changeStart: null, changeEnd: null, changeById: v.id }).where(eq(s.missionPlan.id, id))
      await addLog(db, id, v.id, `Tausch mit „${o.title}“ (${at(o.day, o.startTime, o.endTime)}) beantragt`)
      await tell(db, [...new Set([...(await planners(db, v.id)), ...owners(o, v.id)])], 'Tausch beantragt', `${v.callsign} möchte „${p.title}“ (${when}) mit „${o.title}“ (${at(o.day, o.startTime, o.endTime)}) tauschen.`, id)
      return { ok: true, direct: false }
    }
    case 'approveChange': {
      needPlan()
      if (!p.changeKind) throw new ServiceError('Es liegt kein Änderungsantrag vor.')
      if (p.changeKind === 'move') {
        const c = { day: p.changeDay!, start: p.changeStart!, end: p.changeEnd! }
        const err = slotError(c, ctx(w, v, today, [p.id]))
        if (err) throw new ServiceError(err)
        await db.update(s.missionPlan).set({ day: c.day, startTime: c.start, endTime: c.end, ...clearChange }).where(eq(s.missionPlan.id, id))
        await addLog(db, id, v.id, `Verschiebung genehmigt: ${when} → ${at(c.day, c.start, c.end)}`)
      }
      else {
        const o = p.changeSwapId ? await getPlan(db, p.changeSwapId) : null
        if (!o || o.status !== 'approved' || o.missionId) {
          await db.update(s.missionPlan).set(clearChange).where(eq(s.missionPlan.id, id))
          throw new ServiceError('Der Tauschpartner ist nicht mehr verfügbar; der Antrag wurde verworfen.')
        }
        await swapSlots(db, w, v, p, o, today)
        await addLog(db, id, v.id, `Tausch mit „${o.title}“ genehmigt`)
        await addLog(db, o.id, v.id, `getauscht mit „${p.title}“ (jetzt ${when})`)
        await tell(db, owners(o, v.id), 'Vorgeplante Mission getauscht', `„${o.title}“ liegt jetzt am ${when} (Tausch mit „${p.title}“).`, o.id)
      }
      await tell(db, owners(p, v.id), 'Änderung genehmigt', `Deine Änderung an „${p.title}“ ist genehmigt.`, id)
      return { ok: true }
    }
    case 'rejectChange': {
      needPlan()
      if (!p.changeKind) throw new ServiceError('Es liegt kein Änderungsantrag vor.')
      const note = a.note.trim()
      if (!note) throw new ServiceError('Bitte kurz begründen.')
      await db.update(s.missionPlan).set(clearChange).where(eq(s.missionPlan.id, id))
      await addLog(db, id, v.id, `Änderung abgelehnt: ${note}`)
      await tell(db, owners(p, v.id), 'Änderung abgelehnt', `„${p.title}“ bleibt am ${when}: ${note}`, id)
      return { ok: true }
    }
    case 'withdrawChange': {
      if (!p.changeKind) throw new ServiceError('Es liegt kein Änderungsantrag vor.')
      await db.update(s.missionPlan).set(clearChange).where(eq(s.missionPlan.id, id))
      await addLog(db, id, v.id, 'Änderungsantrag zurückgezogen')
      return { ok: true }
    }
  }
}

/** Zwei Einträge tauschen Datum und Uhrzeit; danach darf keiner mit etwas Drittem kollidieren */
async function swapSlots(db: Db, w: World, v: CalendarViewer, a: PlanRow, b: PlanRow, today: string) {
  const c = ctx(w, v, today, [a.id, b.id])
  const errA = slotError({ day: b.day, start: b.startTime, end: b.endTime }, c)
  const errB = slotError({ day: a.day, start: a.startTime, end: a.endTime }, c)
  if (errA || errB) throw new ServiceError(errA ?? errB!)
  await db.update(s.missionPlan).set({ day: b.day, startTime: b.startTime, endTime: b.endTime, ...clearChange }).where(eq(s.missionPlan.id, a.id))
  await db.update(s.missionPlan).set({ day: a.day, startTime: a.startTime, endTime: a.endTime, ...clearChange }).where(eq(s.missionPlan.id, b.id))
}

/* ── Sperrtage ────────────────────────────────────────────────────────────── */

export async function saveBlock(db: Db, v: CalendarViewer, input: { id?: number | null, day: string, label: string, note: string }, now = new Date()) {
  if (!canPlanMissions(v)) throw new ServiceError('Sperrtage nur mit „Missionsvorplanung“.', 403)
  if (!isIsoDay(input.day)) throw new ServiceError('Bitte ein gültiges Datum wählen.')
  const label = input.label.trim()
  if (!label) throw new ServiceError('Bezeichnung fehlt.')
  if (input.day < berlinToday(now)) throw new ServiceError('Der Tag liegt in der Vergangenheit.')
  const w = await loadWorld(db, 'busy')
  // Ganzer Tag: 00:00 bis 24:00; beantragte Verschiebungen zählen nicht (deren Genehmigung scheitert dann am Sperrtag)
  const base = localRange(input.day, '00:00', '23:59')![0]
  const busy = occupants(w, v).filter(o => o.key[0] !== 'c' && o.range[0] < base + 1440 && base < o.range[1])
  if (busy.length) throw new ServiceError(`An diesem Tag steht schon ${busy.map(b => b.label).join(', ')}. Erst verschieben oder absagen (ein Sperrtag sperrt den ganzen Tag).`)
  const other = w.blocks.find(b => b.day === input.day && b.id !== input.id)
  if (other) throw new ServiceError(`Am ${germanDay(input.day)} ist schon der Sperrtag „${other.label}“.`)
  const values = { day: input.day, label: label.slice(0, PLAN_LIMITS.blockLabel), note: input.note.trim().slice(0, PLAN_LIMITS.blockNote) }
  if (input.id) {
    await db.update(s.missionPlanBlock).set(values).where(eq(s.missionPlanBlock.id, input.id))
    await db.insert(s.auditLog).values({ actorId: v.id, action: 'missionCalendar.block', entity: 'mission_plan_block', entityId: String(input.id), data: values })
    return { id: input.id }
  }
  const [r] = await db.insert(s.missionPlanBlock).values({ ...values, createdById: v.id }).$returningId()
  await db.insert(s.auditLog).values({ actorId: v.id, action: 'missionCalendar.block', entity: 'mission_plan_block', entityId: String(r!.id), data: values })
  return { id: r!.id }
}

export async function deleteBlock(db: Db, v: CalendarViewer, id: number) {
  if (!canPlanMissions(v)) throw new ServiceError('Sperrtage nur mit „Missionsvorplanung“.', 403)
  await db.delete(s.missionPlanBlock).where(eq(s.missionPlanBlock.id, id))
  await db.insert(s.auditLog).values({ actorId: v.id, action: 'missionCalendar.blockDelete', entity: 'mission_plan_block', entityId: String(id), data: {} })
  return { ok: true }
}

/* ── Assistent ────────────────────────────────────────────────────────────── */

/** Genehmigte eigene Einträge ohne Mission, ab heute (für „0 · Aus dem Kalender“ im Assistenten) */
export async function openPlansFor(db: Db, v: CalendarViewer, now = new Date()) {
  const today = berlinToday(now)
  const plan = canPlanMissions(v)
  const rows = await db.select().from(s.missionPlan)
    .where(and(eq(s.missionPlan.status, 'approved'), isNull(s.missionPlan.missionId), gte(s.missionPlan.day, today)))
    .orderBy(asc(s.missionPlan.day), asc(s.missionPlan.startTime))
  const mine = rows.filter(p => !p.changeKind && (plan || ownsPlan(v, p)))
  const names = new Map<number, string>()
  const ids = [...new Set(mine.flatMap(p => [p.mainZeusId, p.builderId]).filter((x): x is number => !!x))]
  if (ids.length) for (const m of await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, ids))) names.set(m.id, m.callsign)
  return mine.map(p => ({
    id: p.id, day: p.day, start: p.startTime, end: p.endTime, type: p.type, title: p.title, mainZeusId: p.mainZeusId, builderId: p.builderId,
    mapId: p.mapId, mapName: p.mapName, loadoutId: p.loadoutId, zeus: p.mainZeusId ? names.get(p.mainZeusId) ?? '' : '', builder: p.builderId ? names.get(p.builderId) ?? '' : '',
  }))
}

/**
 * Prüfung im Assistenten für Missionen ohne Kalendereintrag: Ist der Zeitraum frei, kein Sperrtag und vor der Grenze?
 * Nur ein Hinweis, die Mission lässt sich trotzdem anlegen (Annahme).
 */
export async function checkMissionSlot(db: Db, v: CalendarViewer, input: { day: string, start: string, end: string, missionId?: number | null }, now = new Date()) {
  const w = await loadWorld(db, 'busy')
  const c = ctx(w, v, berlinToday(now))
  const range = localRange(input.day, input.start, input.end)
  if (!isIsoDay(input.day) || !range) return { problems: [] as string[] }
  const problems: string[] = []
  if (c.blockedDays.has(input.day)) problems.push(`Am ${germanDay(input.day)} ist ein Sperrtag (${w.blocks.find(b => b.day === input.day)?.label}).`)
  const linkedOf = input.missionId ? w.plans.find(p => p.missionId === input.missionId)?.id : undefined
  const clashes = findClashes(c.occupants, range, linkedOf ? [linkedOf] : []).filter(o => o.key !== `m${input.missionId}`)
  if (clashes.length) problems.push(clashMessage(clashes))
  return { problems }
}

/** Vor dem Anlegen: Darf diese Person die Mission aus dem Eintrag erstellen, und passt das Datum? */
export async function checkPlanForMission(db: Db, v: CalendarViewer, planId: number, day: string) {
  const p = await getPlan(db, planId)
  if (p.status !== 'approved') throw new ServiceError('Der Kalendereintrag ist nicht genehmigt.')
  if (p.missionId) throw new ServiceError('Aus diesem Kalendereintrag ist schon eine Mission entstanden.')
  if (!canPlanMissions(v) && !ownsPlan(v, p)) throw new ServiceError('Das ist nicht dein Kalendereintrag.', 403)
  if (p.day !== day) throw new ServiceError(`Der Kalendereintrag liegt am ${germanDay(p.day)}. Das Datum änderst du im Kalender (Verschieben).`)
  if (p.changeKind) throw new ServiceError('Zum Kalendereintrag läuft noch ein Änderungsantrag.')
  return p
}

export async function linkPlanToMission(db: Db, v: CalendarViewer, planId: number, missionId: number) {
  await db.update(s.missionPlan).set({ missionId }).where(and(eq(s.missionPlan.id, planId), eq(s.missionPlan.status, 'approved'), isNull(s.missionPlan.missionId)))
  await addLog(db, planId, v.id, `Mission erstellt (#${missionId})`)
}

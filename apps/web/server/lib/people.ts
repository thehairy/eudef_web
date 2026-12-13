/**
 * Mitglieder lesen: Liste, Status, Rangfolge, Dienstposten (03 Mitglieder, 03.1, 03.2).
 * Ohne Nitro-Abhängigkeiten (Datenbank als Parameter), damit Vitest es gegen MySQL prüfen kann.
 */
import { and, desc, eq, inArray, max, schema as s, sql, type Database } from '@eudef/db'
import {
  berlinDate, compareByRank, isOnLeave, type LeavePeriod, memberStatus, type MemberStatus, oeShortName, postRequirementIssues,
  rankOrderKeys, UNASSIGNED_OE,
} from '@eudef/domain'

export type Db = Database | Parameters<Parameters<Database['transaction']>[0]>[0]

export function today(now = new Date()): string {
  return berlinDate(now)
}

/* ------------------------------------------------------------------ Ränge */

export interface RankInfo {
  id: number
  name: string
  abbr: string
  key: number
  trackId: number
  trackName: string
  /** Reihenfolge der Rangtabelle (Laufbahn) */
  trackSort: number
  careerId: number
  group: string
  groupColor: string
  insignia: string | null
  sort: number
}

const INSIGNIA_FILES = [
  '00-schuetze', '01-jaeger', '02-gefreiter', '03-obergefreiter', '04-hauptgefreiter', '05-stabsgefreiter', '06-oberstabsgefreiter',
  '07-korporal', '08-stabskorporal', '09-unteroffizier', '10-fahnenjunker', '11-stabsunteroffizier', '12-feldwebel', '13-faehnrich',
  '14-oberfeldwebel', '15-hauptfeldwebel', '16-oberfaehnrich', '17-stabsfeldwebel', '18-oberstabsfeldwebel', '19-leutnant', '20-oberleutnant',
  '21-hauptmann', '22-stabshauptmann', '23-major', '24-oberstleutnant', '25-oberst', '26-brigadegeneral', '27-generalmajor', '28-generalleutnant',
  '29-general', 'wo1-warrant-officer-1', 'cw2-chief-warrant-officer-2', 'cw3-chief-warrant-officer-3', 'cw4-chief-warrant-officer-4',
  'cw5-chief-warrant-officer-5',
]

const slugOf = (name: string) => name.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Rangabzeichen: hochgeladenes Bild (06.4, Phase 7) oder das mitgelieferte aus dem Design System */
export function insigniaOf(rank: { name: string, insignia: string | null }): string | null {
  if (rank.insignia) return rank.insignia
  const slug = slugOf(rank.name)
  const file = INSIGNIA_FILES.find(f => f.slice(f.indexOf('-') + 1) === slug)
  return file ? `/img/ranks/${file}.png` : null
}

export async function loadRanks(db: Db) {
  const rows = await db.select({
    id: s.rank.id,
    name: s.rank.name,
    abbr: s.rank.abbr,
    insignia: s.rank.insignia,
    sort: s.rank.sort,
    trackId: s.rank.trackId,
    trackSort: s.rankTrack.sort,
    trackName: s.rankTrack.name,
    careerId: s.rankTrack.careerId,
    groupSort: s.rankGroup.sort,
    group: s.rankGroup.name,
    groupColor: s.rankGroup.color,
  }).from(s.rank)
    .innerJoin(s.rankTrack, eq(s.rankTrack.id, s.rank.trackId))
    .innerJoin(s.rankGroup, eq(s.rankGroup.id, s.rank.groupId))
  const keys = rankOrderKeys(rows)
  const byId = new Map<number, RankInfo>(rows.map(r => [r.id, {
    id: r.id, name: r.name, abbr: r.abbr, key: keys.get(r.id)!, trackId: r.trackId, trackName: r.trackName, trackSort: r.trackSort, careerId: r.careerId,
    group: r.group, groupColor: r.groupColor, insignia: insigniaOf(r), sort: r.sort,
  }]))
  /** Nächster Rang in derselben Rangtabelle */
  const next = (rankId: number | null): RankInfo | null => {
    const cur = rankId ? byId.get(rankId) : undefined
    if (!cur) return null
    return [...byId.values()].filter(r => r.trackId === cur.trackId && r.sort > cur.sort).sort((a, b) => a.sort - b.sort)[0] ?? null
  }
  return { byId, next, list: [...byId.values()].sort((a, b) => a.key - b.key) }
}

export type RankTable = Awaited<ReturnType<typeof loadRanks>>

export function rankView(r: RankInfo | null | undefined) {
  return r ? { id: r.id, name: r.name, abbr: r.abbr, insignia: r.insignia, group: r.group, groupColor: r.groupColor } : null
}

/* ------------------------------------------------------------------ Mitglieder */

export interface Person {
  id: number
  callsign: string
  careerId: number | null
  career: string | null
  /** Reihenfolge der Laufbahn (Laufbahnen in Rangfolge), null ohne Laufbahn */
  careerSort: number | null
  rankId: number | null
  rankKey: number
  orgUnitId: number | null
  isSuperuser: boolean
  joinedOn: string | null
  lastPromotionOn: string | null
  lastActiveOn: string | null
  /** Woher „Zuletzt aktiv“ kommt: Einsatz, Rückmeldung zu einer Mission oder Eintrag (von Hand bzw. Mitgliederliste) */
  lastActiveVia: LastActiveVia | null
  /** Von der Aktivitätsprüfung ausgeklammert (seit, Grund, durch wen) */
  activityExempt: { at: Date, reason: string, byId: number | null } | null
  dischargedOn: string | null
  dischargeReason: string | null
  postIds: number[]
  posts: string[]
  status: MemberStatus
}

export type LastActiveVia = 'operation' | 'signup' | 'entry'
const VIA_RANK: Record<LastActiveVia, number> = { entry: 0, signup: 1, operation: 2 }

/** Rückmeldungen, die als Aktivität zählen (Reserve und Urlaub setzt das Portal selbst) */
const ACTIVE_SIGNUPS = ['yes', 'later', 'no'] as const

/**
 * Alle Personen mit Status. „Zuletzt aktiv“ = das Späteste aus letztem Einsatz bei einem Hauptevent, letzter Rückmeldung
 * zu einer Mission (Ja, Später, Nein) und dem Eintrag in der Akte (Mitgliederliste oder „Als aktiv markieren“) (MG-03).
 */
export async function loadPeople(db: Db, opts: { ids?: number[], today?: string, ranks?: RankTable } = {}): Promise<Person[]> {
  const day = opts.today ?? today()
  const ranks = opts.ranks ?? await loadRanks(db)
  const where = opts.ids ? and(eq(s.member.kind, 'person'), inArray(s.member.id, opts.ids.length ? opts.ids : [0])) : eq(s.member.kind, 'person')
  const rows = await db.select({
    id: s.member.id,
    callsign: s.member.callsign,
    careerId: s.member.careerId,
    career: s.career.name,
    careerSort: s.career.sort,
    rankId: s.member.rankId,
    orgUnitId: s.member.orgUnitId,
    isSuperuser: s.member.isSuperuser,
    joinedOn: s.member.joinedOn,
    lastPromotionOn: s.member.lastPromotionOn,
    lastActiveOn: s.member.lastActiveOn,
    activityExemptAt: s.member.activityExemptAt,
    activityExemptReason: s.member.activityExemptReason,
    activityExemptById: s.member.activityExemptById,
    dischargedOn: s.member.dischargedOn,
    dischargeReason: s.member.dischargeReason,
  }).from(s.member).leftJoin(s.career, eq(s.career.id, s.member.careerId)).where(where)
  if (!rows.length) return []
  const ids = rows.map(r => r.id)

  const [posts, leaves, lastOps, lastSignups] = await Promise.all([
    db.select({ memberId: s.memberPost.memberId, postId: s.post.id, name: s.post.name }).from(s.memberPost)
      .innerJoin(s.post, eq(s.post.id, s.memberPost.postId))
      .where(inArray(s.memberPost.memberId, ids))
      .orderBy(s.post.sort),
    db.select({ memberId: s.leave.memberId, fromOn: s.leave.fromOn, toOn: s.leave.toOn, status: s.leave.status }).from(s.leave)
      .where(and(inArray(s.leave.memberId, ids), eq(s.leave.status, 'approved'))),
    db.select({ memberId: s.participation.memberId, last: max(s.operation.date) }).from(s.participation)
      .innerJoin(s.operation, eq(s.operation.id, s.participation.operationId))
      .where(and(inArray(s.participation.memberId, ids), eq(s.operation.type, 'main_event')))
      .groupBy(s.participation.memberId),
    db.select({ memberId: s.signup.memberId, last: max(s.signup.updatedAt) }).from(s.signup)
      .where(and(inArray(s.signup.memberId, ids), inArray(s.signup.status, [...ACTIVE_SIGNUPS])))
      .groupBy(s.signup.memberId),
  ])
  const postsOf = new Map<number, { postId: number, name: string }[]>()
  for (const p of posts) postsOf.set(p.memberId, [...(postsOf.get(p.memberId) ?? []), p])
  const leavesOf = new Map<number, LeavePeriod[]>()
  for (const l of leaves) leavesOf.set(l.memberId, [...(leavesOf.get(l.memberId) ?? []), l])
  const lastOf = new Map(lastOps.map(o => [o.memberId!, o.last as string | null]))
  const signupOf = new Map(lastSignups.map(o => [o.memberId, o.last ? berlinDate(o.last) : null]))

  return rows.map(({ activityExemptAt, activityExemptReason, activityExemptById, ...r }) => {
    const activityExempt = activityExemptAt ? { at: activityExemptAt, reason: activityExemptReason, byId: activityExemptById } : null
    const candidates: [string | null | undefined, LastActiveVia][] = [[r.lastActiveOn, 'entry'], [lastOf.get(r.id), 'operation'], [signupOf.get(r.id), 'signup']]
    // Bei gleichem Tag gewinnt der Einsatz vor der Rückmeldung vor dem Eintrag
    const latest = candidates.filter((c): c is [string, LastActiveVia] => !!c[0])
      .sort((a, b) => a[0].localeCompare(b[0]) || VIA_RANK[a[1]] - VIA_RANK[b[1]]).at(-1)
    const lastActiveOn = latest?.[0] ?? null
    const onLeave = isOnLeave(leavesOf.get(r.id) ?? [], day)
    const mine = postsOf.get(r.id) ?? []
    return {
      ...r,
      rankKey: r.rankId ? ranks.byId.get(r.rankId)?.key ?? -1 : -1,
      lastActiveOn,
      lastActiveVia: latest?.[1] ?? null,
      activityExempt,
      postIds: mine.map(p => p.postId),
      posts: mine.map(p => p.name),
      status: memberStatus({ dischargedOn: r.dischargedOn, career: r.career, lastActiveOn, onLeave, activityExempt: !!activityExempt }, day),
    }
  })
}

export async function loadPerson(db: Db, id: number, opts: { today?: string, ranks?: RankTable } = {}): Promise<Person | null> {
  return (await loadPeople(db, { ...opts, ids: [id] }))[0] ?? null
}

export async function loadOrgUnits(db: Db) {
  return db.select({
    id: s.orgUnit.id,
    kind: s.orgUnit.kind,
    name: s.orgUnit.name,
    color: s.orgUnit.color,
    leadPostId: s.orgUnit.leadPostId,
    sort: s.orgUnit.sort,
  }).from(s.orgUnit).orderBy(s.orgUnit.sort, s.orgUnit.id)
}

export type OrgUnitRow = Awaited<ReturnType<typeof loadOrgUnits>>[number]

/** Farbe für „Ohne Zuordnung“ und OEs ohne eigene Farbe (Token ink-dim) */
export const NEUTRAL_COLOR = '#7C8595'

export function orgUnitView(u: OrgUnitRow | undefined | null) {
  if (!u) return null
  return { id: u.id, name: u.name, short: oeShortName(u.name), color: u.color ?? NEUTRAL_COLOR, kind: u.kind }
}

/* ------------------------------------------------------------------ Liste (MG-01) */

/** Farben der Stabs-Kennzeichen wie in der Demo (Component.COL.staff) */
export const STAFF_COLORS: Record<string, string> = { KDT: '#E8C468', B1: '#3FB8A6', B2: '#B4A5F8', B3: '#E0A43A' }

export interface StaffBadge { code: string, label: string, color: string }

/**
 * Kennzeichen „KDT“, „B1“ … je Person aus ihren Dienstposten (Demo `staffOf`):
 * Posten der Führung → KDT; Leitung einer Stabsabteilung → Code · Leitung; Posten einer Einheit → Code · Einheit.
 */
export async function staffBadges(db: Db): Promise<(postIds: number[]) => StaffBadge[]> {
  const [departments, sections, slots] = await Promise.all([
    db.select().from(s.orgDepartment).orderBy(s.orgDepartment.sort, s.orgDepartment.id),
    db.select().from(s.orgSection).orderBy(s.orgSection.sort, s.orgSection.id),
    db.select({ postId: s.orgPostSlot.postId, departmentId: s.orgPostSlot.departmentId, sectionId: s.orgPostSlot.sectionId }).from(s.orgPostSlot),
  ])
  return (postIds) => {
    const has = (pred: (sl: typeof slots[number]) => boolean) => slots.some(sl => pred(sl) && postIds.includes(sl.postId))
    const out: StaffBadge[] = []
    for (const d of departments.filter(x => x.kind === 'command')) {
      if (has(sl => sl.departmentId === d.id && !sl.sectionId)) out.push({ code: 'KDT', label: 'Kommandantur', color: STAFF_COLORS.KDT! })
    }
    for (const d of departments.filter(x => x.kind === 'staff')) {
      const sName = d.staffCode || d.code
      const color = STAFF_COLORS[d.code] ?? NEUTRAL_COLOR
      if (has(sl => sl.departmentId === d.id && !sl.sectionId)) out.push({ code: d.code, label: `${sName} · Leitung`, color })
      for (const sec of sections.filter(x => x.departmentId === d.id)) {
        if (has(sl => sl.sectionId === sec.id)) out.push({ code: d.code, label: `${sName} · ${sec.name.replace('Bereich ', '')}`, color })
      }
    }
    return out
  }
}

export async function memberList(db: Db, opts: { today?: string } = {}) {
  const ranks = await loadRanks(db)
  const [people, units, staffOf] = await Promise.all([loadPeople(db, { ...opts, ranks }), loadOrgUnits(db), staffBadges(db)])
  const unitById = new Map(units.map(u => [u.id, u]))
  const unitIndex = new Map(units.map((u, i) => [u.id, i]))
  const unitSort = (u: OrgUnitRow | undefined) => (u && u.kind !== 'unassigned' ? unitIndex.get(u.id)! : null)
  return people
    .sort(compareByRank)
    .map(p => ({
      id: p.id,
      callsign: p.callsign,
      rank: rankView(p.rankId ? ranks.byId.get(p.rankId) : null),
      rankKey: p.rankKey,
      career: p.career,
      careerSort: p.careerSort,
      posts: p.posts,
      orgUnit: orgUnitView(p.orgUnitId ? unitById.get(p.orgUnitId) : units.find(u => u.kind === 'unassigned')),
      /** Reihenfolge im Organigramm für die Spalten-Sortierung, null = ohne Zuordnung */
      orgUnitSort: unitSort(p.orgUnitId ? unitById.get(p.orgUnitId) : undefined),
      staff: staffOf(p.postIds),
      status: p.status,
      lastActiveOn: p.lastActiveOn,
      lastActiveVia: p.lastActiveVia,
    }))
}

export type MemberRow = Awaited<ReturnType<typeof memberList>>[number]

/* ------------------------------------------------------------------ Dienstposten */

export interface PostRow {
  id: number
  name: string
  sort: number
  minRankId: number | null
  careerIds: number[]
  careers: string[]
}

export async function loadPosts(db: Db): Promise<PostRow[]> {
  const [posts, careers] = await Promise.all([
    db.select({ id: s.post.id, name: s.post.name, sort: s.post.sort, minRankId: s.post.minRankId }).from(s.post).orderBy(s.post.sort, s.post.id),
    db.select({ postId: s.postCareer.postId, careerId: s.career.id, name: s.career.name }).from(s.postCareer)
      .innerJoin(s.career, eq(s.career.id, s.postCareer.careerId)).orderBy(s.career.sort),
  ])
  return posts.map(p => ({
    ...p,
    careerIds: careers.filter(c => c.postId === p.id).map(c => c.careerId),
    careers: careers.filter(c => c.postId === p.id).map(c => c.name),
  }))
}

/** Fehlende Voraussetzungen eines Dienstpostens für eine Person (DO-23) */
export function requirementIssues(post: PostRow, person: { rankId: number | null, career: string | null }, ranks: RankTable): string[] {
  const min = post.minRankId ? ranks.byId.get(post.minRankId) : null
  return postRequirementIssues(
    { minRank: min ? { key: min.key, name: min.name } : null, careers: post.careers },
    { rankKey: person.rankId ? ranks.byId.get(person.rankId)?.key ?? -1 : -1, career: person.career },
  )
}

/* ------------------------------------------------------------------ Arbeitsbereiche der Mitgliederliste */

export async function openLeaveRequests(db: Db) {
  return db.select({
    id: s.leave.id,
    memberId: s.leave.memberId,
    callsign: s.member.callsign,
    fromOn: s.leave.fromOn,
    toOn: s.leave.toOn,
    reason: s.leave.reason,
    requestedAt: s.leave.requestedAt,
  }).from(s.leave)
    .innerJoin(s.member, eq(s.member.id, s.leave.memberId))
    .where(eq(s.leave.status, 'pending'))
    .orderBy(s.leave.requestedAt)
}

/** Offene Anfragen „Konto zuordnen“ mit passender Akte, falls das Callsign stimmt (MG-07) */
export async function openClaims(db: Db) {
  return db.select({
    id: s.discordClaim.id,
    discordId: s.discordClaim.discordId,
    discordName: s.discordClaim.discordName,
    callsign: s.discordClaim.requestedCallsign,
    createdAt: s.discordClaim.createdAt,
    matchId: s.member.id,
    matchCallsign: s.member.callsign,
  }).from(s.discordClaim)
    .leftJoin(s.member, and(eq(s.member.callsign, s.discordClaim.requestedCallsign), eq(s.member.kind, 'person')))
    .where(eq(s.discordClaim.status, 'open'))
    .orderBy(s.discordClaim.createdAt)
}

/** Anwärter mit Fortschritt der Aufnahme (für „Anwärter aufnehmen“) */
export async function candidates(db: Db) {
  const people = (await loadPeople(db)).filter(p => p.status === 'Anwärter')
  if (!people.length) return []
  const [steps, done, started] = await Promise.all([
    db.select({ id: s.onboardingStep.id }).from(s.onboardingStep),
    db.select({ memberId: s.onboardingProgress.memberId, stepId: s.onboardingProgress.stepId }).from(s.onboardingProgress)
      .where(inArray(s.onboardingProgress.memberId, people.map(p => p.id))),
    db.select({ memberId: s.onboarding.memberId, startedOn: s.onboarding.startedOn }).from(s.onboarding)
      .where(inArray(s.onboarding.memberId, people.map(p => p.id))),
  ])
  const stepIds = new Set(steps.map(x => x.id))
  return people.map((p) => {
    const n = done.filter(d => d.memberId === p.id && stepIds.has(d.stepId)).length
    return {
      id: p.id,
      callsign: p.callsign,
      joinedOn: p.joinedOn ?? started.find(x => x.memberId === p.id)?.startedOn ?? null,
      done: n,
      of: stepIds.size,
      ready: n === stepIds.size,
    }
  }).sort((a, b) => a.callsign.localeCompare(b.callsign, 'de'))
}

/** Erster erfasster Einsatz und Anzahl je Mitglied */
export async function operationsOf(db: Db, memberId: number) {
  const rows = await db.select({
    id: s.operation.id,
    date: s.operation.date,
    title: s.operation.title,
    type: s.operation.type,
    mapName: s.operation.mapName,
    role: s.participation.roleName,
    area: s.area.name,
    hours: sql<number | null>`COALESCE(${s.participation.creditHours}, ${s.operation.creditHours})`.mapWith(Number),
    duration: s.operation.durationHours,
    startsAt: s.operation.startsAt,
    endsAt: s.operation.endsAt,
    partial: s.participation.partial,
    arrivedAt: s.participation.arrivedAt,
    leftAt: s.participation.leftAt,
  }).from(s.participation)
    .innerJoin(s.operation, eq(s.operation.id, s.participation.operationId))
    .leftJoin(s.area, eq(s.area.id, s.participation.areaId))
    .where(eq(s.participation.memberId, memberId))
    .orderBy(desc(s.operation.date), desc(s.operation.id))
  return rows.map(({ duration, startsAt, endsAt, partial, arrivedAt, leftAt, ...r }) => ({ ...r, played: playedHours({ duration, startsAt, endsAt, partial, arrivedAt, leftAt }) }))
}

/**
 * Tatsächlich gespielte Zeit einer Teilnahme: Missionsdauer ohne Faktor, Abzug oder Altstunden;
 * bei anteiliger Teilnahme die Zeit zwischen Kommen und Gehen (innerhalb der Missionszeit).
 */
export function playedHours(p: { duration: number | null, startsAt: Date | null, endsAt: Date | null, partial: boolean, arrivedAt: Date | null, leftAt: Date | null }): number {
  const win = p.startsAt && p.endsAt ? (p.endsAt.getTime() - p.startsAt.getTime()) / 36e5 : null
  const full = p.duration ?? (win != null && win > 0 ? win : 0)
  if (!p.partial || !p.startsAt || !p.endsAt) return full
  const from = Math.max(p.startsAt.getTime(), p.arrivedAt?.getTime() ?? p.startsAt.getTime())
  const to = Math.min(p.endsAt.getTime(), p.leftAt?.getTime() ?? p.endsAt.getTime())
  return to > from ? Math.round((to - from) / 36e3) / 100 : 0
}

export const UNASSIGNED_NAME = UNASSIGNED_OE

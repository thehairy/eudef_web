/**
 * Jahresrückblick „Dein Jahr bei EUDEF“ (Regeln in @eudef/domain year-review.ts). Alles wird aus vorhandenen Daten
 * berechnet, nichts gespeichert außer den Einstellungen (setting `yearReview`).
 *
 * Quellen: Teilnahmen und Einsätze (Stunden, Arten, Karten, Rollen, Bereiche), archivierte Slotliste im AAR (Trupp,
 * Rufname, Seite), Missionsfeedback (Bewertungen, „bester Spieler“), Lob-Einträge (ohne Absender), Dienstakte
 * (Beförderungen, Qualifikationen), Meilensteine, Freigaben, Ausbildungsbuchungen, Zeus der Einsätze, DLCs und
 * Modset-Version der Mission.
 *
 * Vergleiche mit der Einheit: Durchschnitt über aktive Mitglieder = nicht entlassen und im Jahr mindestens ein
 * Einsatz (Entscheidung thehairy 07.12.2026: „nur über aktive Mitglieder“). Nie Namen, keine Plätze.
 */
import { and, asc, eq, gte, inArray, lte, schema as s } from '@eudef/db'
import {
  average, callsignOf, dayMonth, defaultYearReviewSettings, fmtHours, hoursAsDays, isLateNight, type IsoDate, longestStreak,
  normalizeYearReviewSettings, pct, PLAYER_TYPES, playerType, sideLabel, toBerlin, yearBounds, YEAR_REVIEW_SETTING,
  type YearReviewChapter, type YearReviewDesign, type YearReviewSettings, yearReviewVisible,
} from '@eudef/domain'
import { keyedAnswers } from './aar-questions.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { type Db, loadRanks, today } from './people.ts'

const TYPE_LABEL = { main_event: 'Hauptevent', drill: 'Manöver', off_duty: 'Offduty', training: 'Ausbildung' } as const
const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

const round1 = (n: number) => Math.round(n * 10) / 10
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)

function countBy<T>(xs: readonly T[], key: (x: T) => string | null | undefined): [string, number][] {
  const m = new Map<string, number>()
  for (const x of xs) {
    const k = key(x)
    if (k) m.set(k, (m.get(k) ?? 0) + 1)
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de'))
}

/* ── Einstellungen ─────────────────────────────────────────────────────────── */

export async function loadYearReviewSettings(db: Db): Promise<YearReviewSettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, YEAR_REVIEW_SETTING)).limit(1)
  return normalizeYearReviewSettings(row?.value, today() as IsoDate)
}

export async function saveYearReviewSettings(db: Db, actor: Actor, input: YearReviewSettings) {
  const value = normalizeYearReviewSettings(input, today() as IsoDate)
  if (input.showUntil < input.showFrom) throw new ServiceError('„Sichtbar bis“ liegt vor „Sichtbar ab“.', 400)
  if (!input.designs.length) throw new ServiceError('Mindestens ein Design muss freigegeben sein.', 400)
  await db.insert(s.setting).values({ key: YEAR_REVIEW_SETTING, value, updatedById: actor.id })
    .onDuplicateKeyUpdate({ set: { value, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'yearReview.settings', entity: 'setting', entityId: YEAR_REVIEW_SETTING, data: { enabled: value.enabled, year: value.year } })
  cache.clear()
  return value
}

export const yearReviewDefaults = () => defaultYearReviewSettings(today() as IsoDate)

/* ── Rohdaten eines Jahres (für alle Mitglieder; zehn Minuten im Speicher) ──── */

async function loadYear(db: Db, year: number) {
  const { from, to } = yearBounds(year)
  const ops = await db.select({
    id: s.operation.id,
    title: s.operation.title,
    date: s.operation.date,
    type: s.operation.type,
    map: s.operation.mapName,
    credit: s.operation.creditHours,
    duration: s.operation.durationHours,
    endsAt: s.operation.endsAt,
    missionId: s.operation.missionId,
    builderId: s.operation.builderId,
  }).from(s.operation).where(and(gte(s.operation.date, from), lte(s.operation.date, to))).orderBy(asc(s.operation.date), asc(s.operation.id))
  const opIds = ops.map(o => o.id)
  const missionIds = ops.map(o => o.missionId).filter((x): x is number => x != null)
  const none = <T>() => Promise.resolve([] as T[])
  const [parts, aars, zeus, missions, dlcs] = await Promise.all([
    opIds.length
      ? db.select({ operationId: s.participation.operationId, memberId: s.participation.memberId, role: s.participation.roleName, areaId: s.participation.areaId, credit: s.participation.creditHours })
          .from(s.participation).where(inArray(s.participation.operationId, opIds))
      : none<{ operationId: number, memberId: number | null, role: string, areaId: number, credit: number | null }>(),
    opIds.length
      ? db.select({ id: s.aar.id, operationId: s.aar.operationId, summary: s.aar.summary, abort: s.aar.abortHours }).from(s.aar).where(and(inArray(s.aar.operationId, opIds), eq(s.aar.status, 'final')))
      : none<{ id: number, operationId: number, summary: string | null, abort: string | null }>(),
    opIds.length
      ? db.select({ operationId: s.operationZeus.operationId, position: s.operationZeus.position, memberId: s.operationZeus.memberId, name: s.operationZeus.displayName }).from(s.operationZeus).where(inArray(s.operationZeus.operationId, opIds))
      : none<{ operationId: number, position: number, memberId: number | null, name: string }>(),
    missionIds.length ? db.select({ id: s.mission.id, modset: s.mission.modsetVersion }).from(s.mission).where(inArray(s.mission.id, missionIds)) : none<{ id: number, modset: string }>(),
    missionIds.length
      ? db.select({ missionId: s.missionDlc.missionId, name: s.catalogDlc.name }).from(s.missionDlc).innerJoin(s.catalogDlc, eq(s.catalogDlc.id, s.missionDlc.dlcId)).where(inArray(s.missionDlc.missionId, missionIds))
      : none<{ missionId: number, name: string }>(),
  ])
  const aarIds = aars.map(a => a.id)
  const yearStart = new Date(`${from}T00:00:00Z`)
  const yearEnd = new Date(`${year + 1}-01-01T00:00:00Z`)
  const [slots, feedback, praise, trainings, records, members, areas, milestones, modsetVersions] = await Promise.all([
    aarIds.length
      ? db.select({ aarId: s.aarSlot.aarId, memberId: s.aarSlot.memberId, group: s.aarSlot.groupName, groupSort: s.aarSlot.groupSort, side: s.aarSlot.groupSide, squad: s.aarSlot.squadKey, sort: s.aarSlot.sort, noShow: s.aarSlot.noShow })
          .from(s.aarSlot).where(inArray(s.aarSlot.aarId, aarIds))
      : none<{ aarId: number, memberId: number | null, group: string, groupSort: number, side: string, squad: string, sort: number, noShow: boolean }>(),
    yearFeedback(db, aarIds),
    db.select({ to: s.personFeedback.toMemberId, text: s.personFeedback.text, at: s.personFeedback.at }).from(s.personFeedback)
      .where(and(eq(s.personFeedback.kind, 'praise'), gte(s.personFeedback.at, yearStart), lte(s.personFeedback.at, yearEnd))),
    db.select({ memberId: s.trainingCredit.memberId, hours: s.trainingBooking.hours, title: s.trainingBooking.title, kind: s.trainingBooking.kind })
      .from(s.trainingCredit).innerJoin(s.trainingBooking, eq(s.trainingBooking.id, s.trainingCredit.bookingId))
      .where(and(gte(s.trainingBooking.date, from), lte(s.trainingBooking.date, to))),
    db.select({ memberId: s.recordEntry.memberId, date: s.recordEntry.date, kind: s.recordEntry.kind, text: s.recordEntry.text })
      .from(s.recordEntry).where(and(inArray(s.recordEntry.kind, ['BEFÖRDERUNG', 'EINTRITT', 'QUALIFIKATION', 'SANKTION']), gte(s.recordEntry.date, from), lte(s.recordEntry.date, to))),
    db.select({ id: s.member.id, callsign: s.member.callsign, kind: s.member.kind, rankId: s.member.rankId, orgUnitId: s.member.orgUnitId, joinedOn: s.member.joinedOn, dischargedOn: s.member.dischargedOn })
      .from(s.member),
    db.select({ id: s.area.id, name: s.area.name }).from(s.area).orderBy(asc(s.area.sort)),
    db.select({ memberId: s.memberMilestone.memberId, on: s.memberMilestone.achievedOn, name: s.milestone.name })
      .from(s.memberMilestone).innerJoin(s.milestone, eq(s.milestone.id, s.memberMilestone.milestoneId))
      .where(and(gte(s.memberMilestone.achievedOn, from), lte(s.memberMilestone.achievedOn, to))),
    db.select({ version: s.modsetVersion.version }).from(s.modsetVersion).where(and(gte(s.modsetVersion.createdAt, yearStart), lte(s.modsetVersion.createdAt, yearEnd))),
  ])
  const opById = new Map(ops.map(o => [o.id, o]))
  const aarByOp = new Map(aars.map(a => [a.operationId, a]))
  const opByAar = new Map(aars.map(a => [a.id, a.operationId]))
  const memberById = new Map(members.map(m => [m.id, m]))
  const creditOf = (p: { operationId: number, credit: number | null }) => Number(p.credit ?? opById.get(p.operationId)?.credit ?? 0)
  const realParts = parts.filter((p): p is typeof p & { memberId: number } => p.memberId != null)
  /* Aktiv im Jahr: nicht entlassen, Person, mindestens ein Einsatz */
  const activeIds = [...new Set(realParts.map(p => p.memberId))].filter((id) => {
    const m = memberById.get(id)
    return m && m.kind === 'person' && !m.dischargedOn
  })
  return { year, ops, opById, aars, aarByOp, opByAar, parts: realParts, creditOf, zeus, missions, dlcs, slots, feedback, praise, trainings, records, members, memberById, areas, milestones, modsetVersions, activeIds }
}

type YearData = Awaited<ReturnType<typeof loadYear>>

const cache = new Map<number, { at: number, data: Promise<YearData> }>()
const CACHE_MS = 10 * 60_000

function yearData(db: Db, year: number): Promise<YearData> {
  const hit = cache.get(year)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data
  const data = loadYear(db, year)
  cache.set(year, { at: Date.now(), data })
  data.catch(() => cache.delete(year))
  return data
}

/* ── Kennzahlen je Mitglied ────────────────────────────────────────────────── */

function metricsOf(y: YearData, memberId: number) {
  const mine = y.parts.filter(p => p.memberId === memberId)
  const opIds = new Set(mine.map(p => p.operationId))
  const hours = round1(sum(mine.map(p => y.creditOf(p))))
  const mainOps = y.ops.filter(o => o.type === 'main_event')
  const mainAttended = mainOps.filter(o => opIds.has(o.id)).length
  const roles = countBy(mine, p => p.role)
  const maps = countBy(mine, p => y.opById.get(p.operationId)?.map || null)
  const training = round1(sum(y.trainings.filter(t => t.memberId === memberId).map(t => Number(t.hours))))
  const mySlots = y.slots.filter(x => x.memberId === memberId && !x.noShow)
  const comrades = new Set<number>()
  for (const x of mySlots) {
    for (const o of y.slots) {
      if (o.aarId === x.aarId && o.memberId && o.memberId !== memberId && !o.noShow && o.group === x.group && o.groupSort === x.groupSort && o.squad === x.squad) comrades.add(o.memberId)
    }
  }
  const myAars = y.aars.filter(a => opIds.has(a.operationId))
  const given = y.feedback.filter(f => f.memberId === memberId).length
  return {
    operations: mine.length,
    hours,
    mainAttended,
    mainShare: mainOps.length ? mainAttended / mainOps.length : 0,
    roles: roles.length,
    maps: maps.length,
    training,
    comrades: comrades.size,
    bestNamed: y.feedback.filter(f => f.best === memberId).length,
    praise: y.praise.filter(p => p.to === memberId).length,
    feedbackShare: myAars.length ? given / myAars.length : 0,
    streak: longestStreak(mainOps.map(o => ({ id: o.id, date: o.date as IsoDate })), opIds).length,
    areaHours: new Map(y.areas.map(a => [a.id, round1(sum(mine.filter(p => p.areaId === a.id).map(p => y.creditOf(p))))])),
    months: Array.from({ length: 12 }, (_, i) => round1(sum(mine.filter(p => Number(y.opById.get(p.operationId)!.date.slice(5, 7)) === i + 1).map(p => y.creditOf(p))))),
  }
}

function unitAverages(y: YearData) {
  const ms = y.activeIds.map(id => metricsOf(y, id))
  const avgOf = (f: (m: (typeof ms)[number]) => number) => average(ms.map(f))
  return {
    members: ms.length,
    operations: avgOf(m => m.operations),
    hours: avgOf(m => m.hours),
    mainShare: Math.round(avgOf(m => m.mainShare) * 100),
    roles: avgOf(m => m.roles),
    maps: avgOf(m => m.maps),
    training: avgOf(m => m.training),
    comrades: avgOf(m => m.comrades),
    bestNamed: avgOf(m => m.bestNamed),
    praise: avgOf(m => m.praise),
    feedbackShare: Math.round(avgOf(m => m.feedbackShare) * 100),
    streak: avgOf(m => m.streak),
    areaHours: new Map(y.areas.map(a => [a.id, avgOf(m => m.areaHours.get(a.id) ?? 0)])),
    months: Array.from({ length: 12 }, (_, i) => avgOf(m => m.months[i]!)),
  }
}

const avgCache = new WeakMap<YearData, ReturnType<typeof unitAverages>>()
function averagesOf(y: YearData) {
  let a = avgCache.get(y)
  if (!a) avgCache.set(y, a = unitAverages(y))
  return a
}

/** Abgegebene Bögen je AAR: Missionsnote, Zeus-Noten (Ziel leer = alte Note für alle Zeus), bester Spieler */
async function yearFeedback(db: Db, aarIds: number[]) {
  const [heads, rows] = await Promise.all([
    aarIds.length ? db.select({ id: s.missionFeedback.id, aarId: s.missionFeedback.aarId, memberId: s.missionFeedback.memberId, asZeus: s.missionFeedback.asZeus }).from(s.missionFeedback).where(inArray(s.missionFeedback.aarId, aarIds)) : [],
    keyedAnswers(db, aarIds, ['mission', 'zeus', 'best']),
  ])
  return heads.map((f) => {
    const mine = rows.filter(r => r.feedbackId === f.id)
    return {
      aarId: f.aarId,
      memberId: f.memberId,
      asZeus: f.asZeus,
      mission: mine.find(r => r.key === 'mission')?.value ?? null,
      zeus: mine.filter(r => r.key === 'zeus' && r.value != null).map(r => ({ targetId: r.targetId, value: r.value! })),
      best: mine.find(r => r.key === 'best')?.memberId ?? null,
    }
  })
}

/** Noten, die die Bögen eines AAR einem Zeus gegeben haben (nicht von ihm selbst) */
function zeusScores(y: YearData, aarId: number, zeusId: number): number[] {
  return y.feedback.filter(f => f.aarId === aarId && f.memberId !== zeusId)
    .flatMap(f => f.zeus.filter(z => z.targetId === zeusId || z.targetId == null).map(z => z.value))
}

/** Note eines Zeus über alle Feedbacks zu seinen Einsätzen (nur Hauptzeus und weitere Zeus gleich gewertet) */
function zeusRatings(y: YearData) {
  const byZeus = new Map<number, number[]>()
  for (const z of y.zeus) {
    if (!z.memberId) continue
    const aar = y.aarByOp.get(z.operationId)
    if (!aar) continue
    const rs = zeusScores(y, aar.id, z.memberId)
    if (rs.length) byZeus.set(z.memberId, [...(byZeus.get(z.memberId) ?? []), ...rs])
  }
  return byZeus
}

/* ── Rückblick eines Mitglieds ─────────────────────────────────────────────── */

export interface YearReviewOptions { year: number, chapters: Record<YearReviewChapter, boolean>, minOperations: number }

export async function buildYearReview(db: Db, memberId: number, opts: YearReviewOptions) {
  const y = await yearData(db, opts.year)
  const me = y.memberById.get(memberId)
  if (!me) throw new ServiceError('Mitglied nicht gefunden', 404)
  const ranks = await loadRanks(db)
  const [unit] = me.orgUnitId ? await db.select({ name: s.orgUnit.name }).from(s.orgUnit).where(eq(s.orgUnit.id, me.orgUnitId)) : []
  const m = metricsOf(y, memberId)
  const short = m.operations < opts.minOperations
  const ch = { ...opts.chapters, compare: opts.chapters.compare && !short }
  const avg = ch.compare ? averagesOf(y) : null

  const mine = y.parts.filter(p => p.memberId === memberId)
  const myOps = mine.map(p => ({ p, o: y.opById.get(p.operationId)! })).sort((a, b) => a.o.date.localeCompare(b.o.date) || a.o.id - b.o.id)
  const myOpIds = new Set(myOps.map(x => x.o.id))
  const mainOps = y.ops.filter(o => o.type === 'main_event')
  const streak = longestStreak(mainOps.map(o => ({ id: o.id, date: o.date as IsoDate })), myOpIds)

  /* Arten */
  const byType = (['main_event', 'drill', 'off_duty', 'training'] as const).map(t => ({
    type: t,
    label: TYPE_LABEL[t],
    count: myOps.filter(x => x.o.type === t).length,
    hours: round1(sum(myOps.filter(x => x.o.type === t).map(x => y.creditOf(x.p)))),
  })).filter(t => t.count)

  /* Dauer, Abbrüche, Wochentag, Feierabend */
  const withDur = myOps.filter(x => x.o.duration != null && Number(x.o.duration) > 0)
  const longest = withDur.length ? withDur.reduce((a, b) => Number(b.o.duration) > Number(a.o.duration) ? b : a) : null
  const shortest = withDur.length ? withDur.reduce((a, b) => Number(b.o.duration) < Number(a.o.duration) ? b : a) : null
  const aborted = myOps.filter(x => y.aarByOp.get(x.o.id)?.abort).length
  const weekday = countBy(myOps, x => WEEKDAYS[new Date(`${x.o.date}T12:00:00Z`).getUTCDay()])[0] ?? null
  let latest: { time: string, title: string, minutes: number } | null = null
  let lateNights = 0
  for (const x of myOps) {
    if (!x.o.endsAt) continue
    const b = toBerlin(x.o.endsAt)
    const minutes = (isLateNight(b.hour) ? b.hour + 24 : b.hour) * 60 + b.minute
    if (isLateNight(b.hour)) lateNights++
    if (!latest || minutes > latest.minutes) latest = { time: `${String(b.hour).padStart(2, '0')}:${String(b.minute).padStart(2, '0')}`, title: x.o.title, minutes }
  }

  /* Rollen, Bereiche, Karten */
  const roles = countBy(mine, p => p.role)
  const areas = y.areas.map(a => ({ name: a.name, hours: m.areaHours.get(a.id) ?? 0, avg: avg?.areaHours.get(a.id) ?? null })).filter(a => a.hours > 0 || (a.avg ?? 0) > 0)
  const maps = countBy(myOps, x => x.o.map || null).map(([name, count]) => ({ name, count, hours: round1(sum(myOps.filter(x => x.o.map === name).map(x => y.creditOf(x.p)))) }))

  /* Slots: Rufname, Seiten, Kameraden, neue Gesichter */
  const mySlots = y.slots.filter(x => x.memberId === memberId && !x.noShow)
  const calls = countBy(mySlots, x => callsignOf(x.group, x.sort))
  const sides = countBy(mySlots, x => sideLabel(x.side))
  const comrades = new Map<number, number>()
  const firstOp = new Map<number, number>()
  for (const p of [...y.parts].sort((a, b) => (y.opById.get(a.operationId)!.date).localeCompare(y.opById.get(b.operationId)!.date))) {
    if (!firstOp.has(p.memberId)) firstOp.set(p.memberId, p.operationId)
  }
  const newFaces = new Set<number>()
  for (const x of mySlots) {
    const opId = y.opByAar.get(x.aarId)
    for (const o of y.slots) {
      if (o.aarId !== x.aarId || !o.memberId || o.memberId === memberId || o.noShow || o.group !== x.group || o.groupSort !== x.groupSort || o.squad !== x.squad) continue
      comrades.set(o.memberId, (comrades.get(o.memberId) ?? 0) + 1)
      const mm = y.memberById.get(o.memberId)
      if (mm?.joinedOn && mm.joinedOn >= `${opts.year}-01-01` && firstOp.get(o.memberId) === opId) newFaces.add(o.memberId)
    }
  }
  const nameOf = (id: number) => y.memberById.get(id)?.callsign ?? ''
  const topComrades = [...comrades.entries()].filter(([id]) => y.memberById.get(id)?.kind === 'person').sort((a, b) => b[1] - a[1] || nameOf(a[0]).localeCompare(nameOf(b[0]), 'de')).slice(0, 5).map(([id, count]) => ({ name: nameOf(id), count }))
  const zeusUnder = countBy(y.zeus.filter(z => myOpIds.has(z.operationId) && z.position === 1 && z.memberId !== memberId), z => z.memberId ? nameOf(z.memberId) : z.name).slice(0, 3).map(([name, count]) => ({ name, count }))

  /* DLC, Modset */
  const missionOf = new Map(y.missions.map(x => [x.id, x]))
  const dlcs = countBy(myOps.flatMap(x => x.o.missionId ? y.dlcs.filter(d => d.missionId === x.o.missionId) : []), d => d.name).map(([name, count]) => ({ name, count }))
  const modsets = [...new Set(myOps.map(x => x.o.missionId ? missionOf.get(x.o.missionId)?.modset : '').filter((v): v is string => !!v))].sort()

  /* Bester Einsatz: höchste Ø Missionsbewertung bei mindestens drei Bewertungen */
  const ratingOf = (opId: number) => {
    const aar = y.aarByOp.get(opId)
    const rs = aar ? y.feedback.filter(f => f.aarId === aar.id).map(f => f.mission).filter((x): x is number => x != null) : []
    return rs.length >= 3 ? average(rs) : null
  }
  const rated = myOps.map(x => ({ ...x, rating: ratingOf(x.o.id) })).filter(x => x.rating != null)
  const top = rated.length ? rated.reduce((a, b) => b.rating! > a.rating! ? b : a) : null
  const allRatings = y.ops.map(o => ratingOf(o.id)).filter((r): r is number => r != null)
  let bestOp = null
  if (top) {
    const aar = y.aarByOp.get(top.o.id)!
    const timeline = await db.select({ time: s.aarTimeline.time, text: s.aarTimeline.text }).from(s.aarTimeline).where(eq(s.aarTimeline.aarId, aar.id)).orderBy(asc(s.aarTimeline.sort), asc(s.aarTimeline.id))
    const slot = mySlots.find(x => x.aarId === aar.id)
    const zeusMain = y.zeus.find(z => z.operationId === top.o.id && z.position === 1)
    bestOp = {
      operationId: top.o.id,
      title: top.o.title,
      date: top.o.date,
      map: top.o.map,
      duration: top.o.duration != null ? fmtHours(Number(top.o.duration)) : null,
      role: top.p.role,
      callsign: slot ? callsignOf(slot.group, slot.sort) : '',
      zeus: zeusMain ? (zeusMain.memberId ? nameOf(zeusMain.memberId) : zeusMain.name) : '',
      rating: top.rating!,
      avg: average(allRatings),
      summary: (aar.summary ?? '').trim().slice(0, 400),
      timeline: timeline.slice(0, 6),
    }
  }

  /* Beurteilungen */
  const myAarIds = new Set(myOps.map(x => y.aarByOp.get(x.o.id)?.id).filter((v): v is number => v != null))
  const myRatings = y.feedback.filter(f => myAarIds.has(f.aarId)).map(f => f.mission).filter((x): x is number => x != null)
  const praiseTexts = ch.praise ? y.praise.filter(p => p.to === memberId).sort((a, b) => b.text.length - a.text.length).map(p => p.text.trim()).filter(t => t.length >= 8 && t.length <= 180).slice(0, 4) : []

  /* Laufbahn */
  const career = [
    ...y.records.filter(r => r.memberId === memberId && (r.kind === 'BEFÖRDERUNG' || r.kind === 'QUALIFIKATION')).map(r => ({ date: r.date, text: r.text })),
    ...y.milestones.filter(x => x.memberId === memberId).map(x => ({ date: x.on, text: `Meilenstein ${x.name}` })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10)
  const promotions = y.records.filter(r => r.memberId === memberId && r.kind === 'BEFÖRDERUNG').length
  const grantsThisYear = (await db.select({ at: s.unlockGrant.at }).from(s.unlockGrant).where(eq(s.unlockGrant.memberId, memberId))).filter(g => g.at.getUTCFullYear() === opts.year).length
  const sanctionFree = !y.records.some(r => r.memberId === memberId && r.kind === 'SANKTION')

  /* Zeus-Kapitel */
  const asZeus = y.zeus.filter(z => z.memberId === memberId)
  let zeus = null
  if (ch.zeus && asZeus.length) {
    const ratings = zeusRatings(y)
    const opsZ = [...new Set(asZeus.map(z => z.operationId))].map(id => y.opById.get(id)!).sort((a, b) => a.date.localeCompare(b.date))
    const allZeusAvg = average([...ratings.values()].map(rs => average(rs)))
    const zeusOpsPer = [...new Set(y.zeus.filter(z => z.memberId).map(z => z.memberId!))].map(id => new Set(y.zeus.filter(z => z.memberId === id).map(z => z.operationId)).size)
    zeus = {
      operations: opsZ.length,
      players: sum(opsZ.map(o => y.parts.filter(p => p.operationId === o.id).length)),
      rating: ratings.has(memberId) ? average(ratings.get(memberId)!) : null,
      avgRating: allZeusAvg || null,
      avgOperations: average(zeusOpsPer),
      built: y.ops.filter(o => o.builderId === memberId).length,
      list: opsZ.slice(-6).reverse().map((o) => {
        const aar = y.aarByOp.get(o.id)
        const rs = aar ? zeusScores(y, aar.id, memberId) : []
        return { title: o.title, map: o.map, players: y.parts.filter(p => p.operationId === o.id).length, rating: rs.length ? average(rs) : null }
      }),
    }
  }

  /* Einheit */
  const unitHours = round1(sum(y.parts.map(p => y.creditOf(p))))
  const monthCounts = Array.from({ length: 12 }, (_, i) => y.ops.filter(o => Number(o.date.slice(5, 7)) === i + 1).length)
  const bestMonth = monthCounts.indexOf(Math.max(...monthCounts))
  const unitBlock = ch.unit
    ? {
        operations: y.ops.length,
        hours: unitHours,
        active: y.activeIds.length,
        newMembers: y.records.filter(r => r.kind === 'EINTRITT').length,
        promotions: y.records.filter(r => r.kind === 'BEFÖRDERUNG').length,
        topMap: countBy(y.ops, o => o.map || null)[0]?.[0] ?? null,
        bestMonth: y.ops.length ? { name: MONTHS[bestMonth]!, operations: monthCounts[bestMonth]! } : null,
        modsetUpdates: y.modsetVersions.length,
        feedbacks: y.feedback.length,
        share: unitHours ? round1(m.hours / unitHours * 100) : 0,
      }
    : null

  const type = playerType({
    mainShare: m.mainShare,
    streak: streak.length,
    roles: roles.length,
    topRoleShare: roles[0] && mine.length ? roles[0][1] / mine.length : 0,
    maps: maps.length,
    lateNights,
    joinedThisYear: !!me.joinedOn && me.joinedOn >= `${opts.year}-01-01`,
    operations: mine.length,
  })

  const rank = me.rankId ? ranks.byId.get(me.rankId)?.name ?? null : null
  const monthsMax = Math.max(1, ...m.months, ...(avg?.months ?? []))
  const strongest = m.months.indexOf(Math.max(...m.months))

  return {
    year: opts.year,
    short,
    chapters: ch,
    me: { callsign: me.callsign, rank, unit: unit?.name ?? null, joinedOn: me.joinedOn, memberNo: String(me.id).padStart(4, '0') },
    totals: {
      operations: m.operations,
      hours: m.hours,
      hoursText: fmtHours(m.hours),
      days: hoursAsDays(m.hours),
      training: m.training,
      mainAttended: m.mainAttended,
      mainTotal: mainOps.length,
      mainShare: pct(m.mainAttended, mainOps.length),
      first: myOps[0] ? { title: myOps[0].o.title, date: dayMonth(myOps[0].o.date as IsoDate) } : null,
      last: myOps.at(-1) ? { title: myOps.at(-1)!.o.title, date: dayMonth(myOps.at(-1)!.o.date as IsoDate) } : null,
      longest: longest ? { title: longest.o.title, duration: fmtHours(Number(longest.o.duration)) } : null,
      shortest: shortest && shortest !== longest ? { title: shortest.o.title, duration: fmtHours(Number(shortest.o.duration)) } : null,
      aborted,
      weekday: weekday ? { name: weekday[0], count: weekday[1] } : null,
    },
    byType,
    streak: { length: streak.length, from: dayMonth(streak.from), to: dayMonth(streak.to) },
    months: m.months.map((h, i) => ({ label: MONTHS[i]!.slice(0, 3), hours: h, avg: avg?.months[i] ?? null, w: Math.round(h / monthsMax * 100), wa: avg ? Math.round(avg.months[i]! / monthsMax * 100) : null })),
    strongestMonth: m.hours ? { name: MONTHS[strongest]!, hours: m.months[strongest]!, operations: myOps.filter(x => Number(x.o.date.slice(5, 7)) === strongest + 1).length, avg: avg?.months[strongest] ?? null } : null,
    roles: roles.slice(0, 6).map(([name, count]) => ({ name, count })),
    rolesCount: roles.length,
    areas,
    maps,
    arma: ch.arma
      ? {
          callsign: calls[0] ? { name: calls[0][0], count: calls[0][1], others: calls.slice(1, 3).map(([name, count]) => ({ name, count })) } : null,
          sides: sides.map(([side, count]) => ({ side, count })),
          dlcs,
          modsets,
          latest: latest ? { time: latest.time, title: latest.title } : null,
          lateNights,
        }
      : null,
    comrades: ch.comrades ? { top: topComrades, distinct: comrades.size, newFaces: newFaces.size, zeus: zeusUnder } : null,
    bestOp,
    rating: {
      bestNamed: m.bestNamed,
      praise: m.praise,
      feedbackShare: Math.round(m.feedbackShare * 100),
      avgRating: myRatings.length ? average(myRatings) : null,
      quotes: praiseTexts,
    },
    career: { entries: career, promotions, grants: grantsThisYear, milestones: y.milestones.filter(x => x.memberId === memberId).length, sanctionFree, trainings: [...new Set(y.trainings.filter(t => t.memberId === memberId && t.kind === 'training').map(t => t.title))].slice(0, 4) },
    type: { key: type, ...PLAYER_TYPES[type] },
    zeus,
    unit: unitBlock,
    avg: avg
      ? {
          members: avg.members,
          operations: avg.operations,
          hours: avg.hours,
          mainShare: avg.mainShare,
          training: avg.training,
          roles: avg.roles,
          maps: avg.maps,
          comrades: avg.comrades,
          bestNamed: avg.bestNamed,
          praise: avg.praise,
          feedbackShare: avg.feedbackShare,
          streak: avg.streak,
        }
      : null,
  }
}

export type YearReview = Awaited<ReturnType<typeof buildYearReview>>

/** Eigener Rückblick fürs Dashboard; null, wenn ausgeschaltet oder außerhalb des Zeitraums (außer Vorschau) */
export async function ownYearReview(db: Db, memberId: number, opts: { preview?: boolean } = {}) {
  const st = await loadYearReviewSettings(db)
  if (!opts.preview && !yearReviewVisible(st, today() as IsoDate)) return null
  const review = await buildYearReview(db, memberId, st)
  if (!review.totals.operations && !opts.preview) return null
  return { designs: st.designs as YearReviewDesign[], defaultDesign: st.defaultDesign, until: st.showUntil, review }
}

/** Nur für die Einstellungsseite: wie viele Mitglieder einen Rückblick bekämen */
export async function yearReviewReach(db: Db, year: number, minOperations: number) {
  const y = await yearData(db, year)
  const counts = y.activeIds.map(id => y.parts.filter(p => p.memberId === id).length)
  return { active: counts.length, full: counts.filter(n => n >= minOperations).length, short: counts.filter(n => n > 0 && n < minOperations).length, operations: y.ops.length }
}

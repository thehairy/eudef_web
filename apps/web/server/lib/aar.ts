/**
 * After Action Report (Phase 6): ausstehende AARs, Frist und Sperre, Formular-Daten und „AAR veröffentlichen“.
 * Erst der AAR erzeugt den Einsatz (operation) mit Teilnahmen, Stunden, Ausbildungszeit, Fehlen und archivierter
 * Besetzung (AA-01). Die Einsatzzeit wird zurückgehalten, bis die Person ihr Pflicht-Feedback abgegeben hat.
 */
import { and, asc, eq, inArray, isNull, lte, schema as s, type Database } from '@eudef/db'
import {
  aarAbsentees, aarCredit, aarDefaultEnd, type AbortHours, abortHoursFor, abortHoursLabel, aarDueState, type AarResult, aarWindow, attendanceInstant, berlinDate, type DrillCandidate, type EventType,
  eventTypeLabel, fmtHours, groupShortName, partCredit, promotionEventType, slotKey, trainerFactorOf,
  FEEDBACK_ALWAYS_REQUIRED, factorNeedsApproval, factorOf, feedbackRequiredDefault, missionRunning,
} from '@eudef/domain'
import { requestCandidateReviews } from './candidates.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { canManageMission, loadMaster, loadMissionState, loadUnlockCodes, type MissionState } from './mission-data.ts'
import type { Db } from './people.ts'
import { promotionAreas, pronouncePlan } from './promotions.ts'
import { syncAutoOffensesOf } from './sanctions.ts'
import { notifyFeedbackOpen } from './aar-discord.ts'
import { factorPendingNote, notifyFactorRequest } from './aar-factor.ts'
import { freezeMissionArms } from './briefing-arms.ts'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

export interface Viewer extends Actor {
  permissions: readonly string[]
}

/* ------------------------------------------------------------------ Einstellungen */

export async function trainerFactor(db: Db): Promise<number> {
  const [r] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, 'trainerFactor'))
  return trainerFactorOf(r?.value)
}

/* ------------------------------------------------------------------ Ausstehende AARs (AA-02, AA-03, MI-05) */

/** Missionen, die abgeschlossen sind und noch keinen AAR haben; mit `hauptzeusId` nur die eigenen */
export async function pendingAars(db: Db, opts: { hauptzeusId?: number, now?: Date } = {}) {
  const now = opts.now ?? new Date()
  const rows = await db.select({ id: s.mission.id, title: s.mission.title, type: s.mission.type, startsAt: s.mission.startsAt, endsAt: s.mission.endsAt, closedAt: s.mission.closedAt, zeusId: s.missionZeus.memberId })
    .from(s.mission)
    .leftJoin(s.missionZeus, and(eq(s.missionZeus.missionId, s.mission.id), eq(s.missionZeus.position, 1)))
    .leftJoin(s.operation, eq(s.operation.missionId, s.mission.id))
    .where(and(eq(s.mission.status, 'published'), lte(s.mission.closedAt, now), isNull(s.operation.id)))
    .orderBy(asc(s.mission.endsAt))
  return rows.filter(r => opts.hauptzeusId == null || r.zeusId === opts.hauptzeusId).map((r) => {
    const d = aarDueState(r.type, r.closedAt, now)
    return { id: r.id, title: r.title, type: r.type, typeLabel: eventTypeLabel(r.type), endsAt: r.endsAt, deadline: d.deadline, overdue: d.overdue, msLeft: d.msLeft }
  })
}

/** Überfälliger eigener AAR sperrt „Mission erstellen“ (AA-03, MI-06) */
export async function aarBlock(db: Db, memberId: number, now = new Date()) {
  return (await pendingAars(db, { hauptzeusId: memberId, now })).find(x => x.overdue) ?? null
}

/* ------------------------------------------------------------------ Formular */

async function drillCandidates(db: Db, st: MissionState): Promise<DrillCandidate[]> {
  const people = await db.select({ id: s.member.id, exempt: s.career.exemptFromDrills })
    .from(s.member).leftJoin(s.career, eq(s.career.id, s.member.careerId))
    .where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn)))
  const req = await db.select().from(s.drillAbsenceRequest).where(eq(s.drillAbsenceRequest.missionId, st.m.id))
  return people.map(p => ({
    memberId: p.id,
    exempt: !!p.exempt,
    signup: st.signups.get(p.id)?.status ?? null,
    comment: st.signups.get(p.id)?.comment ?? '',
    onLeave: st.onLeave.has(p.id),
    request: (() => {
      const r = req.find(x => x.memberId === p.id)
      return r ? { status: r.status, decisionReason: r.decisionReason } : null
    })(),
  }))
}

const hm = (d: Date) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)

function slotLabelOf(st: MissionState, key: string, roleName: (id: number) => string): string {
  const g = st.groups.find(x => x.key === key.slice(0, key.lastIndexOf(':')))
  const sl = g?.slots[Number(key.slice(key.lastIndexOf(':') + 1))]
  return g && sl ? `${groupShortName(g.name)} – ${roleName(sl.roleId)}` : ''
}

/** Daten für das AAR-Formular (AA-26): Personen, Rollen, Bereiche, Manöver-Pflichtige, vorgemerkte Beförderungen */
export async function aarForm(db: Db, missionId: number, v: Viewer, now = new Date()) {
  const st = await loadMissionState(db, missionId)
  if (!st) return null
  const may = canManageMission(st, { memberId: v.id, permissions: v.permissions })
  const [op] = await db.select({ id: s.operation.id }).from(s.operation).where(eq(s.operation.missionId, missionId))
  const master = await loadMaster(db)
  const members = await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member)
    .where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn))).orderBy(asc(s.member.callsign))
  const planned = Object.entries(st.assignment).map(([key, memberId]) => {
    const g = st.groups.find(x => x.key === key.slice(0, key.lastIndexOf(':')))!
    const sl = g.slots[Number(key.slice(key.lastIndexOf(':') + 1))]!
    return { key, slotId: sl.id!, memberId, roleId: sl.roleId, roleLabel: slotLabelOf(st, key, master.roleName) }
  })
  const plans = await db.select({ id: s.promotionPlan.id, memberId: s.promotionPlan.memberId, toRank: s.rank.name, by: s.member.callsign })
    .from(s.promotionPlan).innerJoin(s.rank, eq(s.rank.id, s.promotionPlan.toRankId)).leftJoin(s.member, eq(s.member.id, s.promotionPlan.createdById))
    .where(eq(s.promotionPlan.status, 'planned'))
  const due = aarDueState(st.m.type, st.m.closedAt, now)
  /* WUN-46: Ab Missionsbeginn darf der AAR schon ausgefüllt werden (Zwischenstand), veröffentlicht wird erst nach dem Ende */
  const running = !op && missionRunning(st.m, now)
  const draft = may ? await loadAarDraft(db, missionId) : null
  return {
    missionId,
    type: st.m.type as EventType,
    title: st.m.title,
    open: (due.due || running) && !op && st.m.status === 'published',
    running,
    canPublish: due.due && !op && st.m.status === 'published',
    draft,
    published: !!op,
    operationId: op?.id ?? null,
    mayEdit: may,
    deadline: due.deadline,
    overdue: due.overdue,
    defaults: { start: hm(st.m.startsAt), end: hm(aarDefaultEnd(st.m, st.m.abortHours)) },
    /* Vorzeitig beendet bzw. abgebrochen (Vorschlag aus „Mission beenden“, im AAR änderbar) */
    end: {
      early: !!st.m.plannedEndsAt && st.m.endsAt < st.m.plannedEndsAt,
      overtime: !!st.m.plannedEndsAt && st.m.endsAt > st.m.plannedEndsAt,
      plannedEnd: st.m.plannedEndsAt ? hm(st.m.plannedEndsAt) : hm(st.m.endsAt),
      actualEnd: hm(st.m.endsAt),
      aborted: !!st.m.abortedAt,
      reason: st.m.abortReason,
      hours: st.m.abortHours,
      options: abortHoursFor(st.m.type as EventType).map(x => ({ key: x.key, label: x.label, hint: x.hint })),
      kiAreaId: promotionAreas(master.areas, master.promotionAreaIds).ki,
    },
    trainerFactor: await trainerFactor(db),
    /** WUN-47: Faktor frei setzen nur mit „Alle Missionen verwalten“, sonst wartet ein Faktor ≠ 1 auf Genehmigung */
    factorFree: v.permissions.includes('mission.manage'),
    trainerId: st.m.type === 'training'
      ? (await db.select({ id: s.missionTraining.trainerId }).from(s.missionTraining).where(eq(s.missionTraining.missionId, missionId)))[0]?.id ?? st.zeusIds[0] ?? null
      : null,
    members,
    planned,
    /* Slots für „Nachslotten“ und Umsetzen; ausgeschaltete Gruppen gehören nicht zur Mission */
    groups: st.groups.filter(g => g.mode !== 'off').map(g => ({
      id: g.id!,
      name: g.name,
      slots: g.slots.map((x, i) => ({ slotId: x.id!, key: slotKey(g.key, i), roleId: x.roleId, areaId: x.areaId, label: `${groupShortName(g.name)} – ${master.roleName(x.roleId)}` })),
    })),
    roles: master.roleList.filter(r => !r.disabled).map(r => ({ id: r.id, name: r.name, areaId: r.areaId })),
    areas: master.areas.map(a => ({ id: a.id, code: a.code, name: a.name, color: a.color, transfers: a.transfers })),
    drill: st.m.type === 'drill' ? await drillCandidates(db, st) : [],
    plans: plans.map(p => ({ id: p.id, memberId: p.memberId, toRank: p.toRank, by: p.by ?? '' })),
    /* Wer die Mission leitet, darf vorgemerkte Beförderungen immer aussprechen (GR-05). Vorschlagen im AAR gibt es nicht mehr. */
    canPronounce: v.permissions.includes('promo.propose') || may,
  }
}

/* ------------------------------------------------------------------ Zwischenstand (WUN-46) */

export interface AarDraftInfo {
  data: unknown
  rev: number
  updatedAt: Date
  updatedBy: string
}

async function loadAarDraft(db: Db, missionId: number): Promise<AarDraftInfo | null> {
  const [r] = await db.select({ data: s.aarDraft.data, rev: s.aarDraft.rev, updatedAt: s.aarDraft.updatedAt, by: s.member.callsign })
    .from(s.aarDraft).leftJoin(s.member, eq(s.member.id, s.aarDraft.updatedById)).where(eq(s.aarDraft.missionId, missionId))
  return r ? { data: r.data, rev: r.rev, updatedAt: r.updatedAt, updatedBy: r.by ?? '' } : null
}

/** Darf der Zwischenstand jetzt gespeichert werden? Ab Missionsbeginn bis zum Veröffentlichen, nur wer den AAR schreibt. */
async function draftGate(db: Database, v: Viewer, missionId: number, now: Date) {
  const st = await loadMissionState(db, missionId)
  if (!st) throw new ServiceError('Mission nicht gefunden.', 404)
  if (!canManageMission(st, { memberId: v.id, permissions: v.permissions })) throw new ServiceError('Den AAR schreiben Hauptzeus, Missionsbauer und „Alle Missionen verwalten“.', 403)
  if (st.m.status !== 'published') throw new ServiceError('Die Mission ist nicht veröffentlicht oder schon archiviert.', 409)
  if (now < st.m.startsAt) throw new ServiceError('Den AAR kannst du ab Missionsbeginn ausfüllen.', 409)
  const [op] = await db.select({ id: s.operation.id }).from(s.operation).where(eq(s.operation.missionId, missionId))
  if (op) throw new ServiceError('Der AAR ist schon veröffentlicht.', 409)
}

/**
 * Zwischenstand speichern. `rev` ist der Stand, auf dem der Browser aufbaut (0 = noch keiner); hat inzwischen
 * jemand anderes gespeichert, kommt `conflict` mit dem aktuellen Stand zurück, statt ihn still zu überschreiben.
 * `force` überschreibt bewusst.
 */
export async function saveAarDraft(db: Database, v: Viewer, missionId: number, input: { data: unknown, rev: number, force?: boolean }, now = new Date()): Promise<{ draft: AarDraftInfo, conflict: boolean }> {
  await draftGate(db, v, missionId, now)
  const size = JSON.stringify(input.data ?? null).length
  if (size > 500_000) throw new ServiceError('Der Zwischenstand ist zu groß.', 413)
  return db.transaction(async (tx: Tx) => {
    const [cur] = await tx.select({ rev: s.aarDraft.rev }).from(s.aarDraft).where(eq(s.aarDraft.missionId, missionId)).for('update')
    if (!input.force && (cur?.rev ?? 0) !== input.rev) return { draft: (await loadAarDraft(tx, missionId))!, conflict: true }
    const rev = (cur?.rev ?? 0) + 1
    if (cur) await tx.update(s.aarDraft).set({ data: input.data, rev, updatedById: v.id, updatedAt: now }).where(eq(s.aarDraft.missionId, missionId))
    else await tx.insert(s.aarDraft).values({ missionId, data: input.data, rev, updatedById: v.id, updatedAt: now })
    return { draft: (await loadAarDraft(tx, missionId))!, conflict: false }
  })
}

/** Zwischenstand verwerfen („Entwurf verwerfen“) */
export async function deleteAarDraft(db: Database, v: Viewer, missionId: number, now = new Date()): Promise<void> {
  await draftGate(db, v, missionId, now)
  await db.delete(s.aarDraft).where(eq(s.aarDraft.missionId, missionId))
}

/* ------------------------------------------------------------------ Veröffentlichen (AA-29) */

export interface AarSeat {
  memberId: number
  /** Slot der Mission; null bei neuem Slot */
  slotId: number | null
  newSlot: { groupId: number, roleId: number } | null
  /** Bereich (Stundenkonto); leer = Bereich des Slots */
  areaId: number | null
  from: string
  to: string
}

export interface AarInput {
  result: AarResult | null
  summary: string
  timeline: { time: string, text: string }[]
  start: string
  end: string
  factor: string
  seats: AarSeat[]
  absences: { memberId: number, status: 'unexcused' | 'excused', reason: string }[]
  extraTraining: { areaId: number, hours: number }[]
  pronounce: number[]
  /** Mission abgebrochen: Stundenregel (Pflicht, außer Offduty) und Grund; null = nicht abgebrochen */
  abort?: { hours: AbortHours | null, reason: string } | null
  /** Feedback ist Pflicht; bei Hauptevent und Manöver immer, sonst Wahl dessen, der den AAR schreibt (leer = Standard) */
  feedbackRequired?: boolean | null
  /** Zusatzblock im Feedbackbogen (Story, Hintergrund, Einsatzziele, „Was kann der Zeus verbessern?“) */
  extraFeedback?: boolean
}

const round2 = (n: number) => Math.round(n * 100) / 100

export async function publishAar(db: Database, v: Viewer, missionId: number, input: AarInput, now = new Date()): Promise<{ operationId: number }> {
  const res = await publishAarTx(db, v, missionId, input, now)
  /* Anwärter-Bewertungen anfragen (Schritt 7); ein Fehler hier darf das Veröffentlichen nicht rückgängig machen */
  try {
    const [a] = await db.select({ id: s.aar.id }).from(s.aar).where(eq(s.aar.operationId, res.operationId))
    if (a) await requestCandidateReviews(db, a.id, now)
  }
  catch (e) {
    console.error('[aar] Anwärter-Bewertungen anfragen fehlgeschlagen', e)
  }
  /* Discord „Feedback offen“ an Teilnehmer und Zeus (über die Outbox) */
  try {
    await notifyFeedbackOpen(db, res.operationId, now)
  }
  catch (e) {
    console.error('[aar] Discord „Feedback offen“ fehlgeschlagen', e)
  }
  /* WUN-47: Faktor wartet auf Genehmigung → Glocke an alle mit „Alle Missionen verwalten“ */
  if (res.factorPending) {
    try {
      await notifyFactorRequest(db, res.operationId, v, now)
    }
    catch (e) {
      console.error('[aar] Benachrichtigung „Faktor wartet auf Genehmigung“ fehlgeschlagen', e)
    }
  }
  return { operationId: res.operationId }
}

function publishAarTx(db: Database, v: Viewer, missionId: number, input: AarInput, now: Date): Promise<{ operationId: number, factorPending: boolean }> {
  return db.transaction(async (tx: Tx) => {
    const [row] = await tx.select({ id: s.mission.id }).from(s.mission).where(eq(s.mission.id, missionId)).for('update')
    if (!row) throw new ServiceError('Mission nicht gefunden.', 404)
    const st = (await loadMissionState(tx, missionId))!
    if (!canManageMission(st, { memberId: v.id, permissions: v.permissions })) throw new ServiceError('Den AAR schreiben Hauptzeus, Missionsbauer und „Alle Missionen verwalten“.', 403)
    if (st.m.status !== 'published') throw new ServiceError('Die Mission ist nicht veröffentlicht oder schon archiviert.', 409)
    if (!st.m.closedAt || now < st.m.closedAt) throw new ServiceError('Veröffentlichen kannst du den AAR erst, wenn die Mission beendet ist.', 409)
    const [dupe] = await tx.select({ id: s.operation.id }).from(s.operation).where(eq(s.operation.missionId, missionId))
    if (dupe) throw new ServiceError('Für diese Mission gibt es schon einen AAR.', 409)
    /* Der Zwischenstand ist mit dem Veröffentlichen erledigt */
    await tx.delete(s.aarDraft).where(eq(s.aarDraft.missionId, missionId))
    const master = await loadMaster(tx)
    const type = st.m.type as EventType
    const day = berlinDate(st.m.startsAt)
    let win: { startsAt: Date, endsAt: Date }
    try {
      win = aarWindow(day, input.start, input.end)
    }
    catch {
      throw new ServiceError('Bitte Beginn und Ende als Uhrzeit eintragen.', 400)
    }
    const abortOpts = abortHoursFor(type).map(x => x.key as AbortHours)
    const abort = input.abort ? { hours: input.abort.hours, reason: input.abort.reason.trim().slice(0, 512) } : null
    if (abort && abortOpts.length && (!abort.hours || !abortOpts.includes(abort.hours))) throw new ServiceError('Abgebrochen: Bitte wählen, wie die Stunden gutgeschrieben werden.', 400)
    /* Offduty schreibt ohnehin nichts gut: als „Keine Zeit“ vermerken, damit der Abbruch erkennbar bleibt */
    if (abort && !abortOpts.length) abort.hours = 'none'
    /* WUN-47: Ohne „Alle Missionen verwalten“ wartet ein Faktor ≠ 1 auf Genehmigung; bis dahin zählt Faktor 1 */
    const factorPending = factorNeedsApproval(type, input.factor, abort?.hours ?? null, v.permissions.includes('mission.manage'))
    const requested = factorOf(input.factor)
    const c = aarCredit(type, input.start, input.end, factorPending ? 1 : input.factor, false, abort?.hours ?? null)
    /* „Nur Kern-Infanterie“: alle Teilnehmer im Bereich KI statt im Slot-Bereich */
    const kiArea = abort?.hours === 'core_inf' ? promotionAreas(master.areas, master.promotionAreaIds).ki : null
    const tf = await trainerFactor(tx)

    /* Besetzung prüfen */
    const slotById = new Map<number, { key: string, groupId: number, roleId: number, areaId: number }>()
    for (const g of st.groups) g.slots.forEach((x, i) => slotById.set(x.id!, { key: slotKey(g.key, i), groupId: g.id!, roleId: x.roleId, areaId: x.areaId }))
    const memberIds = [...new Set(input.seats.map(x => x.memberId))]
    if (memberIds.length !== input.seats.length) throw new ServiceError('Eine Person steht doppelt in der Anwesenheit.', 400)
    const usedSlots = new Set<number>()
    const known = memberIds.length ? await tx.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, memberIds)) : []
    if (known.length !== memberIds.length) throw new ServiceError('Unbekanntes Mitglied in der Anwesenheit.', 400)
    for (const x of input.seats) {
      if (x.slotId != null) {
        if (!slotById.has(x.slotId)) throw new ServiceError('Unbekannter Slot in der Anwesenheit.', 400)
        if (usedSlots.has(x.slotId)) throw new ServiceError('Ein Slot ist doppelt besetzt.', 400)
        usedSlots.add(x.slotId)
      }
      else if (!x.newSlot || !st.groups.some(g => g.id === x.newSlot!.groupId) || !master.roles.has(x.newSlot.roleId)) {
        throw new ServiceError('Neuer Slot: Gruppe und Rolle wählen.', 400)
      }
      if (x.areaId != null && !master.areas.some(a => a.id === x.areaId)) throw new ServiceError('Unbekannter Bereich.', 400)
    }
    for (const q of input.extraTraining) {
      if (!master.areas.some(a => a.id === q.areaId) || !(q.hours > 0)) throw new ServiceError('Zusätzliche Ausbildungszeit: Bereich und Stunden angeben.', 400)
    }

    const present = new Set(memberIds)
    const planned = Object.entries(st.assignment).map(([key, memberId]) => {
      const g = st.groups.find(x => x.key === key.slice(0, key.lastIndexOf(':')))!
      return { key, memberId, roleId: g.slots[Number(key.slice(key.lastIndexOf(':') + 1))]!.roleId, roleLabel: slotLabelOf(st, key, master.roleName) }
    })
    const plannedSet = new Set(planned.map(p => p.memberId))
    const defaults = aarAbsentees({ type, present, planned, members: type === 'drill' ? await drillCandidates(tx, st) : [] })
    const absences = defaults.map((d) => {
      const o = input.absences.find(a => a.memberId === d.memberId)
      if (!o || d.status === 'open') return d
      return { ...d, status: o.status, reason: o.reason.trim().slice(0, 512) }
    })

    /* Einsatz */
    const names = new Map(known.map(k => [k.id, k.callsign]))
    const allNames = new Map((await tx.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member)
      .where(inArray(s.member.id, [...new Set([...plannedSet, ...st.zeusIds, ...absences.map(a => a.memberId), v.id])]))).map(r => [r.id, r.callsign]))
    for (const [k, n] of names) allNames.set(k, n)
    const nameOf = (id: number) => allNames.get(id) ?? 'Ehemaliges Mitglied'
    const [map] = st.m.mapId ? await tx.select({ name: s.catalogMap.name }).from(s.catalogMap).where(eq(s.catalogMap.id, st.m.mapId)) : []
    const [opRes] = await tx.insert(s.operation).values({
      eventNo: st.m.eventNo,
      missionId,
      type,
      title: abort ? `${st.m.title} (abgebrochen)`.slice(0, 255) : st.m.title,
      date: day,
      startsAt: win.startsAt,
      endsAt: win.endsAt,
      mapName: map?.name ?? st.m.mapName,
      creditHours: c.operationCredit,
      durationHours: c.duration,
      offDutyCounted: false,
      builderId: st.m.builderId,
    })
    const operationId = (opRes as { insertId: number }).insertId
    if (st.zeusIds.length) await tx.insert(s.operationZeus).values(st.zeusIds.map((id, i) => ({ operationId, position: i + 1, memberId: id, displayName: nameOf(id) })))

    /* Teilnahmen */
    const notes: string[] = []
    const partial: string[] = []
    const seatInfo = input.seats.map((x) => {
      const sl = x.slotId != null ? slotById.get(x.slotId)! : null
      const roleId = sl ? sl.roleId : x.newSlot!.roleId
      const areaId = kiArea ?? x.areaId ?? sl?.areaId ?? master.roles.get(roleId)?.areaId ?? master.areas[0]!.id
      const timed = !!(x.from || x.to)
      const cr = timed ? partCredit(input.start, input.end, x.from, x.to, c.factor) : c.credit
      if (timed && cr !== c.credit) partial.push(`${nameOf(x.memberId)} ${x.from || input.start}–${x.to || input.end} (${fmtHours(cr)})`)
      return { ...x, roleId, areaId, credit: cr, timed: timed && cr !== c.credit }
    })
    if (seatInfo.length) {
      await tx.insert(s.participation).values(seatInfo.map(x => ({
        operationId,
        memberId: x.memberId,
        roleId: x.roleId,
        roleName: master.roleName(x.roleId),
        areaId: x.areaId,
        creditHours: type === 'training' ? null : x.timed ? x.credit : null,
        arrivedAt: attendanceInstant(day, input.start, x.from),
        leftAt: attendanceInstant(day, input.start, x.to),
        partial: x.timed,
      })))
    }

    /* Ausbildungszeit (AA-11, AA-14, AD-26) */
    const trainerId = type === 'training'
      ? (await tx.select({ id: s.missionTraining.trainerId, areaId: s.missionTraining.areaId }).from(s.missionTraining).where(eq(s.missionTraining.missionId, missionId)))[0]
      : undefined
    const trBy = type === 'training' ? (trainerId?.id ?? st.zeusIds[0] ?? null) : (st.zeusIds[0] ?? null)
    const trArea = trainerId?.areaId ?? master.areas[0]!.id
    const book = async (title: string, kind: 'training' | 'trainer' | 'extra', areaId: number, hours: number, members: number[]) => {
      if (!(hours > 0) || !members.length) return
      const [b] = await tx.insert(s.trainingBooking).values({ title, kind, areaId, trainerId: trBy, trainerName: trBy ? nameOf(trBy) : '', hours, date: day, operationId })
      await tx.insert(s.trainingCredit).values(members.map(m => ({ bookingId: (b as { insertId: number }).insertId, memberId: m })))
    }
    if (abort) notes.push(`Mission abgebrochen${abort.reason ? `: ${abort.reason}` : ''}${abortOpts.length && abort.hours ? ` · Stunden: ${abortHoursLabel(abort.hours)}` : ''}`)
    if (type === 'training' && abort?.hours === 'none') {
      notes.push('Ausbildung abgebrochen: keine Ausbildungszeit gutgeschrieben')
    }
    else if (type === 'training') {
      const byHours = new Map<number, number[]>()
      for (const x of seatInfo) if (x.memberId !== trBy) byHours.set(x.credit, [...(byHours.get(x.credit) ?? []), x.memberId])
      for (const [h, ms] of byHours) await book(st.m.title, 'training', trArea, h, ms)
      const trH = round2(c.credit * tf)
      if (trBy) await book(`${st.m.title} (Ausbilder)`, 'trainer', trArea, trH, [trBy])
      notes.push(`Ausbildung: ${fmtHours(c.credit)} Ausbildungszeit im Bereich ${master.areas.find(a => a.id === trArea)?.name ?? ''} für alle Teilnehmer, der Ausbilder (${trBy ? nameOf(trBy) : '—'}) erhält ${fmtHours(trH)} (Faktor ${String(tf).replace('.', ',')}) – keine Einsatzzeit`)
    }
    const extra = type === 'drill' || type === 'training' ? input.extraTraining : []
    const suffix = type === 'training' ? ' (zusätzlich)' : ' (Manöver)'
    for (const q of extra) await book(st.m.title + suffix, 'extra', q.areaId, round2(q.hours), seatInfo.map(x => x.memberId))
    if (extra.length) notes.push(`Zusätzliche Ausbildungszeit für alle Teilnehmer: ${extra.map(q => `${fmtHours(q.hours)} ${master.areas.find(a => a.id === q.areaId)?.name ?? ''}`).join(', ')}`)
    if (type === 'off_duty') notes.push('Offduty: keine Zeiten gutgeschrieben (Freigabe in der Nachbearbeitung möglich)')
    else if (abort?.hours === 'none') notes.push('Keine Einsatzzeit gutgeschrieben (abgebrochen)')
    else if (c.factor !== 1) notes.push(`Faktor ${String(c.factor).replace('.', ',')} auf die Missionszeit gutgeschrieben (${fmtHours(c.credit)})`)
    if (factorPending) notes.push(factorPendingNote(requested))
    if (partial.length) notes.push(`Anteilige Einsatzzeit: ${partial.join(', ')}`)

    /* Vorgemerkte Beförderungen aussprechen (nur abgehakte; Hauptevent und Manöver). Wer die Mission leitet, darf das immer (GR-05). */
    if (promotionEventType(type) && input.pronounce.length) {
      const plans = await tx.select({ id: s.promotionPlan.id, memberId: s.promotionPlan.memberId })
        .from(s.promotionPlan).where(and(inArray(s.promotionPlan.id, input.pronounce), eq(s.promotionPlan.status, 'planned')))
      for (const p of plans.filter(x => present.has(x.memberId))) {
        const r = await pronouncePlan(tx, v, p.id, `bei „${st.m.title}“`, { operationId, date: day, now })
        if (r) notes.push(`Beförderung ausgesprochen: ${nameOf(p.memberId)} → ${r.to}`)
      }
    }
    /* AAR */
    const nU = absences.filter(a => a.status === 'unexcused').length
    const nO = absences.filter(a => a.status === 'open').length
    if (absences.length) notes.push(`Fehlen erfasst: ${nU} unentschuldigt, ${absences.length - nU - nO} entschuldigt${nO ? `, ${nO} Abmeldung(en) noch offen` : ''}`)
    const [aarRes] = await tx.insert(s.aar).values({
      operationId,
      status: 'final',
      result: input.result,
      summary: input.summary.trim() || null,
      creditStart: win.startsAt,
      creditEnd: win.endsAt,
      creditFactor: type === 'off_duty' || abort?.hours === 'none' ? 1 : c.factor,
      notes,
      extraTraining: extra.length ? extra : null,
      feedbackRequired: FEEDBACK_ALWAYS_REQUIRED.includes(type) || (input.feedbackRequired ?? feedbackRequiredDefault(type)),
      extraFeedback: type !== 'training' && !!input.extraFeedback,
      abortHours: abort?.hours ?? null,
      abortReason: abort?.reason ?? '',
      authorId: v.id,
      finalizedAt: now,
      ...(factorPending ? { factorRequest: requested, factorStatus: 'pending' as const } : {}),
    })
    const aarId = (aarRes as { insertId: number }).insertId
    const tl = input.timeline.filter(t => t.text.trim())
    if (tl.length) await tx.insert(s.aarTimeline).values(tl.map((t, i) => ({ aarId, time: t.time.slice(0, 5), text: t.text.trim().slice(0, 512), sort: i })))

    if (absences.length) {
      await tx.insert(s.absence).values(absences.map(a => ({
        aarId,
        memberId: a.memberId,
        status: a.status,
        reason: a.reason.slice(0, 512),
        roleId: a.roleId,
        roleLabel: a.roleLabel.slice(0, 128),
        kind: a.kind,
        byId: v.id,
      })))
    }

    /* Archivierte Besetzung (AA-23): wie die Slotliste, mit Nachslotten, Umsetzen, neuen Slots und Fehlen */
    /* Automatische Matrix-Einträge bei unentschuldigtem Fehlen (Manöver, Ausbildung; SA-10) */
    await syncAutoOffensesOf(tx, operationId, absences.filter(a => a.status === 'unexcused').map(a => a.memberId), now)

    const codeOf = await loadUnlockCodes(tx, master, [...plannedSet], { at: st.m.startsAt })
    const zeusConfirmed = new Set(st.assignments.filter(a => a.zeusConfirmed).map(a => a.key))
    const seatBySlot = new Map(seatInfo.filter(x => x.slotId != null).map(x => [x.slotId!, x]))
    const slotRows: (typeof s.aarSlot.$inferInsert)[] = []
    st.groups.forEach((g, gi) => {
      const hasPeople = g.slots.some((x, i) => st.assignment[slotKey(g.key, i)] != null || seatBySlot.has(x.id!)) || seatInfo.some(x => x.newSlot?.groupId === g.id)
      if (g.mode === 'off' && !hasPeople) return
      const base = { aarId, groupName: g.name, groupSide: g.side, groupSort: gi }
      let n = 0
      g.slots.forEach((x, i) => {
        const key = slotKey(g.key, i)
        const orig = st.assignment[key] ?? null
        const seat = seatBySlot.get(x.id!)
        const code = orig != null ? (x.fixedMemberId === orig || zeusConfirmed.has(key) ? 'X' : codeOf(orig, x.roleId)) : null
        const level = code === 'X' || code === '1' || code === '2' ? code : null
        const row = { ...base, squadKey: x.squadKey, roleId: x.roleId, roleName: master.roleName(x.roleId), areaId: x.areaId, buddyTeam: x.buddyTeam, sort: n++ }
        if (seat) {
          const same = orig === seat.memberId
          slotRows.push({
            ...row,
            areaId: seat.areaId,
            memberId: seat.memberId,
            unlockLevel: same ? level : null,
            change: same ? null : plannedSet.has(seat.memberId) ? 'at' : 'after',
            fromDisplayName: orig != null && !same ? nameOf(orig) : '',
          })
        }
        else if (orig != null && !present.has(orig)) {
          slotRows.push({ ...row, memberId: orig, unlockLevel: level, noShow: true })
        }
        else {
          slotRows.push(row)
        }
      })
      for (const x of seatInfo.filter(y => y.newSlot?.groupId === g.id)) {
        slotRows.push({ ...base, squadKey: '', roleId: x.roleId, roleName: master.roleName(x.roleId), areaId: x.areaId, memberId: x.memberId, change: 'new', sort: n++ })
      }
    })
    if (slotRows.length) await tx.insert(s.aarSlot).values(slotRows)

    await tx.update(s.mission).set({ status: 'ended', closedAt: st.m.closedAt ?? now }).where(eq(s.mission.id, missionId))
    await freezeMissionArms(tx, missionId)
    await tx.insert(s.auditLog).values({ actorId: v.id, action: 'aar.publish', entity: 'operation', entityId: String(operationId), data: { missionId, attendees: seatInfo.length, absences: absences.length, abort: abort?.hours ?? null, factorRequest: factorPending ? requested : null } })
    return { operationId, factorPending }
  })
}

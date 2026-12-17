/**
 * Vergangene Events (Phase 6): Ansicht mit Ergebnis, Verlauf, Besetzung, Fehlen und Feedback-Auswertung,
 * Pflicht-Feedback, Feedback an Personen, Fehlen bearbeiten und „Event nachbearbeiten“ (AA-23 bis AA-30, FB-01 bis FB-10).
 */
import { and, asc, desc, eq, inArray, isNull, schema as s, sql, type Database } from '@eudef/db'
import {
  type AarAnswer, aarCommentsVisible, aarCredit, aarForm, type AarFormItem, aarResultLabel, abortHoursLabel, aarWindow, ABSENCE_LABELS, type AbsenceStatus, attendanceInstant, checkAnswers,
  type EventType, eventTypeLabel, feedbackEditable, feedbackEditUntil, FEEDBACK_ALWAYS_REQUIRED, fmtHours, partCredit, staffelApplies, tierAt, promotionEventType, summarizeAnswers, trainerFactorOf,
} from '@eudef/domain'
import { creditedParticipations, loadAarAnonymity, loadAarCredit, participationRaw } from './aar-credit.ts'
import { activeCalcRules } from './calc-rules.ts'
import { leadOf } from './aar-lead.ts'
import { previousEventValues } from './aar-stats.ts'
import { loadQuestions, storedAnswers } from './aar-questions.ts'
import { trainerFactor } from './aar.ts'
import { factorRequestView } from './aar-factor.ts'
import { candidateEventView } from './candidates.ts'
import { topImages } from './gallery.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { loadMaster } from './mission-data.ts'
import { type Db, insigniaOf, loadRanks } from './people.ts'
import { promotionRequests } from './promotions.ts'
import { syncAutoOffense } from './sanctions.ts'

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

export interface Viewer extends Actor {
  permissions: readonly string[]
  isSuperuser?: boolean
}

const hm = (d: Date | null) => d ? new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d) : ''
const round2 = (n: number) => Math.round(n * 100) / 100

/** Darf das Event leiten (Zeus, Missionsbauer, „Alle Missionen verwalten“) bzw. nachbearbeiten */
async function eventRights(db: Db, operationId: number, v: Viewer) {
  const zeus = (await db.select({ memberId: s.operationZeus.memberId }).from(s.operationZeus).where(eq(s.operationZeus.operationId, operationId))).map(z => z.memberId)
  const [op] = await db.select({ builderId: s.operation.builderId }).from(s.operation).where(eq(s.operation.id, operationId))
  const lead = v.permissions.includes('mission.manage') || zeus.includes(v.id) || op?.builderId === v.id
  return { zeus, lead, edit: v.permissions.includes('event.edit') }
}

/* ------------------------------------------------------------------ Zurückgehaltene Stunden (AA-16) */

/** Teilnahmen, deren Zeit gerade auf den Feedbackbogen wartet (Zeitstaffel aktiv, Bogen offen, Stufe läuft) */
export async function heldParticipations(db: Db, memberIds: number[], now = new Date()) {
  return (await creditedParticipations(db, memberIds, now)).filter(p => p.held)
}

/**
 * Ausstehende Feedbackbögen einer Person (FB-01) als Teilnehmer oder Zeus. Mit Zeitstaffel: solange eine Stufe läuft,
 * mit Gutschrift, Prozent und Ende der Stufe. Ohne Staffel (Testphase, kein Pflicht-Feedback) nur als Einladung,
 * solange der Bogen bearbeitbar ist.
 */
export async function pendingFeedback(db: Db, memberId: number, now = new Date()) {
  const [rule, calc] = await Promise.all([loadAarCredit(db), activeCalcRules(db)])
  const fbFor = (aarId: typeof s.aar.id) => and(eq(s.missionFeedback.aarId, aarId), eq(s.missionFeedback.memberId, memberId))
  const cols = { operationId: s.operation.id, title: s.operation.title, date: s.operation.date, type: s.operation.type, required: s.aar.feedbackRequired, publishedAt: s.aar.finalizedAt }
  const [parts, zeus] = await Promise.all([
    db.select({ ...cols, credit: sql<number>`COALESCE(${s.participation.creditHours}, ${s.operation.creditHours})`.mapWith(Number) })
      .from(s.participation).innerJoin(s.operation, eq(s.operation.id, s.participation.operationId))
      .innerJoin(s.aar, eq(s.aar.operationId, s.operation.id))
      .leftJoin(s.missionFeedback, fbFor(s.aar.id))
      .where(and(eq(s.participation.memberId, memberId), isNull(s.missionFeedback.id))),
    db.select(cols)
      .from(s.operationZeus).innerJoin(s.operation, eq(s.operation.id, s.operationZeus.operationId))
      .innerJoin(s.aar, eq(s.aar.operationId, s.operation.id))
      .leftJoin(s.missionFeedback, fbFor(s.aar.id))
      .where(and(eq(s.operationZeus.memberId, memberId), isNull(s.missionFeedback.id))),
  ])
  type Pending = { operationId: number, title: string, date: string, hours: number, required: boolean, percent: number | null, until: Date | null, next: number | null }
  const out = new Map<number, Pending>()
  const add = (x: typeof zeus[number], credit: number) => {
    if (out.has(x.operationId)) return
    const staffel = staffelApplies(rule, x)
    if (staffel) {
      const t = tierAt(rule, x.publishedAt!, now)
      if (!t.until) return
      out.set(x.operationId, { operationId: x.operationId, title: x.title, date: x.date, hours: calc.hours.scaledCredit(credit, t.percent), required: true, percent: t.percent, until: t.until, next: t.next })
      return
    }
    if (!feedbackEditable(x.date, now)) return
    out.set(x.operationId, { operationId: x.operationId, title: x.title, date: x.date, hours: 0, required: false, percent: null, until: null, next: null })
  }
  for (const p of parts) add(p, p.type === 'training' ? 0 : p.credit)
  for (const z of zeus) add(z, 0)
  return [...out.values()].sort((a, b) => b.date.localeCompare(a.date))
}

/* ------------------------------------------------------------------ Ansicht */

/** Frage des Bogens für die Seite: ohne interne Felder (Statistik, Sortierung) */
function formItemView({ question: q, targets, choices }: AarFormItem) {
  return {
    id: q.id,
    key: q.key,
    section: q.section,
    label: q.label,
    hint: q.hint,
    type: q.type,
    target: q.target,
    required: q.required,
    options: q.options,
    ifAnswer: q.conditions.ifAnswer,
    targets,
    /** Person wählen aus der eigenen Gruppe (fehlt = alle Teilnehmer) */
    choices: choices ?? null,
  }
}

export async function eventView(db: Db, operationId: number, v: Viewer, now = new Date()) {
  const [op] = await db.select().from(s.operation).where(eq(s.operation.id, operationId))
  if (!op) return null
  const [aar] = await db.select().from(s.aar).where(eq(s.aar.operationId, operationId))
  const rights = await eventRights(db, operationId, v)
  const master = await loadMaster(db)
  const ranks = await loadRanks(db)
  const [zeusRows, parts, slots, timeline, absences, feedback, edits, trainings] = await Promise.all([
    db.select({ position: s.operationZeus.position, memberId: s.operationZeus.memberId, name: s.operationZeus.displayName }).from(s.operationZeus).where(eq(s.operationZeus.operationId, operationId)).orderBy(asc(s.operationZeus.position)),
    db.select().from(s.participation).where(eq(s.participation.operationId, operationId)),
    aar ? db.select().from(s.aarSlot).where(eq(s.aarSlot.aarId, aar.id)).orderBy(asc(s.aarSlot.groupSort), asc(s.aarSlot.sort), asc(s.aarSlot.id)) : [],
    aar ? db.select().from(s.aarTimeline).where(eq(s.aarTimeline.aarId, aar.id)).orderBy(asc(s.aarTimeline.sort)) : [],
    aar ? db.select().from(s.absence).where(eq(s.absence.aarId, aar.id)) : [],
    aar ? db.select().from(s.missionFeedback).where(eq(s.missionFeedback.aarId, aar.id)) : [],
    db.select({ id: s.eventEdit.id, at: s.eventEdit.at, text: s.eventEdit.text, by: s.member.callsign }).from(s.eventEdit).leftJoin(s.member, eq(s.member.id, s.eventEdit.byId)).where(eq(s.eventEdit.operationId, operationId)).orderBy(desc(s.eventEdit.id)),
    db.select({ id: s.trainingBooking.id, kind: s.trainingBooking.kind, areaId: s.trainingBooking.areaId, hours: s.trainingBooking.hours }).from(s.trainingBooking).where(eq(s.trainingBooking.operationId, operationId)),
  ])
  const [questions, answers] = await Promise.all([loadQuestions(db), aar ? storedAnswers(db, aar.id) : []])
  const ids = new Set<number>()
  for (const p of parts) if (p.memberId) ids.add(p.memberId)
  for (const x of slots) if (x.memberId) ids.add(x.memberId)
  for (const a of absences) ids.add(a.memberId)
  for (const z of zeusRows) if (z.memberId) ids.add(z.memberId)
  for (const f of feedback) if (f.memberId) ids.add(f.memberId)
  for (const a of answers) for (const id of [a.targetId, a.memberId]) if (id) ids.add(id)
  if (op.builderId) ids.add(op.builderId)
  const people = ids.size ? await db.select({ id: s.member.id, callsign: s.member.callsign, rankId: s.member.rankId }).from(s.member).where(inArray(s.member.id, [...ids])) : []
  const person = new Map(people.map((p) => {
    const r = p.rankId ? ranks.byId.get(p.rankId) : null
    return [p.id, { id: p.id, callsign: p.callsign, rank: r?.abbr ?? '', insignia: r ? insigniaOf(r) : null }]
  }))
  const nameOf = (id: number | null | undefined, fallback = 'Ehemaliges Mitglied') => (id ? person.get(id)?.callsign ?? fallback : fallback)

  const fbBy = new Map(feedback.map(f => [f.memberId, f]))
  const required = !!aar?.feedbackRequired
  const [rule, calc] = await Promise.all([loadAarCredit(db), activeCalcRules(db)])
  const staffel = staffelApplies(rule, { required, publishedAt: aar?.finalizedAt ?? null })
  /** Gespeicherte Gutschrift (zum Bearbeiten) */
  const credit = (p: typeof parts[number]) => p.creditHours ?? op.creditHours
  /** Gutschrift ohne Staffel nach der Rechenregel „Stunden“, die gerade zählt */
  const fullCredit = (p: typeof parts[number]) => calc.hours.participationCredit(participationRaw(op, aar, p))
  /** Gutschrift nach Zeitstaffel (AAR Schritt 2) */
  const creditOf = (memberId: number | null) => {
    const p = parts.find(x => x.memberId === memberId)
    const f = memberId != null ? fbBy.get(memberId) : undefined
    return calc.hours.feedbackCredit(rule, { required, publishedAt: aar?.finalizedAt ?? null, submittedAt: f?.submittedAt ?? null, percent: f?.creditPercent ?? null, credit: p ? fullCredit(p) : 0 }, now)
  }
  const heldOf = (memberId: number | null) => creditOf(memberId).held
  const absOf = new Map(absences.map(a => [a.memberId, a]))

  /* Besetzung, gruppiert wie die Slotliste */
  const groups: { name: string, side: string, slots: unknown[] }[] = []
  for (const x of slots) {
    let g = groups.at(-1)
    if (!g || g.name !== x.groupName) groups.push(g = { name: x.groupName, side: x.groupSide, slots: [] })
    const a = x.memberId ? absOf.get(x.memberId) : undefined
    const absent = x.noShow || (!!a && !parts.some(p => p.memberId === x.memberId))
    g.slots.push({
      id: x.id,
      role: x.roleName,
      area: master.areaName(x.areaId ?? 0),
      member: x.memberId ? person.get(x.memberId) ?? null : null,
      name: x.memberId ? nameOf(x.memberId) : x.displayName,
      filled: !!x.memberId || !!x.displayName,
      absent,
      /* Fehlen von Mitgliedern steht nur in `absence`; `aar_slot.absence` nur bei Ehemaligen aus den Altdaten */
      absence: absent ? (a ? ABSENCE_LABELS[a.status as AbsenceStatus] : !x.memberId && x.absence === 'excused' ? 'Entschuldigt' : !x.memberId && x.absence === 'unexcused' ? 'Unentschuldigt' : 'Nicht erschienen') : '',
      absenceStatus: absent ? (a?.status ?? (x.memberId ? null : x.absence) ?? null) : null,
      tag: x.change === 'after' ? 'NACHGESLOTTET' : x.change === 'at' ? 'UMGESETZT' : x.change === 'new' ? 'NEUER SLOT' : '',
      from: x.fromDisplayName,
      code: x.unlockLevel ?? '',
      buddyTeam: x.buddyTeam,
      held: !absent && heldOf(x.memberId),
    })
  }

  /* Fehlen (AA-19, AA-28): Gründe zu Manöver-Abmeldungen sehen nur Berechtigte */
  const canAbs = rights.lead || rights.edit
  const seeReasons = canAbs || v.permissions.includes('signup.offConfirm')
  const absenceRows = absences.map(a => ({
    memberId: a.memberId,
    name: nameOf(a.memberId),
    status: a.status,
    label: ABSENCE_LABELS[a.status as AbsenceStatus],
    kind: a.kind,
    info: a.kind === 'slot' ? `Geslottet als ${a.roleLabel || '—'}` : 'Manöver-Pflicht',
    reason: seeReasons || a.memberId === v.id ? a.reason : '',
    by: nameOf(a.byId, ''),
    at: a.at,
  })).sort((x, y) => x.name.localeCompare(y.name, 'de'))
  let openRequests: number[] = []
  if (op.missionId && absences.some(a => a.status === 'open')) {
    openRequests = (await db.select({ memberId: s.drillAbsenceRequest.memberId }).from(s.drillAbsenceRequest)
      .where(and(eq(s.drillAbsenceRequest.missionId, op.missionId), eq(s.drillAbsenceRequest.status, 'pending')))).map(r => r.memberId)
  }

  /* Feedback (FB-01 bis FB-08) */
  const zeusIds = zeusRows.map(z => z.memberId).filter((x): x is number => !!x)
  const participants = [...new Set([...parts.map(p => p.memberId).filter((x): x is number => !!x), ...zeusIds])]
  const mine = participants.includes(v.id)
  const myPart = parts.find(p => p.memberId === v.id)
  const myFb = fbBy.get(v.id)
  const editUntil = feedbackEditUntil(op.date)
  const withNames = v.permissions.includes('feedback.view')
  const seeWorst = v.permissions.includes('feedback.worst')
  const myRow = myPart ?? null
  const zeusList = zeusRows.filter(z => z.memberId).map(z => ({ id: z.memberId!, name: nameOf(z.memberId, z.name) }))
  const present = new Set(parts.map(p => p.memberId).filter((x): x is number => !!x))
  const lead = mine && aar ? await leadOf(db, aar.id, v.id, zeusList, present) : undefined
  const form = mine
    ? aarForm(questions, {
        respondentId: v.id,
        eventType: op.type as EventType,
        isZeus: zeusIds.includes(v.id),
        isParticipant: !!myPart,
        roleId: myRow?.roleId ?? null,
        areaId: myRow?.areaId ?? null,
        zeus: zeusList,
        extraBlock: !!aar?.extraFeedback,
        lead,
      })
    : []
  const sum = summarizeAnswers(questions, answers)
  /* Schritt 6: Vergleich mit dem vorausgegangenen Event derselben Art */
  const prev: Awaited<ReturnType<typeof previousEventValues>> = aar?.status === 'final' ? await previousEventValues(db, aar.id, op.type as EventType, op.date, questions) : new Map()
  /* WUN-74: Kommentare ohne „Feedback einsehen“ erst ab der eingestellten Zahl an Abgaben */
  const anonymity = await loadAarAnonymity(db)
  const commentsVisible = aarCommentsVisible(anonymity, feedback.length, withNames)
  const visibleTexts = (restricted: boolean, type: string) => type === 'person' ? (restricted ? seeWorst : withNames) : commentsVisible
  const myCredit = creditOf(v.id)
  const fbView = aar
    ? {
        required,
        /** „Feedback skippen“ bzw. Pflicht wieder einschalten: „Alle Missionen verwalten“; bei Eventarten ohne feste
            Pflicht auch Zeus und Missionsbauer */
        canToggle: v.permissions.includes('mission.manage') || (rights.lead && !FEEDBACK_ALWAYS_REQUIRED.includes(op.type as EventType)),
        alwaysRequired: FEEDBACK_ALWAYS_REQUIRED.includes(op.type as EventType),
        /** Zeitstaffel gilt für diesen AAR; `tier` = laufende Stufe für mich (nur solange offen) */
        staffel,
        tier: myCredit.held ? { percent: myCredit.percent, until: myCredit.until, next: myCredit.next } : null,
        /** Bei der Abgabe festgeschriebener Anteil (nur mit Staffel) */
        myPercent: staffel && myFb ? myCredit.percent : null,
        mine,
        asZeus: zeusIds.includes(v.id),
        form: form.map(formItemView),
        submitted: myFb
          ? {
              at: myFb.submittedAt,
              editedAt: myFb.editedAt,
              held: myFb.held,
              answers: answers.filter(x => x.feedbackId === myFb.id).map(({ questionId, targetId, value, text, memberId }) => ({ questionId, targetId, value, text, memberId })),
            }
          : null,
        editable: feedbackEditable(op.date, now),
        editUntil,
        heldHours: myPart && !myFb && myCredit.held ? calc.hours.scaledCredit(fullCredit(myPart), myCredit.percent) : 0,
        myCredit: myPart ? fullCredit(myPart) : 0,
        offDutyOff: op.type === 'off_duty' && !op.offDutyCounted,
        others: participants.filter(id => id !== v.id).map(id => ({ id, callsign: nameOf(id) })).sort((a, b) => a.callsign.localeCompare(b.callsign, 'de')),
        results: {
          count: feedback.length,
          missionAvg: sum.find(r => r.key === 'mission')?.avg ?? null,
          questions: sum.filter(r => !r.restricted || seeWorst).map(r => ({
            id: r.questionId,
            key: r.key,
            section: r.section,
            label: r.label,
            type: r.type,
            target: r.target,
            count: r.count,
            avg: r.avg,
            /** Ja/Nein: Ja-Anteil in %, für den Vergleich */
            share: r.type === 'yesno' && r.count ? Math.round((r.counts[0]?.n ?? 0) / r.count * 1000) / 10 : null,
            prev: prev.has(r.questionId) ? { value: prev.get(r.questionId)!.value, title: prev.get(r.questionId)!.event.title, operationId: prev.get(r.questionId)!.event.operationId } : null,
            byTarget: r.byTarget.map(x => ({ name: x.targetId ? nameOf(x.targetId) : 'Alle Zeus (alte Bewertung)', avg: x.avg, count: x.count })),
            counts: r.counts,
            countsByTarget: r.countsByTarget.map(x => ({ name: x.targetId ? nameOf(x.targetId) : 'Alle', counts: x.counts })),
            votes: r.votes.map(x => ({ name: nameOf(x.memberId), n: x.n })),
            texts: visibleTexts(r.restricted, r.type)
              ? r.texts.map(x => ({ who: withNames ? nameOf(x.authorId) : 'Anonym', about: x.memberId ? nameOf(x.memberId) : x.targetId ? nameOf(x.targetId) : '', text: x.text }))
              : [],
          })),
          withNames,
          seeWorst,
          /** Kommentare noch verborgen, bis `minCount` Bögen abgegeben sind (null = sichtbar) */
          commentsHidden: commentsVisible ? null : { minCount: anonymity.minCount, missing: anonymity.minCount - feedback.length },
          outstanding: withNames ? participants.filter(id => !fbBy.has(id)).map(id => nameOf(id)).sort((a, b) => a.localeCompare(b, 'de')) : [],
          outstandingCount: participants.filter(id => !fbBy.has(id)).length,
          /** Einzelne Abgaben zum Löschen (nur Superuser) */
          entries: v.isSuperuser ? feedback.map(f => ({ id: f.id, name: nameOf(f.memberId), at: f.submittedAt })).sort((a, b) => a.name.localeCompare(b.name, 'de')) : [],
        },
      }
    : { required: false, mine, results: null }

  /* Nachbearbeitung: Teilnehmer mit Stunden, Bereichen, Zeiten */
  const start = hm(op.startsAt ?? aar?.creditStart ?? null) || '19:00'
  const end = hm(op.endsAt ?? aar?.creditEnd ?? null) || '23:00'
  const factor = aar ? Number(aar.creditFactor) : (op.durationHours ? round2(op.creditHours / op.durationHours) || 1 : 1)
  const editData = rights.edit
    ? {
        start,
        end,
        factor: String(factor).replace('.', ','),
        offDutyCounted: op.offDutyCounted,
        canOffDuty: v.permissions.includes('event.offduty'),
        extraTraining: (aar?.extraTraining ?? []).map(q => ({ areaId: q.areaId, hours: q.hours })),
        notes: (aar?.notes ?? []).join('\n'),
        rows: parts.filter(p => p.memberId).map(p => ({
          memberId: p.memberId!,
          name: nameOf(p.memberId),
          roleId: p.roleId,
          role: p.roleName,
          areaId: p.areaId,
          from: hm(p.arrivedAt),
          to: hm(p.leftAt),
          credit: credit(p),
        })).sort((a, b) => a.name.localeCompare(b.name, 'de')),
        members: (await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn))).orderBy(asc(s.member.callsign))),
        roles: master.roleList.filter(r => !r.disabled).map(r => ({ id: r.id, name: r.name, areaId: r.areaId })),
        areas: master.areas.map(a => ({ id: a.id, code: a.code, name: a.name })),
        /** Archivierte Besetzung zum Nachslotten: `memberId` = wer den Slot gerade spielt, `noShowName` = nicht erschienen */
        slots: slots.map(x => ({
          id: x.id,
          group: x.groupSort,
          groupName: x.groupName,
          roleId: x.roleId,
          role: x.roleName,
          areaId: x.areaId,
          memberId: x.noShow ? null : x.memberId,
          noShowName: x.noShow && x.memberId ? nameOf(x.memberId) : '',
          /** Ohne Mitglied belegt („>21 Spieler“, ehemaliges Mitglied) */
          other: !x.memberId ? x.displayName : '',
        })),
      }
    : null
  const trainingHours = trainings.filter(t => t.kind !== 'trainer').reduce((a, t) => Math.max(a, t.hours), 0)
  /* Beförderungsvorschläge dieses Events (ZR-13): sichtbar für Freigebende, Rangverwaltung, Leitung und die Person selbst */
  const canApprove = v.permissions.includes('promo.approve')
  const promoRequests = (await promotionRequests(db, { operationId }))
    .filter(q => canApprove || v.permissions.includes('promo.direct') || rights.lead || q.memberId === v.id)
    .map(q => ({ ...q, canDecide: canApprove && q.status === 'pending' }))
  return {
    id: op.id,
    viewerId: v.id,
    missionId: op.missionId,
    /** Einsatz-Galerie: die drei meistgewählten Bilder (nur Missionen aus dem Portal) */
    gallery: op.missionId ? await topImages(db, op.missionId) : null,
    eventNo: op.eventNo,
    type: op.type as EventType,
    typeLabel: eventTypeLabel(op.type),
    title: op.title,
    date: op.date,
    startsAt: op.startsAt,
    endsAt: op.endsAt,
    time: op.startsAt && op.endsAt ? `${hm(op.startsAt)}–${hm(op.endsAt)} Uhr` : '',
    map: op.mapName,
    zeus: zeusRows.map(z => ({ id: z.memberId, callsign: z.memberId ? nameOf(z.memberId, z.name) : z.name })),
    builder: op.builderId ? nameOf(op.builderId) : op.builderName,
    credit: op.creditHours,
    trainingHours,
    offDutyCounted: op.offDutyCounted,
    hasAar: !!aar,
    result: aarResultLabel(aar?.result),
    /** Abgebrochen: Stundenregel und Grund (leer = nicht abgebrochen) */
    abort: aar?.abortHours ? { hours: aar.abortHours, hoursLabel: abortHoursLabel(aar.abortHours), reason: aar.abortReason } : null,
    /** WUN-47: beantragter Faktor (wartet auf Genehmigung, genehmigt oder abgelehnt); null = keine Genehmigung nötig */
    factorRequest: aar ? await factorRequestView(db, aar, v) : null,
    summary: aar?.summary ?? '',
    notes: aar?.notes ?? [],
    timeline: timeline.map(t => ({ time: t.time, text: t.text })),
    participantCount: parts.length,
    groups,
    absences: absenceRows,
    openRequests,
    feedback: fbView,
    /** Anwärter-Bewertung (AAR Schritt 7): Bögen für die ansehende Person bzw. eigener Stand als Anwärter */
    candidates: aar ? await candidateEventView(db, aar.id, v) : null,
    edits: edits.map(e => ({ id: e.id, at: e.at, by: e.by ?? '', text: e.text })),
    perms: { lead: rights.lead, edit: rights.edit, absences: canAbs, personFeedback: true, decideOff: v.permissions.includes('signup.offConfirm') || rights.lead, delete: !!v.isSuperuser },
    editData,
    promotions: { list: promoRequests, notApprover: !canApprove, propose: promotionEventType(op.type) },
    memberOptions: canAbs ? (await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn))).orderBy(asc(s.member.callsign))) : [],
  }
}

export type EventView = NonNullable<Awaited<ReturnType<typeof eventView>>>

/* ------------------------------------------------------------------ Pflicht-Feedback (FB-02 bis FB-05) */

export interface FeedbackInput {
  answers: AarAnswer[]
}

/**
 * „Feedback skippen“ bzw. wieder zur Pflicht machen (AAR Schritt 2). Ohne Pflicht bleibt der Bogen ausfüllbar (mit
 * seinen Pflichtfeldern), die Zeit hängt aber nicht mehr daran. „Alle Missionen verwalten“ darf das bei jedem Event,
 * Zeus und Missionsbauer nur bei Eventarten ohne feste Pflicht (alles außer Hauptevent und Manöver).
 */
export async function setFeedbackRequired(db: Db, v: Viewer, operationId: number, required: boolean, now = new Date()) {
  const [op] = await db.select({ id: s.operation.id, type: s.operation.type }).from(s.operation).where(eq(s.operation.id, operationId))
  if (!op) throw new ServiceError('Event nicht gefunden.', 404)
  const [aar] = await db.select({ id: s.aar.id, required: s.aar.feedbackRequired }).from(s.aar).where(eq(s.aar.operationId, operationId))
  if (!aar) throw new ServiceError('Für dieses Event gibt es keinen AAR.', 409)
  const always = FEEDBACK_ALWAYS_REQUIRED.includes(op.type as EventType)
  const rights = await eventRights(db, operationId, v)
  if (!v.permissions.includes('mission.manage') && !(rights.lead && !always)) {
    throw new ServiceError(always ? 'Bei Hauptevent und Manöver darf nur „Alle Missionen verwalten“ das Feedback skippen.' : 'Das dürfen Zeus, Missionsbauer und „Alle Missionen verwalten“.', 403)
  }
  if (aar.required === required) return { changed: false }
  await db.update(s.aar).set({ feedbackRequired: required }).where(eq(s.aar.id, aar.id))
  await db.insert(s.eventEdit).values({ operationId, byId: v.id, text: required ? 'Feedback wieder Pflicht' : 'Feedback übersprungen (optional, Zeit hängt nicht mehr daran)', at: now })
  return { changed: true }
}

export async function submitFeedback(db: Database, v: Viewer, operationId: number, input: FeedbackInput, now = new Date()) {
  const [op] = await db.select({ id: s.operation.id, date: s.operation.date, type: s.operation.type }).from(s.operation).where(eq(s.operation.id, operationId))
  if (!op) throw new ServiceError('Event nicht gefunden.', 404)
  const [aar] = await db.select({ id: s.aar.id, required: s.aar.feedbackRequired, publishedAt: s.aar.finalizedAt, extraFeedback: s.aar.extraFeedback }).from(s.aar).where(eq(s.aar.operationId, operationId))
  if (!aar) throw new ServiceError('Für dieses Event gibt es kein Feedback.', 409)
  const zeusRows = await db.select({ memberId: s.operationZeus.memberId, name: s.operationZeus.displayName, callsign: s.member.callsign })
    .from(s.operationZeus).leftJoin(s.member, eq(s.member.id, s.operationZeus.memberId))
    .where(eq(s.operationZeus.operationId, operationId)).orderBy(asc(s.operationZeus.position))
  const zeus = zeusRows.map(z => z.memberId)
  const parts = (await db.select({ memberId: s.participation.memberId, roleId: s.participation.roleId, areaId: s.participation.areaId, credit: sql<number>`COALESCE(${s.participation.creditHours}, ${s.operation.creditHours})`.mapWith(Number) })
    .from(s.participation).innerJoin(s.operation, eq(s.operation.id, s.participation.operationId)).where(eq(s.participation.operationId, operationId)))
  const asZeus = zeus.includes(v.id)
  const mine = parts.find(p => p.memberId === v.id)
  if (!mine && !asZeus) throw new ServiceError('Feedback geben nur Teilnehmer dieses Events.', 403)
  const questions = await loadQuestions(db)
  const zeusList = zeusRows.filter(z => z.memberId).map(z => ({ id: z.memberId!, name: z.callsign ?? z.name }))
  const present = new Set(parts.map(p => p.memberId).filter((x): x is number => !!x))
  const form = aarForm(questions, {
    respondentId: v.id,
    eventType: op.type as EventType,
    isZeus: asZeus,
    isParticipant: !!mine,
    roleId: mine?.roleId ?? null,
    areaId: mine?.areaId ?? null,
    zeus: zeusList,
    extraBlock: aar.extraFeedback,
    lead: await leadOf(db, aar.id, v.id, zeusList, present),
  })
  const others = new Set([...parts.map(p => p.memberId), ...zeus].filter((x): x is number => !!x && x !== v.id))
  const check = checkAnswers(form, input.answers, others)
  if (check.invalid.length) throw new ServiceError(`Ungültige Angabe bei: ${check.invalid.join(', ')}.`, 400)
  if (check.missing.length) throw new ServiceError(`Bitte noch ausfüllen: ${check.missing.join(', ')}.`, 400)
  const [old] = await db.select({ id: s.missionFeedback.id }).from(s.missionFeedback).where(and(eq(s.missionFeedback.aarId, aar.id), eq(s.missionFeedback.memberId, v.id)))
  if (old && !feedbackEditable(op.date, now)) throw new ServiceError('Die Frist zum Bearbeiten ist abgelaufen.', 409)
  const labelOf = new Map(questions.map(q => [q.id, q.label]))
  return db.transaction(async (tx) => {
    let feedbackId: number
    if (old) {
      await tx.update(s.missionFeedback).set({ editedAt: now }).where(eq(s.missionFeedback.id, old.id))
      await tx.delete(s.aarAnswer).where(eq(s.aarAnswer.feedbackId, old.id))
      feedbackId = old.id
    }
    else {
      /* Zeitstaffel: Anteil zum Zeitpunkt der Abgabe festschreiben (nach der letzten Stufe gilt der Endwert) */
      const rule = await loadAarCredit(tx)
      const staffel = staffelApplies(rule, { required: aar.required, publishedAt: aar.publishedAt })
      const creditPercent = staffel ? tierAt(rule, aar.publishedAt!, now).percent : null
      const [res] = await tx.insert(s.missionFeedback).values({ aarId: aar.id, memberId: v.id, asZeus, held: staffel && !!mine && mine.credit > 0, creditPercent, submittedAt: now })
      feedbackId = res.insertId
    }
    if (check.answers.length) {
      await tx.insert(s.aarAnswer).values(check.answers.map(a => ({
        feedbackId,
        questionId: a.questionId,
        targetMemberId: a.targetId,
        pickMemberId: a.memberId,
        value: a.value,
        text: a.text || null,
        label: (labelOf.get(a.questionId) ?? '').slice(0, 255),
      })))
    }
    return { edited: !!old }
  })
}

/* ------------------------------------------------------------------ Feedback an Personen (FB-09, FB-10) */

export async function givePersonFeedback(db: Db, v: Viewer, toMemberId: number, input: { kind: 'praise' | 'criticism', text: string, operationId: number | null, anonymous?: boolean }) {
  if (toMemberId === v.id) throw new ServiceError('Feedback an dich selbst geht nicht.', 400)
  const text = input.text.trim()
  if (!text) throw new ServiceError('Bitte kurz schreiben, worum es geht.', 400)
  const [to] = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.id, toMemberId))
  if (!to) throw new ServiceError('Mitglied nicht gefunden.', 404)
  let aarId: number | null = null
  let title = ''
  if (input.operationId) {
    const [x] = await db.select({ aarId: s.aar.id, title: s.operation.title }).from(s.operation).leftJoin(s.aar, eq(s.aar.operationId, s.operation.id)).where(eq(s.operation.id, input.operationId))
    if (!x) throw new ServiceError('Event nicht gefunden.', 404)
    aarId = x.aarId
    title = x.title
  }
  /* Anonym: der Absender bleibt gespeichert (Missbrauch, Löschen, DSGVO-Auskunft des Absenders), nur die Person sieht ihn nicht */
  await db.insert(s.personFeedback).values({ toMemberId, fromMemberId: v.id, kind: input.kind, text: text.slice(0, 2000), aarId, missionTitle: title, anonymous: !!input.anonymous })
}

/**
 * Feedback an eine Person: nur die Person selbst und „Feedback mit Namen einsehen“ (FB-10). Bei anonymem Feedback sieht
 * die Person selbst den Absender nie, auch wenn sie das Recht hat; andere mit dem Recht sehen ihn mit dem Vermerk „anonym“.
 */
export async function personFeedbackOf(db: Db, v: Viewer, memberId: number) {
  if (memberId !== v.id && !v.permissions.includes('feedback.view')) return null
  const rows = await db.select({
    id: s.personFeedback.id,
    at: s.personFeedback.at,
    kind: s.personFeedback.kind,
    text: s.personFeedback.text,
    fromId: s.personFeedback.fromMemberId,
    from: s.member.callsign,
    title: s.personFeedback.missionTitle,
    operationId: s.aar.operationId,
    anonymous: s.personFeedback.anonymous,
  }).from(s.personFeedback)
    .leftJoin(s.member, eq(s.member.id, s.personFeedback.fromMemberId))
    .leftJoin(s.aar, eq(s.aar.id, s.personFeedback.aarId))
    .where(eq(s.personFeedback.toMemberId, memberId)).orderBy(desc(s.personFeedback.at), desc(s.personFeedback.id))
  return memberId === v.id ? rows.map(hideAnonymousSender) : rows
}

/** Absender anonymen Feedbacks für die Person selbst entfernen */
export function hideAnonymousSender<T extends { anonymous: boolean, fromId: number | null, from: string | null }>(r: T): T {
  return r.anonymous ? { ...r, fromId: null, from: null } : r
}

/* ------------------------------------------------------------------ Fehlen bearbeiten (AA-19, AA-28) */

async function requireAbsenceRights(db: Db, operationId: number, v: Viewer) {
  const r = await eventRights(db, operationId, v)
  if (!r.lead && !r.edit) throw new ServiceError('Fehlen ändern dürfen Zeus, Missionsbauer und „Events nachbearbeiten“.', 403)
  const [aar] = await db.select({ id: s.aar.id }).from(s.aar).where(eq(s.aar.operationId, operationId))
  if (!aar) throw new ServiceError('Für dieses Event gibt es keinen AAR.', 409)
  return aar.id
}

async function editLog(db: Db | Tx, operationId: number, v: Viewer, text: string) {
  await db.insert(s.eventEdit).values({ operationId, byId: v.id, text })
}

const nameOfId = async (db: Db, id: number) => (await db.select({ c: s.member.callsign }).from(s.member).where(eq(s.member.id, id)))[0]?.c ?? 'Mitglied'

export async function setAbsence(db: Database, v: Viewer, operationId: number, input: { memberId: number, status: 'unexcused' | 'excused', reason: string }) {
  const aarId = await requireAbsenceRights(db, operationId, v)
  const [cur] = await db.select().from(s.absence).where(and(eq(s.absence.aarId, aarId), eq(s.absence.memberId, input.memberId)))
  const name = await nameOfId(db, input.memberId)
  const reason = input.reason.trim().slice(0, 512)
  if (cur) {
    await db.update(s.absence).set({ status: input.status, reason, byId: v.id }).where(and(eq(s.absence.aarId, aarId), eq(s.absence.memberId, input.memberId)))
    await editLog(db, operationId, v, `Fehlen von ${name}: ${ABSENCE_LABELS[cur.status as AbsenceStatus]} → ${ABSENCE_LABELS[input.status]}${reason ? ` („${reason}“)` : ''}`)
    await syncAutoOffense(db, operationId, input.memberId)
    return
  }
  await db.transaction(async (tx: Tx) => {
    const [op] = await tx.select().from(s.operation).where(eq(s.operation.id, operationId)).for('update')
    if (!op) throw new ServiceError('Event nicht gefunden.', 404)
    const [part] = await tx.select().from(s.participation).where(and(eq(s.participation.operationId, operationId), eq(s.participation.memberId, input.memberId)))
    /* Geslottet, aber doch nicht erschienen: Teilnahme samt Stunden und Ausbildungszeit dieses Events austragen */
    let roleLabel = ''
    if (part) {
      roleLabel = part.roleName
      await tx.delete(s.participation).where(eq(s.participation.id, part.id))
      const bookings = await tx.select({ id: s.trainingBooking.id }).from(s.trainingBooking).where(eq(s.trainingBooking.operationId, operationId))
      if (bookings.length) await tx.delete(s.trainingCredit).where(and(eq(s.trainingCredit.memberId, input.memberId), inArray(s.trainingCredit.bookingId, bookings.map(b => b.id))))
      const credit = part.creditHours ?? (op.type === 'training' ? 0 : op.creditHours)
      await tx.insert(s.recordEntry).values({ memberId: input.memberId, date: op.date, kind: 'SONSTIGES', text: `Teilnahme an „${op.title}“ ausgetragen: nicht erschienen (${ABSENCE_LABELS[input.status]}, −${fmtHours(credit)})`, byId: v.id, byName: v.callsign, operationId })
    }
    await tx.update(s.aarSlot).set({ noShow: true }).where(and(eq(s.aarSlot.aarId, aarId), eq(s.aarSlot.memberId, input.memberId)))
    await tx.insert(s.absence).values({ aarId, memberId: input.memberId, status: input.status, reason, kind: 'slot', roleId: part?.roleId ?? null, roleLabel: roleLabel.slice(0, 128), byId: v.id })
    await editLog(tx, operationId, v, `Fehlen nachgetragen: ${name}${part ? ' (war als Teilnehmer gebucht, ausgetragen)' : ''} (${ABSENCE_LABELS[input.status]}${reason ? `, „${reason}“` : ''})`)
    await syncAutoOffense(tx, operationId, input.memberId)
  })
}

export async function deleteAbsence(db: Db, v: Viewer, operationId: number, memberId: number) {
  const aarId = await requireAbsenceRights(db, operationId, v)
  const res = await db.delete(s.absence).where(and(eq(s.absence.aarId, aarId), eq(s.absence.memberId, memberId)))
  if (!(res as unknown as [{ affectedRows: number }])[0]?.affectedRows) throw new ServiceError('Kein Fehlen-Eintrag.', 404)
  await editLog(db, operationId, v, `Fehlen von ${await nameOfId(db, memberId)} gelöscht (Fehleintrag)`)
  await syncAutoOffense(db, operationId, memberId)
}

/** „Doch teilgenommen“ (AA-28): Fehlen löschen, Teilnahme mit voller Zeit buchen, Ausbildungszeit mitbuchen */
export async function attendAbsence(db: Database, v: Viewer, operationId: number, memberId: number) {
  const aarId = await requireAbsenceRights(db, operationId, v)
  return db.transaction(async (tx: Tx) => {
    const [op] = await tx.select().from(s.operation).where(eq(s.operation.id, operationId)).for('update')
    const [cur] = await tx.select().from(s.absence).where(and(eq(s.absence.aarId, aarId), eq(s.absence.memberId, memberId)))
    if (!op || !cur) throw new ServiceError('Kein Fehlen-Eintrag.', 404)
    const [part] = await tx.select({ id: s.participation.id }).from(s.participation).where(and(eq(s.participation.operationId, operationId), eq(s.participation.memberId, memberId)))
    if (part) throw new ServiceError('Die Person ist schon als Teilnehmer gebucht.', 409)
    const master = await loadMaster(tx)
    const role = cur.roleId ? master.roles.get(cur.roleId) : undefined
    const roleName = role?.name ?? (cur.roleLabel.split(' – ').at(-1) || 'Schütze')
    const areaId = role?.areaId ?? master.areas[0]!.id
    await tx.insert(s.participation).values({ operationId, memberId, roleId: role ? cur.roleId : null, roleName: roleName.slice(0, 64), areaId, creditHours: null, partial: false })
    await tx.delete(s.absence).where(and(eq(s.absence.aarId, aarId), eq(s.absence.memberId, memberId)))
    await tx.update(s.aarSlot).set({ noShow: false }).where(and(eq(s.aarSlot.aarId, aarId), eq(s.aarSlot.memberId, memberId)))
    /* Ausbildungszeit wie die anderen Teilnehmer (volle Zeit), nicht die Ausbilder-Buchung */
    const bookings = await tx.select({ id: s.trainingBooking.id, kind: s.trainingBooking.kind, hours: s.trainingBooking.hours }).from(s.trainingBooking).where(eq(s.trainingBooking.operationId, operationId))
    const full = bookings.filter(b => b.kind === 'training').sort((a, b) => b.hours - a.hours)[0]
    for (const b of [...(full ? [full] : []), ...bookings.filter(x => x.kind === 'extra')]) await tx.insert(s.trainingCredit).values({ bookingId: b.id, memberId })
    const credit = op.type === 'training' ? 0 : op.creditHours
    const name = await nameOfId(tx, memberId)
    await tx.insert(s.recordEntry).values({ memberId, date: op.date, kind: 'SONSTIGES', text: `Teilnahme an „${op.title}“ nachgetragen als ${roleName} (+${fmtHours(credit)})`, byId: v.id, byName: v.callsign, operationId })
    await editLog(tx, operationId, v, `Fehlen von ${name}: ${ABSENCE_LABELS[cur.status as AbsenceStatus]} → doch teilgenommen (${roleName}, +${fmtHours(credit)})`)
    await syncAutoOffense(tx, operationId, memberId)
  })
}

/** Offene Manöver-Abmeldung bestätigen (→ entschuldigt) oder ablehnen (→ unentschuldigt) */
export async function decideOpenAbsence(db: Db, v: Viewer, operationId: number, input: { memberId: number, approve: boolean, reason: string }, now = new Date()) {
  const r = await eventRights(db, operationId, v)
  if (!r.lead && !v.permissions.includes('signup.offConfirm')) throw new ServiceError('Nur mit „Manöver-Abmeldungen einsehen & bestätigen“.', 403)
  if (!input.approve && !input.reason.trim()) throw new ServiceError('Bitte eine Begründung angeben.', 400)
  const [op] = await db.select({ missionId: s.operation.missionId }).from(s.operation).where(eq(s.operation.id, operationId))
  const [aar] = await db.select({ id: s.aar.id }).from(s.aar).where(eq(s.aar.operationId, operationId))
  if (!aar) throw new ServiceError('Kein AAR.', 409)
  const [cur] = await db.select().from(s.absence).where(and(eq(s.absence.aarId, aar.id), eq(s.absence.memberId, input.memberId)))
  if (!cur || cur.status !== 'open') throw new ServiceError('Keine offene Abmeldung.', 409)
  if (op?.missionId) {
    await db.update(s.drillAbsenceRequest).set({ status: input.approve ? 'approved' : 'rejected', decidedById: v.id, decidedAt: now, decisionReason: input.reason.trim().slice(0, 512) })
      .where(and(eq(s.drillAbsenceRequest.missionId, op.missionId), eq(s.drillAbsenceRequest.memberId, input.memberId)))
  }
  await db.update(s.absence).set({
    status: input.approve ? 'excused' : 'unexcused',
    reason: input.approve ? cur.reason : `Abmeldung abgelehnt: ${input.reason.trim()}`.slice(0, 512),
    byId: v.id,
  }).where(and(eq(s.absence.aarId, aar.id), eq(s.absence.memberId, input.memberId)))
  await editLog(db, operationId, v, `Abmeldung von ${await nameOfId(db, input.memberId)} ${input.approve ? 'bestätigt (entschuldigt)' : `abgelehnt (unentschuldigt): ${input.reason.trim()}`}`)
  await syncAutoOffense(db, operationId, input.memberId, now)
}

/* ------------------------------------------------------------------ Event nachbearbeiten (AA-24, AA-25, AA-15) */

export interface EventEditInput {
  start: string
  end: string
  factor: string
  offDutyCounted: boolean
  extraTraining: { areaId: number, hours: number }[]
  notes: string
  /**
   * `slot`: Slot in der archivierten Besetzung – `{ id }` ein Slot des AAR, `{ group }` neuer Slot in dieser Gruppe
   * (Reihenfolge der Gruppe) mit `roleId`, `null` ohne Slot; fehlt = Slot bleibt, wie er ist
   */
  rows: { memberId: number, roleId: number | null, role: string, areaId: number, from: string, to: string, slot?: { id: number } | { group: number } | null }[]
  /** Ausgetragene Teilnehmer, die gefehlt haben (statt nur auszutragen): Fehlen wird im selben Schritt erfasst */
  absences?: { memberId: number, status: 'unexcused' | 'excused', reason: string }[]
}

export async function editEvent(db: Database, v: Viewer, operationId: number, input: EventEditInput, now = new Date()) {
  if (!v.permissions.includes('event.edit')) throw new ServiceError('Nachbearbeiten nur mit „Events nachbearbeiten“.', 403)
  return db.transaction(async (tx: Tx) => {
    const [op] = await tx.select().from(s.operation).where(eq(s.operation.id, operationId)).for('update')
    if (!op) throw new ServiceError('Event nicht gefunden.', 404)
    const [aar] = await tx.select().from(s.aar).where(eq(s.aar.operationId, operationId))
    const master = await loadMaster(tx)
    const type = op.type as EventType
    const isOd = type === 'off_duty'
    const counted = isOd ? (v.permissions.includes('event.offduty') ? input.offDutyCounted : op.offDutyCounted) : false
    /* Abgebrochen mit „Keine Zeit“ bleibt auch beim Nachbearbeiten ohne Gutschrift */
    const c = aarCredit(type, input.start, input.end, input.factor, counted, aar?.abortHours ?? null)
    if (!c.duration) throw new ServiceError('Bitte Beginn und Ende als Uhrzeit eintragen.', 400)
    const ids = input.rows.map(r => r.memberId)
    if (new Set(ids).size !== ids.length) throw new ServiceError('Eine Person steht doppelt in der Teilnehmerliste.', 400)
    for (const r of input.rows) if (!master.areas.some(a => a.id === r.areaId)) throw new ServiceError('Unbekannter Bereich.', 400)
    for (const q of input.extraTraining) if (!master.areas.some(a => a.id === q.areaId) || !(q.hours > 0)) throw new ServiceError('Zusätzliche Ausbildungszeit: Bereich und Stunden angeben.', 400)
    const old = await tx.select().from(s.participation).where(eq(s.participation.operationId, operationId))
    const names = new Map((ids.length || old.length
      ? await tx.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, [...new Set([...ids, ...old.map(o => o.memberId).filter((x): x is number => !!x)])]))
      : []).map(r => [r.id, r.callsign]))
    for (const id of ids) if (!names.has(id)) throw new ServiceError('Unbekanntes Mitglied.', 400)
    const nameOf = (id: number) => names.get(id) ?? 'Ehemaliges Mitglied'
    const oldCredit = (p: typeof old[number]) => p.creditHours ?? op.creditHours
    const oldTime = op.startsAt && op.endsAt ? `${hm(op.startsAt)}–${hm(op.endsAt)}` : ''
    const log: string[] = []
    const day = op.date
    const win = (() => {
      try {
        return aarWindow(day, input.start, input.end)
      }
      catch {
        throw new ServiceError('Bitte Beginn und Ende als Uhrzeit eintragen.', 400)
      }
    })()
    if (`${input.start}–${input.end}` !== oldTime) log.push(`Missionszeit ${oldTime || '—'} → ${input.start}–${input.end}`)
    if (isOd && counted !== op.offDutyCounted) log.push(counted ? 'Offduty-Zeiten gewertet' : 'Offduty-Zeiten nicht mehr gewertet')
    if (c.operationCredit !== op.creditHours && type !== 'training') log.push(`Gutschrift ${fmtHours(op.creditHours)} → ${fmtHours(c.operationCredit)} pro Teilnehmer`)

    await tx.update(s.operation).set({ startsAt: win.startsAt, endsAt: win.endsAt, creditHours: c.operationCredit, durationHours: c.duration, offDutyCounted: counted }).where(eq(s.operation.id, operationId))

    /* Slot in der archivierten Besetzung (Nachslotten in der Nachbearbeitung): Rolle kommt dann aus dem Slot */
    const aarSlots = aar ? await tx.select().from(s.aarSlot).where(eq(s.aarSlot.aarId, aar.id)).orderBy(asc(s.aarSlot.groupSort), asc(s.aarSlot.sort), asc(s.aarSlot.id)) : []
    const slotLabel = (x: { groupName: string, roleName: string }) => `${x.groupName} – ${x.roleName}`
    const slotHolders = [...new Set(aarSlots.map(x => x.memberId).filter((x): x is number => !!x && !names.has(x)))]
    if (slotHolders.length) for (const m of await tx.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, slotHolders))) names.set(m.id, m.callsign)
    const wanted = new Set<number>()
    for (const r of input.rows) {
      if (r.slot === undefined || r.slot === null) continue
      if (!aar) throw new ServiceError('Für dieses Event gibt es keinen AAR, Slots lassen sich nicht wählen.', 400)
      if ('id' in r.slot) {
        const id = r.slot.id
        const x = aarSlots.find(y => y.id === id)
        if (!x) throw new ServiceError('Unbekannter Slot.', 400)
        if (wanted.has(x.id)) throw new ServiceError(`Der Slot ${slotLabel(x)} ist doppelt vergeben.`, 400)
        wanted.add(x.id)
        /* Besetzt bleibt ein Slot nur, wenn sein Inhaber weiter teilnimmt und nicht woanders hin wechselt */
        const holder = x.memberId && !x.noShow ? x.memberId : null
        if (holder && holder !== r.memberId) {
          const hr = input.rows.find(y => y.memberId === holder)
          if (hr && (hr.slot === undefined || (hr.slot && 'id' in hr.slot && hr.slot.id === x.id))) throw new ServiceError(`Der Slot ${slotLabel(x)} ist schon besetzt (${nameOf(holder)}).`, 400)
        }
        if (x.roleId && master.roles.has(x.roleId)) {
          r.roleId = x.roleId
          r.role = master.roles.get(x.roleId)!.name
        }
        else {
          r.roleId = null
          r.role = x.roleName
        }
      }
      else {
        const group = r.slot.group
        if (!aarSlots.some(y => y.groupSort === group)) throw new ServiceError('Unbekannte Gruppe für den neuen Slot.', 400)
        if (!r.roleId || !master.roles.has(r.roleId)) throw new ServiceError('Für einen neuen Slot bitte eine Rolle wählen.', 400)
      }
    }

    const byId = new Map(old.filter(o => o.memberId).map(o => [o.memberId!, o]))
    const credits = new Map<number, number>()
    for (const r of input.rows) {
      const timed = !!(r.from || r.to)
      const cr = timed ? partCredit(input.start, input.end, r.from, r.to, c.factor) : c.credit
      credits.set(r.memberId, cr)
      const o = byId.get(r.memberId)
      const roleName = (r.roleId ? master.roles.get(r.roleId)?.name : null) ?? (r.role.trim() || 'Schütze')
      const values = {
        roleId: r.roleId && master.roles.has(r.roleId) ? r.roleId : null,
        roleName: roleName.slice(0, 64),
        areaId: r.areaId,
        creditHours: type === 'training' ? null : (timed && cr !== c.credit ? cr : null),
        arrivedAt: attendanceInstant(day, input.start, r.from),
        leftAt: attendanceInstant(day, input.start, r.to),
        partial: timed && cr !== c.credit,
      }
      if (!o) {
        await tx.insert(s.participation).values({ operationId, memberId: r.memberId, ...values })
        if (aar) await tx.delete(s.absence).where(and(eq(s.absence.aarId, aar.id), eq(s.absence.memberId, r.memberId)))
        await tx.insert(s.recordEntry).values({ memberId: r.memberId, date: day, kind: 'SONSTIGES', text: `Teilnahme an „${op.title}“ nachgetragen als ${roleName} (+${fmtHours(cr)})`, byId: v.id, byName: v.callsign, operationId })
        log.push(`+ ${nameOf(r.memberId)} (${roleName})`)
        continue
      }
      await tx.update(s.participation).set(values).where(eq(s.participation.id, o.id))
      const ch: string[] = []
      if (o.roleName !== values.roleName) ch.push(`${o.roleName} → ${values.roleName}`)
      if (o.areaId !== r.areaId) ch.push(`Bereich ${master.areaName(o.areaId)} → ${master.areaName(r.areaId)}`)
      if (hm(o.arrivedAt) !== r.from || hm(o.leftAt) !== r.to) ch.push(timed ? `anwesend ${r.from || input.start}–${r.to || input.end}` : 'volle Zeit')
      if (ch.length) log.push(`${nameOf(r.memberId)}: ${ch.join(', ')}`)
      const before = type === 'training' ? 0 : oldCredit(o)
      const after = type === 'training' ? 0 : (values.creditHours ?? c.operationCredit)
      if (before !== after) await tx.insert(s.recordEntry).values({ memberId: r.memberId, date: day, kind: 'SONSTIGES', text: `Einsatzzeit „${op.title}“ korrigiert: ${fmtHours(before)} → ${fmtHours(after)}`, byId: v.id, byName: v.callsign, operationId })
    }
    const absences = input.absences ?? []
    for (const a of absences) {
      if (ids.includes(a.memberId) || !old.some(o => o.memberId === a.memberId)) throw new ServiceError('Als fehlend markieren geht nur bei ausgetragenen Teilnehmern.', 400)
    }
    if (absences.length && !aar) throw new ServiceError('Für dieses Event gibt es keinen AAR, Fehlen kann nicht erfasst werden.', 400)
    for (const o of old) {
      if (!o.memberId || ids.includes(o.memberId)) continue
      await tx.delete(s.participation).where(eq(s.participation.id, o.id))
      const minus = `−${fmtHours(type === 'training' ? 0 : oldCredit(o))}`
      const a = absences.find(x => x.memberId === o.memberId)
      if (a && aar) {
        /* Geslottet, aber nicht erschienen: Fehlen erfassen (wie im AAR) und den Slot als nicht erschienen führen */
        const reason = a.reason.trim().slice(0, 512)
        const values = { status: a.status, reason, roleId: o.roleId, roleLabel: o.roleName.slice(0, 128), kind: 'slot' as const, byId: v.id }
        const [cur] = await tx.select({ id: s.absence.id }).from(s.absence).where(and(eq(s.absence.aarId, aar.id), eq(s.absence.memberId, o.memberId)))
        if (cur) await tx.update(s.absence).set(values).where(eq(s.absence.id, cur.id))
        else await tx.insert(s.absence).values({ aarId: aar.id, memberId: o.memberId, ...values })
        await tx.update(s.aarSlot).set({ noShow: true }).where(and(eq(s.aarSlot.aarId, aar.id), eq(s.aarSlot.memberId, o.memberId)))
        await tx.insert(s.recordEntry).values({ memberId: o.memberId, date: day, kind: 'SONSTIGES', text: `Teilnahme an „${op.title}“ ausgetragen, nicht erschienen (${ABSENCE_LABELS[a.status]}, ${minus})`, byId: v.id, byName: v.callsign, operationId })
        log.push(`− ${nameOf(o.memberId)} (fehlte: ${ABSENCE_LABELS[a.status]}${reason ? `, „${reason}“` : ''})`)
        continue
      }
      await tx.insert(s.recordEntry).values({ memberId: o.memberId, date: day, kind: 'SONSTIGES', text: `Teilnahme an „${op.title}“ ausgetragen (${minus})`, byId: v.id, byName: v.callsign, operationId })
      log.push(`− ${nameOf(o.memberId)}`)
    }

    /* Besetzung abgleichen: ausgetragene (ohne Fehlen) und umgesetzte Personen machen ihren Slot frei, dann werden
       die gewählten Slots besetzt (ein nicht Erschienener im Slot steht dann als ursprünglicher Inhaber) */
    if (aar) {
      for (const x of aarSlots) {
        if (!x.memberId || x.noShow) continue
        const r = input.rows.find(y => y.memberId === x.memberId)
        /* Bleibt: weiter dabei ohne Slotwahl oder im selben Slot; Ausgetragene mit Fehlen führt der Slot als nicht erschienen */
        const leaves = r ? r.slot !== undefined && !(r.slot && 'id' in r.slot && r.slot.id === x.id) : !absences.some(a => a.memberId === x.memberId)
        if (!leaves) continue
        if (x.change === 'new') await tx.delete(s.aarSlot).where(eq(s.aarSlot.id, x.id))
        else await tx.update(s.aarSlot).set({ memberId: null, change: null, fromDisplayName: '', unlockLevel: null }).where(eq(s.aarSlot.id, x.id))
        x.memberId = null
        x.change = null
      }
      for (const r of input.rows) {
        if (!r.slot) continue
        if ('id' in r.slot) {
          const id = r.slot.id
          const x = aarSlots.find(y => y.id === id)!
          if (x.memberId === r.memberId && !x.noShow) continue
          const from = x.memberId && x.noShow ? nameOf(x.memberId) : ''
          await tx.update(s.aarSlot).set({ memberId: r.memberId, noShow: false, absence: null, change: 'after', fromDisplayName: from, unlockLevel: null, areaId: r.areaId }).where(eq(s.aarSlot.id, x.id))
          log.push(`${nameOf(r.memberId)} → ${slotLabel(x)}${from ? ` (statt ${from})` : ''}`)
          Object.assign(x, { memberId: r.memberId, noShow: false })
        }
        else {
          const group = r.slot.group
          const g = aarSlots.filter(y => y.groupSort === group)
          const roleName = master.roles.get(r.roleId!)!.name
          await tx.insert(s.aarSlot).values({ aarId: aar.id, groupName: g[0]!.groupName, groupSide: g[0]!.groupSide, groupSort: group, squadKey: '', roleId: r.roleId, roleName, areaId: r.areaId, memberId: r.memberId, change: 'new', sort: Math.max(0, ...g.map(y => y.sort)) + 1 })
          log.push(`${nameOf(r.memberId)} → ${g[0]!.groupName} – ${roleName} (neuer Slot)`)
        }
      }
    }

    /* Zeus nachgeslottet oder ausgetragen: Zeus-Liste des Events abgleichen (Zeus = Rolle mit „Zeus“ im Namen, wie beim Erstellen) */
    const zeusRole = (roleId: number | null, roleName: string) => {
      const r = roleId ? master.roles.get(roleId) : undefined
      return /zeus/i.test(r?.name ?? roleName) || /zeus/i.test(r?.slug ?? '')
    }
    const zeusNow = await tx.select({ memberId: s.operationZeus.memberId, position: s.operationZeus.position }).from(s.operationZeus).where(eq(s.operationZeus.operationId, operationId))
    const zeusSet = new Set(zeusNow.map(z => z.memberId))
    let zeusPos = Math.max(0, ...zeusNow.map(z => z.position))
    for (const r of input.rows) {
      if (zeusSet.has(r.memberId) || !zeusRole(r.roleId && master.roles.has(r.roleId) ? r.roleId : null, r.role)) continue
      await tx.insert(s.operationZeus).values({ operationId, position: ++zeusPos, memberId: r.memberId, displayName: nameOf(r.memberId) })
      zeusSet.add(r.memberId)
      log.push(`${nameOf(r.memberId)} als Zeus eingetragen`)
    }
    for (const o of old) {
      if (!o.memberId || !zeusSet.has(o.memberId) || !zeusRole(o.roleId, o.roleName)) continue
      const row = input.rows.find(r => r.memberId === o.memberId)
      if (row && zeusRole(row.roleId && master.roles.has(row.roleId) ? row.roleId : null, row.role)) continue
      await tx.delete(s.operationZeus).where(and(eq(s.operationZeus.operationId, operationId), eq(s.operationZeus.memberId, o.memberId)))
      log.push(`${nameOf(o.memberId)} nicht mehr Zeus`)
    }

    /* Ausbildungszeit neu buchen (Ausbildung, Ausbilder, zusätzliche Zeit); Ausbilder-Faktor gilt ab jetzt (AD-26) */
    const hasExtra = type === 'drill' || type === 'training'
    const oldExtra = JSON.stringify(aar?.extraTraining ?? [])
    const newExtra = hasExtra ? input.extraTraining.map(q => ({ areaId: q.areaId, hours: round2(q.hours) })) : []
    if (hasExtra && oldExtra !== JSON.stringify(newExtra)) log.push(`Zusätzliche Ausbildungszeit: ${(aar?.extraTraining ?? []).map(q => `${fmtHours(q.hours)} ${master.areaName(q.areaId)}`).join(', ') || 'keine'} → ${newExtra.map(q => `${fmtHours(q.hours)} ${master.areaName(q.areaId)}`).join(', ') || 'keine'}`)
    if (hasExtra) {
      const bookings = await tx.select().from(s.trainingBooking).where(eq(s.trainingBooking.operationId, operationId))
      const trainer = bookings.find(b => b.kind === 'trainer')
      const any = bookings[0]
      const trainerId = type === 'training'
        ? (op.missionId ? (await tx.select({ id: s.missionTraining.trainerId }).from(s.missionTraining).where(eq(s.missionTraining.missionId, op.missionId)))[0]?.id ?? trainer?.trainerId ?? any?.trainerId ?? null : trainer?.trainerId ?? any?.trainerId ?? null)
        : any?.trainerId ?? null
      const trArea = type === 'training'
        ? (op.missionId ? (await tx.select({ a: s.missionTraining.areaId }).from(s.missionTraining).where(eq(s.missionTraining.missionId, op.missionId)))[0]?.a : undefined) ?? bookings.find(b => b.kind === 'training')?.areaId ?? master.areas[0]!.id
        : master.areas[0]!.id
      if (bookings.length) await tx.delete(s.trainingBooking).where(eq(s.trainingBooking.operationId, operationId))
      const trName = trainerId ? (names.get(trainerId) ?? await nameOfId(tx, trainerId)) : ''
      const book = async (title: string, kind: 'training' | 'trainer' | 'extra', areaId: number, hours: number, members: number[]) => {
        if (!(hours > 0) || !members.length) return
        const [b] = await tx.insert(s.trainingBooking).values({ title, kind, areaId, trainerId, trainerName: trName, hours, date: day, operationId })
        await tx.insert(s.trainingCredit).values(members.map(m => ({ bookingId: (b as { insertId: number }).insertId, memberId: m })))
      }
      if (type === 'training') {
        const byHours = new Map<number, number[]>()
        for (const r of input.rows) if (r.memberId !== trainerId) byHours.set(credits.get(r.memberId)!, [...(byHours.get(credits.get(r.memberId)!) ?? []), r.memberId])
        for (const [h, ms] of byHours) await book(op.title, 'training', trArea, h, ms)
        if (trainerId) await book(`${op.title} (Ausbilder)`, 'trainer', trArea, round2(c.credit * trainerFactorOf(await trainerFactor(tx))), [trainerId])
      }
      for (const q of newExtra) await book(op.title + (type === 'training' ? ' (zusätzlich)' : ' (Manöver)'), 'extra', q.areaId, q.hours, ids)
    }

    const notes = input.notes.split('\n').map(x => x.trim()).filter(Boolean)
    if (aar) {
      if (notes.join('|') !== (aar.notes ?? []).join('|')) log.push('Vermerke geändert')
      await tx.update(s.aar).set({ notes, creditStart: win.startsAt, creditEnd: win.endsAt, creditFactor: (isOd && !counted) || c.factor === 0 ? 1 : c.factor, extraTraining: hasExtra && newExtra.length ? newExtra : null }).where(eq(s.aar.id, aar.id))
    }
    /* Fehlen geändert (nachgetragen, aufgehoben): automatische Matrix-Einträge abgleichen */
    const touched = [...absences.map(a => a.memberId), ...input.rows.filter(r => !byId.has(r.memberId)).map(r => r.memberId)]
    for (const id of touched) await syncAutoOffense(tx, operationId, id, now)
    if (log.length) await tx.insert(s.eventEdit).values({ operationId, byId: v.id, text: log.join(' · '), at: now })
    return { changes: log.length }
  })
}

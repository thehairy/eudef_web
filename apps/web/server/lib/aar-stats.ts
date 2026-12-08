/**
 * AAR Schritt 6: Statistik und Tracking. Lädt veröffentlichte AARs mit Antworten und rechnet über @eudef/domain
 * (aar-stats.ts): Verlauf je Frage, Verteilung der Auswahlfragen, Vergleich mit dem vorausgegangenen Event derselben
 * Art, Tracking einer Person als Zeus, Führung und Spieler.
 */
import { and, asc, count, desc, eq, gt, gte, inArray, lt, or, schema as s } from '@eudef/db'
import {
  type AarQuestion, choiceSpreads, durationStats, type EventType, personTracking, previousValues, questionTrends, type StatAnswer, type StatEvent,
} from '@eudef/domain'
import { loadQuestions } from './aar-questions.ts'
import type { Db } from './people.ts'

/** Veröffentlichte AARs als Statistik-Events, optional nach Art und Zeitraum */
export async function statEvents(db: Db, opts: { types?: EventType[], from?: string, aarIds?: number[] } = {}): Promise<StatEvent[]> {
  const where = [eq(s.aar.status, 'final')]
  if (opts.types?.length) where.push(inArray(s.operation.type, opts.types))
  if (opts.from) where.push(gte(s.operation.date, opts.from))
  if (opts.aarIds) {
    if (!opts.aarIds.length) return []
    where.push(inArray(s.aar.id, opts.aarIds))
  }
  return db.select({ aarId: s.aar.id, operationId: s.operation.id, title: s.operation.title, date: s.operation.date, type: s.operation.type })
    .from(s.aar).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
    .where(and(...where)).orderBy(asc(s.operation.date), asc(s.aar.id))
}

const answerCols = {
  aarId: s.missionFeedback.aarId,
  questionId: s.aarAnswer.questionId,
  authorId: s.missionFeedback.memberId,
  targetId: s.aarAnswer.targetMemberId,
  value: s.aarAnswer.value,
  text: s.aarAnswer.text,
  memberId: s.aarAnswer.pickMemberId,
}

/** Antworten mehrerer AARs, optional nur zu bestimmten Fragen */
export async function statAnswers(db: Db, aarIds: number[], questionIds?: number[]): Promise<StatAnswer[]> {
  if (!aarIds.length || (questionIds && !questionIds.length)) return []
  const where = [inArray(s.missionFeedback.aarId, aarIds)]
  if (questionIds) where.push(inArray(s.aarAnswer.questionId, questionIds))
  const rows = await db.select(answerCols).from(s.aarAnswer)
    .innerJoin(s.missionFeedback, eq(s.missionFeedback.id, s.aarAnswer.feedbackId)).where(and(...where))
  return rows.map(r => ({ ...r, text: r.text ?? '' }))
}

const statQuestionIds = (qs: readonly AarQuestion[]) => qs.filter(q => q.inStats && ['scale', 'percent', 'yesno', 'choice'].includes(q.type)).map(q => q.id)

/** Zeiträume der Statistik-Seite */
export const STAT_RANGES = { '3m': 3, '6m': 6, '12m': 12, 'all': 0 } as const
export type StatRange = keyof typeof STAT_RANGES

function rangeStart(range: StatRange, now: Date): string | undefined {
  const months = STAT_RANGES[range]
  if (!months) return undefined
  const d = new Date(now)
  d.setUTCMonth(d.getUTCMonth() - months)
  return d.toISOString().slice(0, 10)
}

/** Missionsdauer aller Einsätze einer Art im Zeitraum (operation.duration_hours, unabhängig vom Feedback) */
export async function operationDurations(db: Db, type: EventType, from?: string) {
  const where = [eq(s.operation.type, type), gt(s.operation.durationHours, 0)]
  if (from) where.push(gte(s.operation.date, from))
  const rows = await db.select({ operationId: s.operation.id, title: s.operation.title, date: s.operation.date, hours: s.operation.durationHours })
    .from(s.operation).where(and(...where))
  return durationStats(rows.map(r => ({ ...r, hours: r.hours ?? 0 })))
}

/**
 * Missionsübergreifende Statistik (02.2 Statistik, für alle Mitglieder): Events im Zeitraum mit Kennzahlen,
 * Missionsdauer, Verlauf je Frage, Verteilung der Auswahlfragen. Vertrauliche Fragen (Führung, Personen) nur mit
 * `seeRestricted` („Feedback mit Namen einsehen“).
 */
export async function aarStatistics(db: Db, opts: { type: EventType, range: StatRange, seeRestricted?: boolean }, now = new Date()) {
  const all = await loadQuestions(db)
  const questions = opts.seeRestricted === false ? all.filter(q => !q.restricted) : all
  const from = rangeStart(opts.range, now)
  const events = await statEvents(db, { types: [opts.type], from })
  const aarIds = events.map(e => e.aarId)
  const opIds = events.map(e => e.operationId)
  const [answers, parts, fbs, ops, durations] = await Promise.all([
    statAnswers(db, aarIds, statQuestionIds(questions)),
    opIds.length ? db.select({ id: s.participation.operationId, n: count() }).from(s.participation).where(inArray(s.participation.operationId, opIds)).groupBy(s.participation.operationId) : [],
    aarIds.length ? db.select({ id: s.missionFeedback.aarId, n: count() }).from(s.missionFeedback).where(inArray(s.missionFeedback.aarId, aarIds)).groupBy(s.missionFeedback.aarId) : [],
    opIds.length ? db.select({ id: s.operation.id, hours: s.operation.durationHours, eventNo: s.operation.eventNo }).from(s.operation).where(inArray(s.operation.id, opIds)) : [],
    operationDurations(db, opts.type, from),
  ])
  const partsBy = new Map(parts.map(p => [p.id, p.n]))
  const fbBy = new Map(fbs.map(f => [f.id, f.n]))
  const opBy = new Map(ops.map(o => [o.id, o]))
  const trends = questionTrends(questions, events, answers)
  const main = trends.find(t => t.key === (opts.type === 'training' ? 'training' : 'mission'))
  return {
    type: opts.type,
    range: opts.range,
    events: [...events].reverse().map(e => ({
      operationId: e.operationId,
      eventNo: opBy.get(e.operationId)?.eventNo ?? null,
      title: e.title,
      date: e.date,
      participants: partsBy.get(e.operationId) ?? 0,
      hours: opBy.get(e.operationId)?.hours ?? null,
      feedback: fbBy.get(e.aarId) ?? 0,
      rating: main?.points.find(p => p.aarId === e.aarId)?.value ?? null,
    })),
    trends,
    choices: choiceSpreads(questions, events, answers),
    durations,
    seeRestricted: opts.seeRestricted !== false,
  }
}

/** Werte des vorausgegangenen Events derselben Art je Frage (für die Auswertung eines Events) */
export async function previousEventValues(db: Db, aarId: number, type: EventType, date: string, questions: readonly AarQuestion[]) {
  /* Die letzten 10 früheren Events derselben Art reichen: Fragen ohne Antwort dort gelten als „kein Vergleich“ */
  const before = await db.select({ aarId: s.aar.id, operationId: s.operation.id, title: s.operation.title, date: s.operation.date, type: s.operation.type })
    .from(s.aar).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
    .where(and(eq(s.aar.status, 'final'), eq(s.operation.type, type), lt(s.operation.date, date)))
    .orderBy(desc(s.operation.date), desc(s.aar.id)).limit(10)
  if (!before.length) return new Map<number, { value: number, n: number, event: StatEvent }>()
  const answers = await statAnswers(db, before.map(e => e.aarId), statQuestionIds(questions))
  return previousValues(questions, { aarId, type, date }, before, answers)
}

/**
 * Tracking einer Person (Profil › Feedback): Bewertungen als Zeus, Führung und Spieler. `anonymous` = Ansicht ohne
 * „Feedback mit Namen einsehen“ (die Person selbst), dann gilt die Mindestanzahl.
 */
export async function trackingOf(db: Db, memberId: number, opts: { anonymous: boolean, seeRestricted: boolean }) {
  const questions = await loadQuestions(db)
  const rows = await db.select(answerCols).from(s.aarAnswer)
    .innerJoin(s.missionFeedback, eq(s.missionFeedback.id, s.aarAnswer.feedbackId))
    .where(or(eq(s.aarAnswer.targetMemberId, memberId), eq(s.aarAnswer.pickMemberId, memberId)))
  /* Für die Mindestanzahl bei Freitexten zählen alle Bewertungen dieser Person im selben Event (auch ohne Text) */
  const answers: StatAnswer[] = rows.map(r => ({ ...r, text: r.text ?? '' }))
  const events = await statEvents(db, { aarIds: [...new Set(answers.map(a => a.aarId))] })
  return personTracking(memberId, questions, events, answers, opts)
}

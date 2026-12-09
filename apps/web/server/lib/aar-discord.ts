/**
 * Discord rund um AAR und Feedback (Adminpanel → Discord → Nachrichten):
 * - „Feedback offen“ (person.feedbackOpen): mit der Veröffentlichung des AARs an Teilnehmer und Zeus, mit Frist und Staffel
 * - „Feedback-Ergebnis“ (mission.feedbackResult): nach der ersten Feedback-Frist ins Archiv, mit Vergleich zur letzten
 *   Mission derselben Art (Job discord:missions, discord-sync.ts)
 */
import { and, desc, eq, inArray, isNotNull, lt, schema as s } from '@eudef/db'
import {
  type AarQuestion, countsInStats, discordTimestamp, type EventType, STATS_MIN_RATINGS, staffelApplies, statUnit, statValue, tierEnd, TREND_TYPES,
} from '@eudef/domain'
import { loadAarCredit } from './aar-credit.ts'
import { loadQuestions } from './aar-questions.ts'
import { statAnswers } from './aar-stats.ts'
import { discordIdOfMember, messageConfig, missionVarsOf, sendPersonal, siteUrlFromEnv } from './discord-messages.ts'
import { loadStoredSettings } from './discord-settings.ts'
import type { Db } from './people.ts'

const DAY = 86_400_000
/** Ohne Staffel: Feedback-Ergebnis so lange nach dem AAR */
export const FEEDBACK_RESULT_FALLBACK_MS = 7 * DAY

/* ------------------------------------------------------------------ Feedback offen */

/** Frist und Staffel eines AARs als Platzhalter */
export async function feedbackRuleVars(db: Db, a: { feedbackRequired: boolean, finalizedAt: Date | null }) {
  const rule = await loadAarCredit(db)
  const applies = staffelApplies(rule, { required: a.feedbackRequired, publishedAt: a.finalizedAt })
  const pflicht = a.feedbackRequired ? 'Pflicht' : 'freiwillig'
  if (!applies || !rule.tiers.length) {
    return { frist: a.feedbackRequired ? 'Das Feedback ist Pflicht.' : 'Das Feedback ist freiwillig.', frist_datum: '', staffel: '', pflicht }
  }
  const ends = rule.tiers.map(t => ({ at: tierEnd(a.finalizedAt!, t.days), percent: t.percent }))
  const first = ends[0]!
  return {
    frist: `Bitte bis ${discordTimestamp(first.at, 'f')} ausfüllen, dann bekommst du ${first.percent} % deiner Zeit.`,
    frist_datum: discordTimestamp(first.at, 'f'),
    staffel: [...ends.map(e => `bis ${discordTimestamp(e.at, 'f')}: ${e.percent} %`), `danach ${rule.final} %`].join(' · '),
    pflicht,
  }
}

/** Mit der Veröffentlichung des AARs: jede Person (Teilnehmer und Zeus) bekommt „Feedback offen“; Rückgabe: Anzahl */
export async function notifyFeedbackOpen(db: Db, operationId: number, now = new Date()): Promise<number> {
  const c = await messageConfig(db, 'person.feedbackOpen')
  if (!c || !(await loadStoredSettings(db)).enabled) return 0
  const [a] = await db.select({ id: s.aar.id, feedbackRequired: s.aar.feedbackRequired, finalizedAt: s.aar.finalizedAt, missionId: s.operation.missionId, title: s.operation.title })
    .from(s.aar).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId)).where(eq(s.aar.operationId, operationId))
  if (!a) return 0
  const [parts, zeus, done] = await Promise.all([
    db.select({ id: s.participation.memberId }).from(s.participation).where(eq(s.participation.operationId, operationId)),
    db.select({ id: s.operationZeus.memberId }).from(s.operationZeus).where(eq(s.operationZeus.operationId, operationId)),
    db.select({ id: s.missionFeedback.memberId }).from(s.missionFeedback).where(eq(s.missionFeedback.aarId, a.id)),
  ])
  const doneSet = new Set(done.map(d => d.id))
  const people = [...new Set([...parts, ...zeus].map(x => x.id).filter((x): x is number => x != null && !doneSet.has(x)))]
  if (!people.length) return 0
  const site = siteUrlFromEnv().replace(/\/+$/, '')
  const vars = {
    titel: a.title,
    ...(a.missionId ? await missionVarsOf(db, a.missionId) : {}),
    ...(await feedbackRuleVars(db, a)),
    feedback_link: site ? `${site}/portal/einsaetze/${operationId}?feedback=1` : '',
  }
  const names = new Map((await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, people))).map(m => [m.id, m.callsign]))
  let n = 0
  for (const id of people) {
    const ok = await sendPersonal(db, 'person.feedbackOpen', { discordId: await discordIdOfMember(db, id), missionId: a.missionId ?? undefined }, { ...vars, name: names.get(id) ?? '' }, now, c)
    if (ok) n++
  }
  return n
}

/* ------------------------------------------------------------------ Feedback-Ergebnis */

/** Wann das Feedback-Ergebnis fällig ist: Ende der ersten Stufe der Staffel, sonst 7 Tage nach dem AAR */
export async function feedbackResultDue(db: Db, a: { feedbackRequired: boolean, finalizedAt: Date }): Promise<Date> {
  const rule = await loadAarCredit(db)
  if (staffelApplies(rule, { required: a.feedbackRequired, publishedAt: a.finalizedAt }) && rule.tiers.length) return tierEnd(a.finalizedAt, rule.tiers[0]!.days)
  return new Date(a.finalizedAt.getTime() + FEEDBACK_RESULT_FALLBACK_MS)
}

const de1 = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
function fmtValue(q: AarQuestion, v: number): string {
  return statUnit(q.type) === '%' ? `${Math.round(v)} %` : `${de1(v)} /5`
}

/** Öffentlich zeigbare Fragen mit Verlauf: in der Statistik, nicht vertraulich */
function publicQuestions(questions: readonly AarQuestion[], type: EventType) {
  return questions.filter(q => q.active && q.inStats && !q.restricted && TREND_TYPES.includes(q.type) && countsInStats(q, type))
}

/** Wert je Frage eines AARs (nur Fragen mit mindestens STATS_MIN_RATINGS verschiedenen Bewertern) */
function valuesOf(questions: readonly AarQuestion[], answers: { questionId: number, authorId: number | null, value: number | null }[]) {
  const out = new Map<number, number>()
  for (const q of questions) {
    const mine = answers.filter(x => x.questionId === q.id && x.value != null)
    if (new Set(mine.map(x => x.authorId)).size < STATS_MIN_RATINGS) continue
    const v = statValue(q.type, mine.map(x => x.value))
    if (v != null) out.set(q.id, v)
  }
  return out
}

/** Mittel der Sterne-Fragen = Gesamtbewertung */
function overall(questions: readonly AarQuestion[], values: Map<number, number>): number | null {
  const stars = questions.filter(q => statUnit(q.type) === '/5' && values.has(q.id)).map(q => values.get(q.id)!)
  return stars.length ? stars.reduce((x, y) => x + y, 0) / stars.length : null
}

/**
 * Platzhalter des Feedback-Ergebnisses: Werte dieses Einsatzes, Vergleich mit dem letzten früheren Einsatz derselben Art,
 * der Bewertungen hat. `null` = zu wenig Bewertungen für eine Aussage.
 */
export async function feedbackResultVars(db: Db, operationId: number): Promise<Record<string, string> | null> {
  const [cur] = await db.select({ aarId: s.aar.id, type: s.operation.type, date: s.operation.date, title: s.operation.title })
    .from(s.aar).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId)).where(and(eq(s.aar.operationId, operationId), eq(s.aar.status, 'final')))
  if (!cur) return null
  const questions = publicQuestions(await loadQuestions(db), cur.type as EventType)
  if (!questions.length) return null
  const ids = questions.map(q => q.id)
  const values = valuesOf(questions, await statAnswers(db, [cur.aarId], ids))
  if (!values.size) return null

  // Vergleich: letzter früherer Einsatz derselben Art mit Werten
  const before = await db.select({ aarId: s.aar.id, title: s.operation.title }).from(s.aar).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
    .where(and(eq(s.aar.status, 'final'), eq(s.operation.type, cur.type), lt(s.operation.date, cur.date))).orderBy(desc(s.operation.date), desc(s.aar.id)).limit(5)
  let prev: { title: string, values: Map<number, number> } | null = null
  for (const b of before) {
    const v = valuesOf(questions, await statAnswers(db, [b.aarId], ids))
    if (v.size) {
      prev = { title: b.title, values: v }
      break
    }
  }
  const cmp = (txt: string, p: string | null) => (p != null && prev ? `${txt} (${prev.title}: ${p})` : txt)
  const lines = questions.filter(q => values.has(q.id)).map((q) => {
    const p = prev?.values.get(q.id)
    return `• ${q.label}: ${cmp(fmtValue(q, values.get(q.id)!), p != null ? fmtValue(q, p) : null)}`
  })
  const g = overall(questions, values)
  const gp = prev ? overall(questions, prev.values) : null
  const submitted = (await db.select({ id: s.missionFeedback.id }).from(s.missionFeedback).where(and(eq(s.missionFeedback.aarId, cur.aarId), isNotNull(s.missionFeedback.submittedAt)))).length
  const [parts, zeus] = await Promise.all([
    db.select({ id: s.participation.memberId }).from(s.participation).where(eq(s.participation.operationId, operationId)),
    db.select({ id: s.operationZeus.memberId }).from(s.operationZeus).where(eq(s.operationZeus.operationId, operationId)),
  ])
  const total = new Set([...parts, ...zeus].map(x => x.id).filter(x => x != null)).size
  const site = siteUrlFromEnv().replace(/\/+$/, '')
  const bewertungen = lines.join('\n')
  return {
    gesamt: g != null ? cmp(de1(g), gp != null ? de1(gp) : null) : '',
    bewertungen: bewertungen.length > 3800 ? `${bewertungen.slice(0, 3790)}\n…` : bewertungen,
    abgaben: total ? `${submitted} von ${total}` : String(submitted),
    vorher: prev?.title ?? '',
    einsatz_link: site ? `${site}/portal/einsaetze/${operationId}` : '',
  }
}

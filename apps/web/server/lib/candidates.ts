/**
 * AAR Schritt 7: Anwärter-Bewertung. Nach dem AAR fragt das Portal je Anwärter (Rang mit Bogen, Pflicht) die Bewerter
 * aus der Regel des Rangs an; der Anwärter kann weitere erlaubte Bewerter selbst anfragen (bei „freiwillig“ nur so).
 * Bewerter füllen den Bogen aus (Fragen aus dem Katalog, Abschnitt „Anwärter-Bewertung“), wer „Anwärter-Bewertungen
 * prüfen“ hat, entscheidet je Event „zählt / zählt nicht“ (Akteneintrag BEWERTUNG, Beförderungsvoraussetzung).
 * Mentoren weist zu, wer „Mentoren zuweisen“ hat; den Bogen je Rang stellt ein, wer Ränge bearbeiten darf.
 */
import { and, asc, desc, eq, inArray, isNull, schema as s } from '@eudef/db'
import {
  type AarAnswer, answerText, autoReviewers, allowedReviewers, CANDIDATE_REVIEWER_LABELS, type CandidateEventCtx, type CandidateReviewerKind, type CandidateRule,
  candidateForm, candidateRuleError, candidateRuleOf, checkAnswers, countedEvents, type EventType, groupSizeOf, playedMatches,
} from '@eudef/domain'
import { leadSlotsFor } from './aar-lead.ts'
import { loadQuestions } from './aar-questions.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers } from './notifications.ts'
import type { Db } from './people.ts'
import { logRecord } from './records.ts'

export interface CandidateViewer extends Actor { permissions: readonly string[] }

/** Nach dem AAR automatisch angefragt wird nur bei Hauptevent und Manöver */
export const CANDIDATE_AUTO_TYPES: readonly EventType[] = ['main_event', 'drill']
/** Bewertungen gibt es nicht bei Ausbildungen */
const reviewable = (t: EventType) => t !== 'training'

const kindLabel = (k: string) => (k === 'request' ? 'Vom Anwärter angefragt' : CANDIDATE_REVIEWER_LABELS[k as CandidateReviewerKind] ?? k)

async function namesOf(db: Db, ids: Iterable<number>) {
  const list = [...new Set(ids)]
  const rows = list.length ? await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, list)) : []
  const m = new Map(rows.map(r => [r.id, r.callsign]))
  return (id: number | null | undefined) => (id != null ? m.get(id) ?? 'Ehemaliges Mitglied' : '—')
}

/** Regel, Rang, Mentor und Stichtag für mehrere Personen */
export async function candidateRules(db: Db, memberIds: number[]) {
  if (!memberIds.length) return new Map<number, { rule: CandidateRule, rank: string, mentorId: number | null, lastPromotionOn: string | null }>()
  const rows = await db.select({
    id: s.member.id,
    mentorId: s.member.mentorId,
    lastPromotionOn: s.member.lastPromotionOn,
    rank: s.rank.name,
    candidateForm: s.rank.candidateForm,
    candidateOptional: s.rank.candidateOptional,
    candidateReviewers: s.rank.candidateReviewers,
    candidateRequired: s.rank.candidateRequired,
    candidateEvents: s.rank.candidateEvents,
    candidateRoles: s.rank.candidateRoles,
    candidateAreas: s.rank.candidateAreas,
  }).from(s.member).leftJoin(s.rank, eq(s.rank.id, s.member.rankId)).where(inArray(s.member.id, memberIds))
  return new Map(rows.map(r => [r.id, {
    rule: candidateRuleOf(r.candidateForm == null ? null : { candidateForm: r.candidateForm, candidateOptional: !!r.candidateOptional, candidateReviewers: r.candidateReviewers, candidateRequired: r.candidateRequired, candidateEvents: r.candidateEvents, candidateRoles: r.candidateRoles, candidateAreas: r.candidateAreas }),
    rank: r.rank ?? '',
    mentorId: r.mentorId,
    lastPromotionOn: r.lastPromotionOn,
  }]))
}

/** Lage eines veröffentlichten AAR: Event, Zeus (erster = Hauptzeus), Anwesende, Besetzung mit Führungsebene */
async function eventOf(db: Db, aarId: number) {
  const [a] = await db.select({ aarId: s.aar.id, status: s.aar.status, operationId: s.operation.id, title: s.operation.title, date: s.operation.date, type: s.operation.type })
    .from(s.aar).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId)).where(eq(s.aar.id, aarId))
  if (!a || a.status !== 'final') return null
  const [zeusRows, parts] = await Promise.all([
    db.select({ memberId: s.operationZeus.memberId }).from(s.operationZeus).where(eq(s.operationZeus.operationId, a.operationId)).orderBy(asc(s.operationZeus.position)),
    db.select({ memberId: s.participation.memberId }).from(s.participation).where(eq(s.participation.operationId, a.operationId)),
  ])
  const zeus = zeusRows.map(z => z.memberId).filter((x): x is number => x != null)
  const present = new Set(parts.map(p => p.memberId).filter((x): x is number => x != null))
  const slots = await leadSlotsFor(db, aarId, zeus, present)
  const ctx: CandidateEventCtx = { zeus, slots, present }
  return { ...a, type: a.type as EventType, ctx }
}

async function insertRequests(db: Db, aarId: number, candidateId: number, form: 'full' | 'simple', groupSize: number | null, list: { reviewerId: number, kind: string }[]) {
  if (!list.length) return []
  const existing = await db.select({ reviewerId: s.candidateReview.reviewerId }).from(s.candidateReview)
    .where(and(eq(s.candidateReview.aarId, aarId), eq(s.candidateReview.candidateId, candidateId)))
  const fresh = list.filter(x => !existing.some(e => e.reviewerId === x.reviewerId))
  if (fresh.length) await db.insert(s.candidateReview).values(fresh.map(x => ({ aarId, candidateId, reviewerId: x.reviewerId, kind: x.kind, form, groupSize })))
  return fresh
}

async function notifyReviewers(db: Db, ev: { operationId: number, title: string }, candidate: string, reviewerIds: number[], now: Date) {
  if (!reviewerIds.length) return
  await notifyMembers(db, reviewerIds, {
    title: `Anwärter bewerten: ${candidate}`,
    body: `Bitte bewerte ${candidate} für „${ev.title}“. Der Bogen steht im AAR des Events.`,
    link: `/portal/einsaetze/${ev.operationId}?anwaerter=1`,
  }, now)
}

/**
 * Nach dem Veröffentlichen eines AAR: je anwesendem Anwärter mit Pflicht-Bewertung die Bewerter aus der Regel des
 * Rangs anfragen und benachrichtigen. Läuft nach der Transaktion; ein Fehler hier stoppt das AAR nicht.
 */
export async function requestCandidateReviews(db: Db, aarId: number, now = new Date()) {
  const ev = await eventOf(db, aarId)
  if (!ev || !CANDIDATE_AUTO_TYPES.includes(ev.type)) return 0
  const rules = await candidateRules(db, [...ev.ctx.present])
  const names = await namesOf(db, ev.ctx.present)
  let n = 0
  for (const [memberId, r] of rules) {
    if (r.rule.form === 'none' || r.rule.optional || !playedMatches(r.rule, memberId, ev.ctx)) continue
    const list = autoReviewers(r.rule, memberId, r.mentorId, ev.ctx)
    const fresh = await insertRequests(db, aarId, memberId, r.rule.form, groupSizeOf(memberId, ev.ctx), list)
    n += fresh.length
    await notifyReviewers(db, ev, names(memberId), fresh.map(x => x.reviewerId), now)
  }
  return n
}

/** Der Anwärter fragt selbst einen erlaubten Bewerter an (bei „freiwillig“ der einzige Weg) */
export async function requestReview(db: Db, v: CandidateViewer, aarId: number, reviewerId: number, now = new Date()) {
  const ev = await eventOf(db, aarId)
  if (!ev || !reviewable(ev.type)) throw new ServiceError('Zu diesem Event gibt es keine Anwärter-Bewertung.', 404)
  if (!ev.ctx.present.has(v.id)) throw new ServiceError('Nur wer am Event teilgenommen hat, kann eine Bewertung anfordern.', 403)
  const r = (await candidateRules(db, [v.id])).get(v.id)
  if (!r || r.rule.form === 'none') throw new ServiceError('Dein Rang sieht keine Anwärter-Bewertung vor.', 403)
  if (!playedMatches(r.rule, v.id, ev.ctx)) throw new ServiceError('In diesem Event hast du keine Rolle gespielt, für die dein Rang bewertet wird.', 403)
  const allowed = allowedReviewers(r.rule, v.id, r.mentorId, ev.ctx)
  if (!allowed.has(reviewerId)) throw new ServiceError('Diese Person darf dich bei diesem Event nicht bewerten.')
  const fresh = await insertRequests(db, aarId, v.id, r.rule.form, groupSizeOf(v.id, ev.ctx), [{ reviewerId, kind: 'request' }])
  if (!fresh.length) throw new ServiceError('Diese Person ist schon angefragt.')
  await notifyReviewers(db, ev, v.callsign, [reviewerId], now)
  await db.insert(s.auditLog).values({ actorId: v.id, action: 'candidate.request', entity: 'aar', entityId: String(aarId), data: { reviewerId } })
}

/* ------------------------------------------------------------------ Im AAR eines Events */

/**
 * Anwärter-Teil im AAR für die ansehende Person: Bewertungen, die sie abgeben soll (mit Bogen), und als Anwärter der
 * eigene Stand mit Bewertern, die sie noch anfragen kann.
 */
export async function candidateEventView(db: Db, aarId: number, v: CandidateViewer) {
  const ev = await eventOf(db, aarId)
  if (!ev || !reviewable(ev.type)) return null
  const reviews = await db.select().from(s.candidateReview).where(eq(s.candidateReview.aarId, aarId)).orderBy(asc(s.candidateReview.id))
  const rules = await candidateRules(db, [v.id])
  const mine = rules.get(v.id)
  const asCandidate = mine && mine.rule.form !== 'none' && ev.ctx.present.has(v.id)
  const toDo = reviews.filter(r => r.reviewerId === v.id && r.candidateId !== v.id)
  if (!asCandidate && !toDo.length) return null
  const questions = await loadQuestions(db)
  const answers = toDo.length
    ? await db.select().from(s.candidateAnswer).where(inArray(s.candidateAnswer.reviewId, toDo.map(r => r.id)))
    : []
  const [verdicts] = await Promise.all([
    db.select({ candidateId: s.candidateVerdict.candidateId, counts: s.candidateVerdict.counts, comment: s.candidateVerdict.comment }).from(s.candidateVerdict).where(eq(s.candidateVerdict.aarId, aarId)),
  ])
  const ownReviews = asCandidate ? reviews.filter(r => r.candidateId === v.id) : []
  /* Rolle passt nicht zur Regel des Rangs (z. B. als Zeus gespielt): keine Anfrage möglich, Grund wird angezeigt */
  const played = asCandidate ? playedMatches(mine!.rule, v.id, ev.ctx) : false
  const allowed: Map<number, CandidateReviewerKind> = asCandidate && played ? allowedReviewers(mine!.rule, v.id, mine!.mentorId, ev.ctx) : new Map()
  const names = await namesOf(db, [...toDo.map(r => r.candidateId), ...ownReviews.map(r => r.reviewerId), ...allowed.keys()])
  const verdictOf = (id: number) => verdicts.find(x => x.candidateId === id) ?? null
  return {
    aarId,
    toReview: toDo.map((r) => {
      const verdict = verdictOf(r.candidateId)
      return {
        id: r.id,
        candidate: names(r.candidateId),
        kind: kindLabel(r.kind),
        status: r.status,
        groupSize: r.groupSize,
        /* Nach der Prüfung lässt sich die Bewertung nicht mehr ändern */
        locked: !!verdict,
        form: candidateForm(questions, r.form).map(i => ({
          id: i.question.id,
          key: i.question.key,
          label: i.question.label,
          hint: i.question.hint,
          type: i.question.type,
          required: i.question.required,
          options: i.question.options,
          ifAnswer: i.question.conditions.ifAnswer,
        })),
        answers: answers.filter(a => a.reviewId === r.id).map(a => ({ questionId: a.questionId, targetId: null, value: a.value, text: a.text ?? '', memberId: null })),
      }
    }),
    own: asCandidate
      ? {
          form: mine!.rule.form,
          optional: mine!.rule.optional,
          reviews: ownReviews.map(r => ({ id: r.id, reviewer: names(r.reviewerId), kind: kindLabel(r.kind), status: r.status })),
          canRequest: [...allowed].filter(([id]) => !ownReviews.some(r => r.reviewerId === id)).map(([id, kind]) => ({ id, name: names(id), kind: kindLabel(kind) }))
            .sort((a, b) => a.name.localeCompare(b.name, 'de')),
          verdict: verdictOf(v.id),
          notPlayed: played ? null : await playedHint(db, mine!.rule),
        }
      : null,
  }
}

/** Hinweis für den Anwärter, welche Rollen bzw. Bereiche für eine Bewertung nötig sind */
async function playedHint(db: Db, rule: CandidateRule) {
  const [roles, areas] = await Promise.all([
    rule.roles.length ? db.select({ name: s.role.name }).from(s.role).where(inArray(s.role.id, rule.roles)) : [],
    rule.areas.length ? db.select({ code: s.area.code }).from(s.area).where(inArray(s.area.id, rule.areas)) : [],
  ])
  const parts = [
    roles.length ? `als ${roles.map(r => r.name).sort((a, b) => a.localeCompare(b, 'de')).join(' oder ')}` : '',
    areas.length ? `in einer Rolle aus ${areas.map(a => a.code).join(', ')}` : '',
  ].filter(Boolean)
  return `Für dieses Event gibt es keine Bewertung: Dein Rang wird nur bewertet, wenn du ${parts.join(' oder ') || 'eine passende Rolle'} gespielt hast (Zeus zählt nicht).`
}

/** Bewertung abgeben oder ändern (bis zur Prüfung) */
export async function submitReview(db: Db, v: CandidateViewer, reviewId: number, input: AarAnswer[], now = new Date()) {
  const [r] = await db.select().from(s.candidateReview).where(eq(s.candidateReview.id, reviewId))
  if (!r || r.reviewerId !== v.id) throw new ServiceError('Diese Bewertung gibt es nicht oder sie ist nicht für dich.', 404)
  const [verdict] = await db.select({ id: s.candidateVerdict.id }).from(s.candidateVerdict).where(and(eq(s.candidateVerdict.aarId, r.aarId), eq(s.candidateVerdict.candidateId, r.candidateId)))
  if (verdict) throw new ServiceError('Das Event ist schon geprüft, die Bewertung lässt sich nicht mehr ändern.')
  const questions = await loadQuestions(db)
  const form = candidateForm(questions, r.form)
  const check = checkAnswers(form, input.map(a => ({ ...a, targetId: null, memberId: null })), new Set())
  if (check.invalid.length) throw new ServiceError(`Bitte prüfen: ${check.invalid.join(', ')}`)
  if (check.missing.length) throw new ServiceError(`Bitte noch ausfüllen: ${check.missing.join(', ')}`)
  const label = new Map(questions.map(q => [q.id, q.label]))
  await db.transaction(async (tx) => {
    await tx.delete(s.candidateAnswer).where(eq(s.candidateAnswer.reviewId, reviewId))
    if (check.answers.length) {
      await tx.insert(s.candidateAnswer).values(check.answers.map(a => ({ reviewId, questionId: a.questionId, value: a.value, text: a.text || null, label: label.get(a.questionId) ?? '' })))
    }
    await tx.update(s.candidateReview).set({ status: 'submitted', submittedAt: now }).where(eq(s.candidateReview.id, reviewId))
  })
}

/** Anfrage ablehnen (z. B. „habe ihn kaum gesehen“) */
export async function declineReview(db: Db, v: CandidateViewer, reviewId: number) {
  const [r] = await db.select().from(s.candidateReview).where(eq(s.candidateReview.id, reviewId))
  if (!r || r.reviewerId !== v.id) throw new ServiceError('Diese Bewertung gibt es nicht oder sie ist nicht für dich.', 404)
  if (r.status === 'submitted') throw new ServiceError('Die Bewertung ist schon abgegeben.')
  await db.update(s.candidateReview).set({ status: 'declined' }).where(eq(s.candidateReview.id, reviewId))
}

/* ------------------------------------------------------------------ Prüfen (Adminpanel › Personal › Anwärter) */

/** Bewertungen eines oder mehrerer Events mit Antworten, gruppiert je Anwärter und Event */
async function reviewGroups(db: Db, where: { aarIds?: number[], candidateId?: number }) {
  const cond = []
  if (where.aarIds) {
    if (!where.aarIds.length) return []
    cond.push(inArray(s.candidateReview.aarId, where.aarIds))
  }
  if (where.candidateId != null) cond.push(eq(s.candidateReview.candidateId, where.candidateId))
  const rows = await db.select({
    id: s.candidateReview.id,
    aarId: s.candidateReview.aarId,
    candidateId: s.candidateReview.candidateId,
    reviewerId: s.candidateReview.reviewerId,
    kind: s.candidateReview.kind,
    status: s.candidateReview.status,
    groupSize: s.candidateReview.groupSize,
    submittedAt: s.candidateReview.submittedAt,
    title: s.operation.title,
    date: s.operation.date,
    operationId: s.operation.id,
  }).from(s.candidateReview)
    .innerJoin(s.aar, eq(s.aar.id, s.candidateReview.aarId))
    .innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
    .where(and(...cond)).orderBy(desc(s.operation.date), asc(s.candidateReview.id))
  const answers = rows.length ? await db.select().from(s.candidateAnswer).where(inArray(s.candidateAnswer.reviewId, rows.map(r => r.id))).orderBy(asc(s.candidateAnswer.id)) : []
  const questions = await loadQuestions(db)
  const qBy = new Map(questions.map(q => [q.id, q]))
  const names = await namesOf(db, rows.flatMap(r => [r.candidateId, r.reviewerId]))
  const groups = new Map<string, { aarId: number, operationId: number, title: string, date: string, candidateId: number, candidate: string, groupSize: number | null, reviews: { id: number, reviewer: string, kind: string, status: string, submittedAt: Date | null, answers: { label: string, text: string, type: string }[] }[] }>()
  for (const r of rows) {
    const key = `${r.aarId}:${r.candidateId}`
    let g = groups.get(key)
    if (!g) groups.set(key, (g = { aarId: r.aarId, operationId: r.operationId, title: r.title, date: r.date, candidateId: r.candidateId, candidate: names(r.candidateId), groupSize: r.groupSize, reviews: [] }))
    const sortOf = (qid: number) => qBy.get(qid)?.sort ?? 0
    g.reviews.push({
      id: r.id,
      reviewer: names(r.reviewerId),
      kind: kindLabel(r.kind),
      status: r.status,
      submittedAt: r.submittedAt,
      answers: answers.filter(a => a.reviewId === r.id).sort((a, b) => sortOf(a.questionId) - sortOf(b.questionId)).map((a) => {
        const q = qBy.get(a.questionId)
        return { label: a.label || q?.label || '', type: q?.type ?? 'text', text: q ? answerText(q, { value: a.value, text: a.text ?? '', memberId: null }, () => '') : (a.text ?? String(a.value ?? '')) }
      }),
    })
  }
  return [...groups.values()]
}

/** Übersicht für Adminpanel › Personal › Anwärter, je nach Rechten */
export async function candidateAdmin(db: Db, v: CandidateViewer & { isSuperuser?: boolean }) {
  const can = (p: string) => !!v.isSuperuser || v.permissions.includes(p)
  const decide = can('aar.candidate.decide')
  const mentor = can('candidate.mentor')
  const ranksEdit = can('ranks.edit')
  if (!decide && !mentor && !ranksEdit) throw new ServiceError('Keine Berechtigung.', 403)

  /* Anwärter: aktive Personen in einem Rang mit Bogen */
  const people = await db.select({ id: s.member.id, callsign: s.member.callsign, mentorId: s.member.mentorId, lastPromotionOn: s.member.lastPromotionOn, rankId: s.member.rankId })
    .from(s.member).innerJoin(s.rank, eq(s.rank.id, s.member.rankId))
    .where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn), inArray(s.rank.candidateForm, ['full', 'simple']))).orderBy(asc(s.member.callsign))
  const rules = await candidateRules(db, people.map(p => p.id))
  const verdictRows = people.length
    ? await db.select({ candidateId: s.candidateVerdict.candidateId, counts: s.candidateVerdict.counts, date: s.operation.date })
        .from(s.candidateVerdict).innerJoin(s.aar, eq(s.aar.id, s.candidateVerdict.aarId)).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
        .where(inArray(s.candidateVerdict.candidateId, people.map(p => p.id)))
    : []
  const mentorNames = await namesOf(db, people.map(p => p.mentorId).filter((x): x is number => x != null))
  const candidates = people.map((p) => {
    const r = rules.get(p.id)!
    return {
      id: p.id,
      name: p.callsign,
      rank: r.rank,
      form: r.rule.form,
      optional: r.rule.optional,
      mentorId: p.mentorId,
      mentor: p.mentorId ? mentorNames(p.mentorId) : null,
      counted: countedEvents(verdictRows.filter(x => x.candidateId === p.id), p.lastPromotionOn),
      need: r.rule.events,
    }
  })

  let open: Awaited<ReturnType<typeof reviewGroups>> = []
  let decided: (Awaited<ReturnType<typeof reviewGroups>>[number] & { verdict: { counts: boolean, comment: string, by: string, at: Date } })[] = []
  if (decide) {
    const all = await reviewGroups(db, {})
    const verdicts = await db.select().from(s.candidateVerdict)
    const vBy = new Map(verdicts.map(x => [`${x.aarId}:${x.candidateId}`, x]))
    const byNames = await namesOf(db, verdicts.map(x => x.decidedById).filter((x): x is number => x != null))
    open = all.filter(g => !vBy.has(`${g.aarId}:${g.candidateId}`))
    decided = all.filter(g => vBy.has(`${g.aarId}:${g.candidateId}`)).slice(0, 30).map((g) => {
      const x = vBy.get(`${g.aarId}:${g.candidateId}`)!
      return { ...g, verdict: { counts: x.counts, comment: x.comment, by: byNames(x.decidedById), at: x.decidedAt } }
    })
  }

  const ranks = ranksEdit
    ? (await db.select({
        id: s.rank.id, name: s.rank.name, track: s.rankTrack.name, candidateForm: s.rank.candidateForm, candidateOptional: s.rank.candidateOptional,
        candidateReviewers: s.rank.candidateReviewers, candidateRequired: s.rank.candidateRequired, candidateEvents: s.rank.candidateEvents,
        candidateRoles: s.rank.candidateRoles, candidateAreas: s.rank.candidateAreas,
      }).from(s.rank).innerJoin(s.rankTrack, eq(s.rankTrack.id, s.rank.trackId)).orderBy(asc(s.rankTrack.sort), asc(s.rank.sort)))
        .map(r => ({ id: r.id, name: r.name, track: r.track, rule: candidateRuleOf({ ...r, candidateOptional: !!r.candidateOptional }), rawRequired: Array.isArray(r.candidateRequired) ? r.candidateRequired : [] }))
    : []
  const members = mentor
    ? await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn))).orderBy(asc(s.member.callsign))
    : []
  /* Auswahl für „Nur wenn gespielt als …“ */
  const [roles, areas] = ranksEdit
    ? await Promise.all([
        db.select({ id: s.role.id, name: s.role.name }).from(s.role).orderBy(asc(s.role.name)),
        db.select({ id: s.area.id, code: s.area.code, name: s.area.name }).from(s.area).orderBy(asc(s.area.sort)),
      ])
    : [[], []]
  return { can: { decide, mentor, ranksEdit }, candidates, open, decided, ranks, members, roles, areas }
}

/** Prüfen: Event zählt / zählt nicht, mit Kommentar; schreibt (oder ersetzt) den Akteneintrag und benachrichtigt */
export async function decideCandidate(db: Db, v: CandidateViewer, input: { aarId: number, candidateId: number, counts: boolean, comment: string }, now = new Date()) {
  const ev = await eventOf(db, input.aarId)
  if (!ev) throw new ServiceError('AAR nicht gefunden.', 404)
  const reviews = await db.select({ status: s.candidateReview.status }).from(s.candidateReview)
    .where(and(eq(s.candidateReview.aarId, input.aarId), eq(s.candidateReview.candidateId, input.candidateId)))
  if (!reviews.length) throw new ServiceError('Zu diesem Anwärter gibt es bei diesem Event keine Bewertung.')
  const comment = input.comment.trim().slice(0, 2000)
  if (!input.counts && !comment) throw new ServiceError('Bitte begründe, warum das Event nicht zählt.')
  const submitted = reviews.filter(r => r.status === 'submitted').length
  const [old] = await db.select({ id: s.candidateVerdict.id }).from(s.candidateVerdict)
    .where(and(eq(s.candidateVerdict.aarId, input.aarId), eq(s.candidateVerdict.candidateId, input.candidateId)))
  if (old) await db.update(s.candidateVerdict).set({ counts: input.counts, comment, decidedById: v.id, decidedAt: now }).where(eq(s.candidateVerdict.id, old.id))
  else await db.insert(s.candidateVerdict).values({ aarId: input.aarId, candidateId: input.candidateId, counts: input.counts, comment, decidedById: v.id, decidedAt: now })
  /* Ein Akteneintrag je Event: bei erneuter Prüfung ersetzen */
  await db.delete(s.recordEntry).where(and(eq(s.recordEntry.memberId, input.candidateId), eq(s.recordEntry.kind, 'BEWERTUNG'), eq(s.recordEntry.operationId, ev.operationId)))
  const text = `Anwärter-Bewertung „${ev.title}“: ${input.counts ? 'zählt' : 'zählt nicht'} (${submitted} ${submitted === 1 ? 'Bewertung' : 'Bewertungen'})${comment ? ` – ${comment}` : ''}`
  await logRecord(db, input.candidateId, 'BEWERTUNG', text, v, ev.date, ev.operationId)
  await notifyMembers(db, [input.candidateId], {
    title: `Bewertung geprüft: ${ev.title}`,
    body: `Das Event „${ev.title}“ ${input.counts ? 'zählt' : 'zählt nicht'} für deine Ausbildung.${comment ? ` Kommentar: ${comment}` : ''}`,
    link: '/portal/profil?tab=fb',
  }, now)
  await db.insert(s.auditLog).values({ actorId: v.id, action: 'candidate.decide', entity: 'aar', entityId: String(input.aarId), data: { candidateId: input.candidateId, counts: input.counts } })
}

/** Mentor zuweisen oder entfernen (Recht „Mentoren zuweisen“) */
export async function setMentor(db: Db, v: CandidateViewer, memberId: number, mentorId: number | null) {
  if (mentorId === memberId) throw new ServiceError('Niemand kann sein eigener Mentor sein.')
  const [m] = await db.select({ id: s.member.id }).from(s.member).where(and(eq(s.member.id, memberId), eq(s.member.kind, 'person')))
  if (!m) throw new ServiceError('Mitglied nicht gefunden.', 404)
  if (mentorId != null) {
    const [x] = await db.select({ id: s.member.id }).from(s.member).where(and(eq(s.member.id, mentorId), eq(s.member.kind, 'person'), isNull(s.member.dischargedOn)))
    if (!x) throw new ServiceError('Den Mentor gibt es nicht (mehr).')
  }
  await db.update(s.member).set({ mentorId }).where(eq(s.member.id, memberId))
  await db.insert(s.auditLog).values({ actorId: v.id, action: 'candidate.mentor', entity: 'member', entityId: String(memberId), data: { mentorId } })
  if (mentorId != null) {
    const names = await namesOf(db, [memberId])
    await notifyMembers(db, [mentorId], { title: 'Du bist jetzt Mentor', body: `Du begleitest ${names(memberId)} als Mentor und wirst nach Events als Bewerter angefragt.`, link: `/portal/mitglieder/${memberId}` })
  }
}

/** Bogen je Rang speichern (Recht „Ränge & Beförderungsordnung bearbeiten“) */
export async function saveCandidateRule(db: Db, v: CandidateViewer, rankId: number, rule: Omit<CandidateRule, 'roles' | 'areas'> & Partial<Pick<CandidateRule, 'roles' | 'areas'>>) {
  const clean: CandidateRule = {
    form: rule.form,
    optional: rule.optional,
    reviewers: [...new Set(rule.reviewers)],
    required: rule.optional ? [] : [...new Set(rule.required)],
    events: rule.events && rule.events > 0 ? rule.events : null,
    roles: [...new Set(rule.roles ?? [])],
    areas: [...new Set(rule.areas ?? [])],
  }
  const err = candidateRuleError(clean)
  if (err) throw new ServiceError(err)
  const [r] = await db.select({ id: s.rank.id }).from(s.rank).where(eq(s.rank.id, rankId))
  if (!r) throw new ServiceError('Rang nicht gefunden.', 404)
  /* Nur Rollen und Bereiche, die es gibt */
  const [okRoles, okAreas] = await Promise.all([
    clean.roles.length ? db.select({ id: s.role.id }).from(s.role).where(inArray(s.role.id, clean.roles)) : [],
    clean.areas.length ? db.select({ id: s.area.id }).from(s.area).where(inArray(s.area.id, clean.areas)) : [],
  ])
  if (okRoles.length !== clean.roles.length || okAreas.length !== clean.areas.length) throw new ServiceError('Eine gewählte Rolle oder ein Bereich existiert nicht (mehr).')
  await db.update(s.rank).set({
    candidateForm: clean.form,
    candidateOptional: clean.optional,
    candidateReviewers: clean.form === 'none' ? null : clean.reviewers,
    candidateRequired: clean.form === 'none' ? null : clean.required,
    candidateEvents: clean.form === 'none' ? null : clean.events,
    candidateRoles: clean.form === 'none' || !clean.roles.length ? null : clean.roles,
    candidateAreas: clean.form === 'none' || !clean.areas.length ? null : clean.areas,
  }).where(eq(s.rank.id, rankId))
  await db.insert(s.auditLog).values({ actorId: v.id, action: 'ranks.candidate', entity: 'rank', entityId: String(rankId), data: { ...clean } })
}

/* ------------------------------------------------------------------ Profil */

/**
 * Stand eines Anwärters im Profil: Rang-Regel, Mentor, gewertete Events und je Event die Prüfung mit Kommentar.
 * Sichtbar für die Person selbst, ihren Mentor und wer prüfen oder Mentoren zuweisen darf. Die Bögen sehen Prüfende
 * und der Mentor (auch angefragte und abgelehnte); der Anwärter selbst liest die abgegebenen Bögen über sich (BUG-37).
 */
export async function candidateStatusOf(db: Db, memberId: number, v: CandidateViewer & { isSuperuser?: boolean }) {
  const r = (await candidateRules(db, [memberId])).get(memberId)
  const reviews = await reviewGroups(db, { candidateId: memberId })
  if (!r || (r.rule.form === 'none' && !reviews.length)) return null
  const self = v.id === memberId
  const can = (p: string) => !!v.isSuperuser || v.permissions.includes(p)
  const isMentor = r.mentorId === v.id
  const seeReviews = can('aar.candidate.decide') || isMentor
  if (!self && !seeReviews && !can('candidate.mentor')) return null
  const verdicts = await db.select({ aarId: s.candidateVerdict.aarId, counts: s.candidateVerdict.counts, comment: s.candidateVerdict.comment, date: s.operation.date })
    .from(s.candidateVerdict).innerJoin(s.aar, eq(s.aar.id, s.candidateVerdict.aarId)).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
    .where(eq(s.candidateVerdict.candidateId, memberId))
  const mentorName = r.mentorId ? (await namesOf(db, [r.mentorId]))(r.mentorId) : null
  return {
    rank: r.rank,
    form: r.rule.form,
    optional: r.rule.optional,
    mentor: mentorName,
    counted: countedEvents(verdicts, r.lastPromotionOn),
    need: r.rule.events,
    seeReviews: seeReviews || self,
    events: reviews.map((g) => {
      const x = verdicts.find(y => y.aarId === g.aarId)
      return {
        operationId: g.operationId,
        title: g.title,
        date: g.date,
        requested: g.reviews.length,
        submitted: g.reviews.filter(y => y.status === 'submitted').length,
        verdict: x ? { counts: x.counts, comment: x.comment } : null,
        reviews: seeReviews ? g.reviews : self ? g.reviews.filter(y => y.status === 'submitted') : [],
      }
    }),
  }
}

/** Offene Bewertungen einer Person (Dashboard) */
export async function openCandidateReviews(db: Db, reviewerId: number) {
  const rows = await db.select({ id: s.candidateReview.id, candidateId: s.candidateReview.candidateId, operationId: s.operation.id, title: s.operation.title, date: s.operation.date })
    .from(s.candidateReview).innerJoin(s.aar, eq(s.aar.id, s.candidateReview.aarId)).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
    .leftJoin(s.candidateVerdict, and(eq(s.candidateVerdict.aarId, s.candidateReview.aarId), eq(s.candidateVerdict.candidateId, s.candidateReview.candidateId)))
    .where(and(eq(s.candidateReview.reviewerId, reviewerId), eq(s.candidateReview.status, 'requested'), isNull(s.candidateVerdict.id)))
    .orderBy(desc(s.operation.date))
  const names = await namesOf(db, rows.map(r => r.candidateId))
  return rows.map(r => ({ id: r.id, candidate: names(r.candidateId), operationId: r.operationId, title: r.title, date: r.date }))
}

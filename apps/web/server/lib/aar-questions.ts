/**
 * AAR-Fragenkatalog (Schritt 1 des neuen AAR): Fragen laden, im Adminpanel pflegen (Missionen › AAR-Fragen,
 * Recht `aar.questions`), Antworten eines Events laden. Bogen und Prüfung liegen in @eudef/domain (aar-questions.ts).
 */
import { and, asc, count, eq, inArray, schema as s, type Database } from '@eudef/db'
import {
  AAR_SECTION_KEYS, type AarConditions, type AarQuestion, aarQuestionError, type AarQuestionInput, type AarSection, EMPTY_CONDITIONS, type EventType,
  sortQuestions, type StoredAnswer,
} from '@eudef/domain'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

type Row = typeof s.aarQuestion.$inferSelect

export function questionOf(r: Row): AarQuestion {
  const c = r.conditions ?? EMPTY_CONDITIONS
  return {
    id: r.id,
    key: r.key,
    section: r.section,
    label: r.label,
    hint: r.hint,
    type: r.type,
    target: r.target,
    required: r.required,
    inStats: r.inStats,
    restricted: r.restricted,
    options: r.options ?? [],
    conditions: {
      eventTypes: (c.eventTypes ?? []) as EventType[],
      respondent: c.respondent ?? 'all',
      roleIds: c.roleIds ?? [],
      areaIds: c.areaIds ?? [],
      ifAnswer: c.ifAnswer ?? null,
      extraBlock: c.extraBlock ?? false,
      hasLead: c.hasLead ?? false,
      leadLevels: c.leadLevels ?? [],
      candidateForms: c.candidateForms ?? [],
    },
    sort: r.sort,
    active: r.active,
  }
}

/** Alle Fragen in Bogen-Reihenfolge (auch inaktive, für Auswertung alter Antworten) */
export async function loadQuestions(db: Db): Promise<AarQuestion[]> {
  return sortQuestions((await db.select().from(s.aarQuestion)).map(questionOf))
}

/** Gespeicherte Antworten eines AAR mit Absender */
export async function storedAnswers(db: Db, aarId: number): Promise<StoredAnswer[]> {
  const rows = await db.select({
    feedbackId: s.aarAnswer.feedbackId,
    authorId: s.missionFeedback.memberId,
    questionId: s.aarAnswer.questionId,
    targetId: s.aarAnswer.targetMemberId,
    value: s.aarAnswer.value,
    text: s.aarAnswer.text,
    memberId: s.aarAnswer.pickMemberId,
  }).from(s.aarAnswer).innerJoin(s.missionFeedback, eq(s.missionFeedback.id, s.aarAnswer.feedbackId))
    .where(eq(s.missionFeedback.aarId, aarId)).orderBy(asc(s.aarAnswer.id))
  return rows.map(r => ({ ...r, text: r.text ?? '' }))
}

/** Antworten mehrerer AARs, nur zu Fragen mit festem Schlüssel (für Jahresrückblick und Auswertungen) */
export async function keyedAnswers(db: Db, aarIds: number[], keys: string[]) {
  if (!aarIds.length || !keys.length) return []
  return db.select({
    aarId: s.missionFeedback.aarId,
    feedbackId: s.missionFeedback.id,
    authorId: s.missionFeedback.memberId,
    asZeus: s.missionFeedback.asZeus,
    key: s.aarQuestion.key,
    targetId: s.aarAnswer.targetMemberId,
    value: s.aarAnswer.value,
    memberId: s.aarAnswer.pickMemberId,
  }).from(s.aarAnswer)
    .innerJoin(s.missionFeedback, eq(s.missionFeedback.id, s.aarAnswer.feedbackId))
    .innerJoin(s.aarQuestion, eq(s.aarQuestion.id, s.aarAnswer.questionId))
    .where(and(inArray(s.missionFeedback.aarId, aarIds), inArray(s.aarQuestion.key, keys)))
}

/* ------------------------------------------------------------------ Adminpanel */

export async function aarQuestionAdmin(db: Db) {
  const [questions, counts, roles, areas] = await Promise.all([
    loadQuestions(db),
    db.select({ questionId: s.aarAnswer.questionId, n: count() }).from(s.aarAnswer).groupBy(s.aarAnswer.questionId),
    db.select({ id: s.role.id, name: s.role.name, areaId: s.role.areaId }).from(s.role).orderBy(asc(s.role.name)),
    db.select({ id: s.area.id, code: s.area.code, name: s.area.name }).from(s.area).orderBy(asc(s.area.sort)),
  ])
  const answers = new Map(counts.map(c => [c.questionId, c.n]))
  return {
    questions: questions.map(q => ({ ...q, answers: answers.get(q.id) ?? 0 })),
    roles,
    areas,
  }
}

const cleanConditions = (c: AarConditions): AarConditions => ({
  eventTypes: [...new Set(c.eventTypes)],
  respondent: c.respondent,
  roleIds: [...new Set(c.roleIds)],
  areaIds: [...new Set(c.areaIds)],
  ifAnswer: c.ifAnswer ? { questionId: c.ifAnswer.questionId, values: [...new Set(c.ifAnswer.values)] } : null,
  extraBlock: c.extraBlock,
  hasLead: c.hasLead,
  leadLevels: [...new Set(c.leadLevels)],
  candidateForms: [...new Set(c.candidateForms)],
})

/** Frage anlegen (id = null) oder ändern */
export async function saveAarQuestion(db: Database, actor: Actor, id: number | null, input: AarQuestionInput) {
  const all = await loadQuestions(db)
  const old = id != null ? all.find(q => q.id === id) : null
  if (id != null && !old) throw new ServiceError('Frage nicht gefunden.', 404)
  const [used] = id != null ? await db.select({ n: count() }).from(s.aarAnswer).where(eq(s.aarAnswer.questionId, id)) : [{ n: 0 }]
  const q: AarQuestionInput = {
    ...input,
    label: input.label.trim(),
    hint: input.hint.trim(),
    options: input.type === 'choice' ? input.options.map(o => o.trim()).filter(Boolean) : [],
    conditions: cleanConditions(input.conditions),
  }
  const err = aarQuestionError(q, { selfId: id, questions: all, hasAnswers: (used?.n ?? 0) > 0, oldType: old?.type ?? null })
  if (err) throw new ServiceError(err, 400)
  /* Optionen, von denen Folgefragen abhängen, dürfen nicht verschwinden */
  if (old && old.type === 'choice') {
    const gone = old.options.filter(o => !q.options.includes(o))
    const dep = all.find(x => x.conditions.ifAnswer?.questionId === old.id && x.conditions.ifAnswer.values.some(v => gone.includes(String(v))))
    if (dep) throw new ServiceError(`Die Frage „${dep.label}“ hängt von einer entfernten Option ab.`, 409)
  }
  if (old && old.type !== q.type && all.some(x => x.conditions.ifAnswer?.questionId === old.id)) {
    throw new ServiceError('Von dieser Frage hängen andere ab – der Typ lässt sich nicht ändern.', 409)
  }
  const values = { ...q, updatedById: actor.id }
  if (old) {
    await db.update(s.aarQuestion).set(values).where(eq(s.aarQuestion.id, old.id))
    await db.insert(s.auditLog).values({ actorId: actor.id, action: 'aar.question.update', entity: 'aar_question', entityId: String(old.id), data: { label: q.label } })
    return old.id
  }
  const last = all.filter(x => x.section === q.section).reduce((m, x) => Math.max(m, x.sort), 0)
  const [res] = await db.insert(s.aarQuestion).values({ ...values, sort: last + 10 })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'aar.question.create', entity: 'aar_question', entityId: String(res.insertId), data: { label: q.label } })
  return res.insertId
}

/** Löschen nur ohne Antworten, ohne abhängige Fragen und nicht für mitgelieferte Fragen; sonst deaktivieren */
export async function deleteAarQuestion(db: Database, actor: Actor, id: number) {
  const all = await loadQuestions(db)
  const q = all.find(x => x.id === id)
  if (!q) throw new ServiceError('Frage nicht gefunden.', 404)
  if (q.key) throw new ServiceError('Mitgelieferte Fragen lassen sich nicht löschen, nur deaktivieren.', 409)
  const [used] = await db.select({ n: count() }).from(s.aarAnswer).where(eq(s.aarAnswer.questionId, id))
  if ((used?.n ?? 0) > 0) throw new ServiceError('Zu dieser Frage gibt es Antworten – deaktiviere sie stattdessen.', 409)
  const dep = all.find(x => x.conditions.ifAnswer?.questionId === id)
  if (dep) throw new ServiceError(`Die Frage „${dep.label}“ hängt von dieser ab.`, 409)
  await db.delete(s.aarQuestion).where(eq(s.aarQuestion.id, id))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'aar.question.delete', entity: 'aar_question', entityId: String(id), data: { label: q.label } })
}

/** Reihenfolge eines Abschnitts festlegen */
export async function reorderAarQuestions(db: Database, actor: Actor, section: AarSection, ids: number[]) {
  if (!AAR_SECTION_KEYS.includes(section)) throw new ServiceError('Unbekannter Abschnitt.', 400)
  const inSection = (await db.select({ id: s.aarQuestion.id }).from(s.aarQuestion).where(eq(s.aarQuestion.section, section))).map(r => r.id)
  if (ids.length !== inSection.length || ids.some(id => !inSection.includes(id))) throw new ServiceError('Die Liste passt nicht zum Abschnitt – bitte neu laden.', 409)
  await db.transaction(async (tx) => {
    for (const [i, id] of ids.entries()) await tx.update(s.aarQuestion).set({ sort: (i + 1) * 10 }).where(eq(s.aarQuestion.id, id))
  })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'aar.question.reorder', entity: 'aar_question', entityId: section, data: { ids } })
}

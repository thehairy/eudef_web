import { index, int, json, tinyint, mysqlEnum, mysqlTable, primaryKey, text, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, flag, fk, instant, pk, sortOrder, updatedAt } from './_columns.ts'
import { member } from './member.ts'
import { aar } from './operation.ts'
import { role } from './role.ts'

/* Missionsfeedback, Feedback an Personen, Fehlen. */

/** Pflicht-Feedback zur Mission (Demo `fbk`): Kopf eines abgegebenen Bogens; hält die Einsatzzeit zurück, bis es abgegeben ist.
 * Die Antworten stehen seit dem Fragenkatalog (Migration 0048) in `aar_answer`. */
export const missionFeedback = mysqlTable('mission_feedback', {
  id: pk(),
  aarId: fk().notNull().references(() => aar.id, { onDelete: 'cascade' }),
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  asZeus: flag(),
  /** Stunden waren bis zur Abgabe zurückgehalten */
  held: flag(),
  /** Zeitstaffel: bei der Abgabe festgeschriebener Anteil der Gutschrift in Prozent (leer = keine Staffel, volle Zeit) */
  creditPercent: tinyint({ unsigned: true }),
  submittedAt: createdAt(),
  editedAt: instant(),
}, t => [
  uniqueIndex('mission_feedback_aar_member_uq').on(t.aarId, t.memberId),
])

export const AAR_QUESTION_TYPES = ['scale', 'yesno', 'choice', 'percent', 'text', 'person'] as const
export const AAR_SECTIONS = ['mission', 'story', 'training', 'players', 'lead', 'role', 'equipment', 'comments', 'candidate'] as const
export const AAR_TARGETS = ['none', 'each_zeus', 'lead_up', 'lead_down', 'group', 'area_down'] as const

/** Bedingungen einer AAR-Frage (Typ in @eudef/domain AarConditions) */
export interface AarQuestionConditionsJson {
  eventTypes: string[]
  respondent: 'all' | 'participant' | 'zeus'
  roleIds: number[]
  areaIds: number[]
  ifAnswer: { questionId: number, values: (number | string)[] } | null
  /** Nur mit Zusatzblock des AAR (fehlt in älteren Zeilen = false) */
  extraBlock?: boolean
  /** Nur wer Führer zu bewerten hat (fehlt = false) */
  hasLead?: boolean
  /** Nur Führer dieser Ebenen (fehlt = alle) */
  leadLevels?: ('team' | 'group' | 'platoon')[]
  /** Anwärter-Bogen: nur in diesen Varianten (fehlt oder leer = beide) */
  candidateForms?: ('full' | 'simple')[]
}

/** AAR-Fragenkatalog: Fragen des Feedbackbogens, im Adminpanel gepflegt */
export const aarQuestion = mysqlTable('aar_question', {
  id: pk(),
  /** Fester Schlüssel der mitgelieferten Fragen (mission, zeus, best, …); neue Fragen ohne */
  key: varchar({ length: 32 }).unique(),
  section: mysqlEnum(AAR_SECTIONS).notNull(),
  label: varchar({ length: 255 }).notNull(),
  hint: varchar({ length: 1000 }).notNull().default(''),
  type: mysqlEnum(AAR_QUESTION_TYPES).notNull(),
  target: mysqlEnum(AAR_TARGETS).notNull().default('none'),
  required: flag(),
  inStats: flag(),
  /** Auswertung nur mit „Schlechtester Spieler einsehen“ */
  restricted: flag(),
  options: json().$type<string[]>().notNull(),
  conditions: json().$type<AarQuestionConditionsJson>().notNull(),
  sort: sortOrder(),
  active: flag(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  updatedById: fk().references(() => member.id, { onDelete: 'set null' }),
})

/** Antwort auf eine Frage des Bogens: Zahl (Skala, Ja=1/Nein=0, Prozent), Text oder gewählte Person */
export const aarAnswer = mysqlTable('aar_answer', {
  id: pk(),
  feedbackId: fk().notNull().references(() => missionFeedback.id, { onDelete: 'cascade' }),
  questionId: fk().notNull().references(() => aarQuestion.id),
  /** Ziel der Frage (z. B. welcher Zeus); leer = einmal je Bogen */
  targetMemberId: fk().references(() => member.id, { onDelete: 'set null' }),
  /** Gewählte Person (Typ „Person“) */
  pickMemberId: fk().references(() => member.id, { onDelete: 'set null' }),
  value: int(),
  text: text(),
  /** Fragetext zum Zeitpunkt der Antwort */
  label: varchar({ length: 255 }).notNull().default(''),
}, t => [index('aar_answer_feedback_idx').on(t.feedbackId), index('aar_answer_question_idx').on(t.questionId)])

/** Lob oder Kritik an eine Person (Demo `pfb`) */
export const personFeedback = mysqlTable('person_feedback', {
  id: pk(),
  toMemberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  fromMemberId: fk().references(() => member.id, { onDelete: 'set null' }),
  at: createdAt(),
  kind: mysqlEnum(['praise', 'criticism']).notNull(),
  text: text().notNull(),
  aarId: fk().references(() => aar.id, { onDelete: 'set null' }),
  /** Titel des Events zum Zeitpunkt des Feedbacks */
  missionTitle: varchar({ length: 255 }).notNull().default(''),
  /** Von der Person auf dem Dashboard als gelesen markiert (NULL = neu) */
  readAt: instant(),
  /** Anonym abgegeben: die Person sieht den Absender nicht; er bleibt gespeichert (Moderation, „Feedback mit Namen einsehen“, DSGVO) */
  anonymous: flag(),
}, t => [index('person_feedback_to_idx').on(t.toMemberId)])

/** Fehlen je Event (Demo `absence`): unentschuldigt / entschuldigt / Abmeldung offen */
export const absence = mysqlTable('absence', {
  id: pk(),
  aarId: fk().notNull().references(() => aar.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  status: mysqlEnum(['unexcused', 'excused', 'open']).notNull(),
  /** Vermerk des Zeus bzw. Grund der Abmeldung */
  reason: varchar({ length: 512 }).notNull().default(''),
  /** Slot, den die Person hatte (Rolle für „wiederholt in derselben Rolle“); bei Manövern ohne Slot leer */
  roleId: fk().references(() => role.id, { onDelete: 'set null' }),
  roleLabel: varchar({ length: 128 }).notNull().default(''),
  /** slot = geslottet und nicht erschienen, drill = Manöver-Pflicht */
  kind: mysqlEnum(['slot', 'drill']).notNull(),
  byId: fk().references(() => member.id, { onDelete: 'set null' }),
  at: createdAt(),
}, t => [uniqueIndex('absence_aar_member_uq').on(t.aarId, t.memberId), index('absence_member_idx').on(t.memberId)])

/** „Zur Kenntnis genommen“ für den Hinweis „Wiederholtes Fehlen“ (Demo `absAck`) */
export const absenceAck = mysqlTable('absence_ack', {
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  /** Signatur des Hinweises (welche Fehlen er umfasst) */
  signature: varchar({ length: 128 }).notNull(),
  ackedById: fk().references(() => member.id, { onDelete: 'set null' }),
  ackedAt: createdAt(),
}, t => [primaryKey({ columns: [t.memberId, t.signature] })])

/**
 * Anwärter-Bewertung (AAR Schritt 7): eine Bewertung eines Anwärters durch eine Person zu einem Event. Angefragt
 * automatisch nach dem AAR (Regel des Rangs, `kind`) oder vom Anwärter selbst (`kind` = 'request').
 */
export const candidateReview = mysqlTable('candidate_review', {
  id: pk(),
  aarId: fk().notNull().references(() => aar.id, { onDelete: 'cascade' }),
  candidateId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  reviewerId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  /** Warum angefragt: Mentor, Hauptzeus, Zugführung, … oder 'request' (vom Anwärter) */
  kind: varchar({ length: 16 }).notNull(),
  form: mysqlEnum(['full', 'simple']).notNull(),
  status: mysqlEnum(['requested', 'submitted', 'declined']).notNull().default('requested'),
  /** Gruppengröße des Anwärters (automatisch aus der Besetzung) */
  groupSize: tinyint({ unsigned: true }),
  requestedAt: createdAt(),
  submittedAt: instant(),
}, t => [
  uniqueIndex('candidate_review_uq').on(t.aarId, t.candidateId, t.reviewerId),
  index('candidate_review_reviewer_idx').on(t.reviewerId, t.status),
  index('candidate_review_candidate_idx').on(t.candidateId),
])

/** Antwort in einer Anwärter-Bewertung (Fragen aus dem Katalog, Abschnitt „Anwärter-Bewertung“) */
export const candidateAnswer = mysqlTable('candidate_answer', {
  id: pk(),
  reviewId: fk().notNull().references(() => candidateReview.id, { onDelete: 'cascade' }),
  questionId: fk().notNull().references(() => aarQuestion.id),
  value: int(),
  text: text(),
  /** Fragetext zum Zeitpunkt der Antwort */
  label: varchar({ length: 255 }).notNull().default(''),
}, t => [index('candidate_answer_review_idx').on(t.reviewId)])

/** Prüfung je Anwärter und Event: zählt / zählt nicht, mit Kommentar (Recht „Anwärter-Bewertungen prüfen“) */
export const candidateVerdict = mysqlTable('candidate_verdict', {
  id: pk(),
  aarId: fk().notNull().references(() => aar.id, { onDelete: 'cascade' }),
  candidateId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  counts: flag(),
  comment: varchar({ length: 2000 }).notNull().default(''),
  decidedById: fk().references(() => member.id, { onDelete: 'set null' }),
  decidedAt: createdAt(),
}, t => [uniqueIndex('candidate_verdict_uq').on(t.aarId, t.candidateId), index('candidate_verdict_candidate_idx').on(t.candidateId)])

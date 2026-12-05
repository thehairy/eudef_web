import { sql } from 'drizzle-orm'
import { check, index, mysqlEnum, mysqlTable, primaryKey, text, tinyint, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, flag, fk, instant, pk } from './_columns.ts'
import { member } from './member.ts'
import { aar } from './operation.ts'
import { role } from './role.ts'

/* Missionsfeedback, Feedback an Personen, Fehlen. */

const rating = () => tinyint({ unsigned: true })

/** Pflicht-Feedback zur Mission (Demo `fbk`); hält die Einsatzzeit zurück, bis es abgegeben ist */
export const missionFeedback = mysqlTable('mission_feedback', {
  id: pk(),
  aarId: fk().notNull().references(() => aar.id, { onDelete: 'cascade' }),
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  ratingMission: rating().notNull(),
  /** Entfällt, wenn die Person selbst Zeus war */
  ratingZeus: rating(),
  ratingTeam: rating().notNull(),
  ratingLead: rating().notNull(),
  bestMemberId: fk().references(() => member.id, { onDelete: 'set null' }),
  bestReason: varchar({ length: 512 }).notNull().default(''),
  worstMemberId: fk().references(() => member.id, { onDelete: 'set null' }),
  worstReason: varchar({ length: 512 }).notNull().default(''),
  commentGood: text(),
  commentChange: text(),
  commentOther: text(),
  asZeus: flag(),
  /** Stunden waren bis zur Abgabe zurückgehalten */
  held: flag(),
  submittedAt: createdAt(),
  editedAt: instant(),
}, t => [
  uniqueIndex('mission_feedback_aar_member_uq').on(t.aarId, t.memberId),
  check('mission_feedback_rating_chk', sql`${t.ratingMission} BETWEEN 1 AND 5 AND ${t.ratingTeam} BETWEEN 1 AND 5 AND ${t.ratingLead} BETWEEN 1 AND 5 AND (${t.ratingZeus} IS NULL OR ${t.ratingZeus} BETWEEN 1 AND 5)`),
])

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

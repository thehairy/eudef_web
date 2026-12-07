import { boolean, index, json, mysqlTable, primaryKey, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, fk, instant, pk } from './_columns.ts'
import { member } from './member.ts'
import { mission } from './mission.ts'

/*
 * Missions-Bingo (Opt-in): Wer mitspielt, bekommt zum Missionsbeginn eine 5×5-Karte aus dem gemeinsamen Feldpool.
 * Felder sind Ereignisse: Eine Meldung markiert das Feld auf allen Karten, Einsprüche nehmen sie zurück.
 * Regeln in @eudef/domain (bingo.ts), Ablauf in apps/web/server/lib/bingo.ts. Modul an/aus im Adminpanel (setting 'bingo').
 */

/** Mitspieler (Konto & Datenschutz → Missions-Bingo). Wer hier steht, darf auch in Feldern genannt werden. */
export const bingoPlayer = mysqlTable('bingo_player', {
  memberId: fk().primaryKey().references(() => member.id, { onDelete: 'cascade' }),
  /** Glocke/Push, wenn in einer eigenen Runde jemand Bingo hat */
  notify: boolean().notNull().default(true),
  joinedAt: createdAt(),
})

/** Feld im gemeinsamen Pool; mit `subjectId` ein Feld über eine Person (nur im Spiel, solange sie selbst mitspielt) */
export const bingoField = mysqlTable('bingo_field', {
  id: pk(),
  text: varchar({ length: 80 }).notNull(),
  subjectId: fk().references(() => member.id, { onDelete: 'cascade' }),
  /** NULL = vom Portal mitgeliefert oder Person gelöscht */
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, t => [index('bingo_field_subject_idx').on(t.subjectId)])

/** Runde einer Mission: Karten ausgeteilt, beendet, Ergebnis auf Discord gepostet */
export const bingoRound = mysqlTable('bingo_round', {
  missionId: fk().primaryKey().references(() => mission.id, { onDelete: 'cascade' }),
  dealtAt: instant().notNull(),
  finishedAt: instant(),
  postedAt: instant(),
})

/** Karte je Mitspieler: 25 Verweise ('f<id>' Feld, 'a:<schlüssel>' automatisch, 'free' Mitte) */
export const bingoCard = mysqlTable('bingo_card', {
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  cells: json().$type<string[]>().notNull(),
  dealtAt: createdAt(),
}, t => [primaryKey({ columns: [t.missionId, t.memberId] })])

/** Gemeldetes Ereignis; ohne `reportedById` hat das Portal es selbst gesetzt. Je Mission und Feld höchstens einmal. */
export const bingoReport = mysqlTable('bingo_report', {
  id: pk(),
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  ref: varchar({ length: 24 }).notNull(),
  reportedById: fk().references(() => member.id, { onDelete: 'cascade' }),
  at: createdAt(),
}, t => [uniqueIndex('bingo_report_mission_ref_uq').on(t.missionId, t.ref)])

/** Einspruch gegen eine Meldung; ab der eingestellten Zahl (Standard 2) gilt sie als zurückgenommen */
export const bingoObjection = mysqlTable('bingo_objection', {
  reportId: fk().notNull().references(() => bingoReport.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  at: createdAt(),
}, t => [primaryKey({ columns: [t.reportId, t.memberId] })])

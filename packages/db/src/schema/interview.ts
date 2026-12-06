import { index, mysqlEnum, mysqlTable, primaryKey, smallint, tinyint, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, day, fk, flag, instant, pk, updatedAt } from './_columns.ts'
import { member } from './member.ts'

/*
 * Gesprächstermine für Anwärter (Kennenlernen & Techcheck).
 * Prüfer (Recht „Anwärter aufnehmen“) pflegen ihre Anwesenheit; nicht freigeschaltete Nutzer
 * fragen mit Wunschterminen an, ein Prüfer bestätigt einen davon.
 */

/** Wochenraster eines Prüfers: Wochentag (ISO, Mo = 1) und Minuten ab Mitternacht, Berliner Ortszeit */
export const interviewAvailability = mysqlTable('interview_availability', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  weekday: tinyint({ unsigned: true }).notNull(),
  startMinute: smallint({ unsigned: true }).notNull(),
  endMinute: smallint({ unsigned: true }).notNull(),
}, t => [index('interview_availability_member_idx').on(t.memberId)])

/** Tage, an denen ein Prüfer trotz Wochenraster nicht kann */
export const interviewBlock = mysqlTable('interview_block', {
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  day: day().notNull(),
}, t => [primaryKey({ columns: [t.memberId, t.day] })])

export const INTERVIEW_STATUSES = ['open', 'scheduled', 'declined', 'cancelled'] as const

/**
 * Terminanfrage eines nicht freigeschalteten Nutzers. Gehört dem Discord-Konto, nicht einer Akte
 * (Anwärter haben oft noch keine). Wird nach Frist gelöscht (Nitro-Task privacy:retention).
 */
export const interviewRequest = mysqlTable('interview_request', {
  id: pk(),
  discordId: varchar({ length: 32 }).notNull(),
  /** Discord-Anzeigename zum Zeitpunkt der Anfrage */
  discordName: varchar({ length: 128 }).notNull(),
  /** Hinweis des Anwärters, z. B. Callsign-Wunsch oder „Headset erst ab 17 Uhr“ */
  note: varchar({ length: 500 }).notNull().default(''),
  status: mysqlEnum(INTERVIEW_STATUSES).notNull().default('open'),
  scheduledAt: instant(),
  interviewerId: fk().references(() => member.id, { onDelete: 'set null' }),
  /** Wer abgelehnt oder abgesagt hat */
  closedById: fk().references(() => member.id, { onDelete: 'set null' }),
  /** Absage durch den Anwärter selbst */
  closedByCandidate: flag(),
  reason: varchar({ length: 500 }).notNull().default(''),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  index('interview_request_discord_idx').on(t.discordId),
  index('interview_request_status_idx').on(t.status, t.scheduledAt),
])

/** Wunschtermine einer Anfrage */
export const interviewOption = mysqlTable('interview_option', {
  requestId: fk().notNull().references(() => interviewRequest.id, { onDelete: 'cascade' }),
  startsAt: instant().notNull(),
}, t => [primaryKey({ columns: [t.requestId, t.startsAt] })])

import { index, mysqlEnum, mysqlTable, text, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, fk, instant, pk } from './_columns.ts'
import { member } from './member.ts'

/*
 * Feedback und Wünsche zum Portal selbst („Feedback & Wünsche“ im Seitenkopf). Jedes Mitglied kann einreichen,
 * lesen und bearbeiten können nur Superuser (06.9 Wünsche). Die Einreichenden sehen ihre eigenen Einträge mit Stand.
 * Nicht zu verwechseln mit `person_feedback` (Feedback zu Personen nach einem Einsatz).
 */

/** Art: Wunsch (neue Funktion), Fehler, allgemeines Feedback */
export const PORTAL_WISH_KINDS = ['wish', 'bug', 'feedback'] as const
/** Stand: neu, eingeplant, umgesetzt, abgelehnt */
export const PORTAL_WISH_STATUSES = ['new', 'planned', 'done', 'declined'] as const

export const portalWish = mysqlTable('portal_wish', {
  id: pk(),
  /** Einreichende Person; bleibt der Eintrag nach einer DSGVO-Löschung, steht hier NULL */
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  kind: mysqlEnum(PORTAL_WISH_KINDS).notNull(),
  title: varchar({ length: 160 }).notNull(),
  body: text().notNull(),
  /** Portal-Seite, von der aus eingereicht wurde, z. B. /portal/missionen/12 */
  page: varchar({ length: 255 }),
  status: mysqlEnum(PORTAL_WISH_STATUSES).notNull().default('new'),
  /** Antwort an die einreichende Person (sieht sie bei ihrem Eintrag) */
  reply: text(),
  /** Interne Notiz, nur für Superuser */
  note: text(),
  createdAt: createdAt(),
  statusChangedAt: instant(),
  statusChangedById: fk().references(() => member.id, { onDelete: 'set null' }),
}, t => [
  index('portal_wish_status_idx').on(t.status, t.createdAt),
  index('portal_wish_member_idx').on(t.memberId),
])

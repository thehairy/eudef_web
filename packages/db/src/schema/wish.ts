import { customType, index, int, json, mysqlEnum, mysqlTable, primaryKey, text, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, fk, flag, instant, pk } from './_columns.ts'
import { member } from './member.ts'

/*
 * Feedback und Wünsche zum Portal („Feedback & Wünsche“ im Seitenkopf) als Tickets. Jedes Mitglied kann einreichen,
 * bearbeiten und selbst anlegen können Superuser (Entwicklerportal › 09 Tickets, Board). Die Einreichenden sehen ihre
 * eigenen Tickets mit Stand, öffentlichem Verlauf und öffentlichen Dateien.
 * Nicht zu verwechseln mit `person_feedback` (Feedback zu Personen nach einem Einsatz).
 */

/** Art: Wunsch (WUN), Fehler (BUG), allgemeines Feedback (FED); jede Art zählt ihre Nummern selbst */
export const PORTAL_WISH_KINDS = ['wish', 'bug', 'feedback'] as const
/** Stand (Spalten im Board): neu, eingeplant, in Arbeit, umgesetzt, abgelehnt */
export const PORTAL_WISH_STATUSES = ['new', 'planned', 'progress', 'done', 'declined'] as const
export const PORTAL_WISH_PRIORITIES = ['low', 'mid', 'high', 'crit'] as const

/** MEDIUMBLOB (bis 16 MB) als Buffer */
const mediumblob = customType<{ data: Buffer, driverData: Buffer }>({
  dataType: () => 'mediumblob',
  fromDriver: v => Buffer.isBuffer(v) ? v : Buffer.from(v as unknown as Uint8Array),
})

export const portalWish = mysqlTable('portal_wish', {
  id: pk(),
  /** Einreichende Person; bleibt der Eintrag nach einer DSGVO-Löschung, steht hier NULL */
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  kind: mysqlEnum(PORTAL_WISH_KINDS).notNull(),
  /** Laufende Nummer je Art: WUN-12, BUG-7, FED-3 */
  seq: int({ unsigned: true }).notNull(),
  /** Frühere Nummer nach dem Umstufen in eine andere Art (z. B. „BUG-7“), leitet weiter */
  formerKey: varchar({ length: 16 }),
  title: varchar({ length: 160 }).notNull(),
  body: text().notNull(),
  /** Portal-Seite, von der aus eingereicht wurde, z. B. /portal/missionen/12 */
  page: varchar({ length: 255 }),
  /** Rückmeldung zur Beta: Schlüssel des Feature-Schalters (07 Feature-Schalter), sonst NULL */
  flag: varchar({ length: 64 }),
  /**
   * Nur bei Fehlern (BUG): Browser und Bildschirm beim Einreichen (User-Agent, Fenster, Bildschirm, Pixelverhältnis,
   * Touch, Sprache, hell/dunkel), damit sich der Fehler nachstellen lässt. Form: WishClient in @eudef/domain.
   */
  client: json().$type<{ ua: string, viewport: { w: number, h: number }, screen: { w: number, h: number }, dpr: number, touch: boolean, lang: string, dark: boolean | null }>(),
  status: mysqlEnum(PORTAL_WISH_STATUSES).notNull().default('new'),
  priority: mysqlEnum(PORTAL_WISH_PRIORITIES).notNull().default('mid'),
  /** Automatisch auf „Umgesetzt“, sobald alle verknüpften PRs live sind */
  autoDone: flag(),
  /** Die einreichende Person hat nachgefragt, seit ein Superuser das Ticket zuletzt gespeichert hat */
  memberReplied: flag(),
  createdAt: createdAt(),
  statusChangedAt: instant(),
  statusChangedById: fk().references(() => member.id, { onDelete: 'set null' }),
}, t => [
  index('portal_wish_status_idx').on(t.status, t.createdAt),
  index('portal_wish_member_idx').on(t.memberId),
  uniqueIndex('portal_wish_kind_seq_uq').on(t.kind, t.seq),
  index('portal_wish_flag_idx').on(t.flag),
])

/** Verlauf: Kommentare (an die Person oder intern) und Ereignisse (Stand, Art, Dateien …) */
export const portalWishEntry = mysqlTable('portal_wish_entry', {
  id: pk(),
  wishId: fk().notNull().references(() => portalWish.id, { onDelete: 'cascade' }),
  authorId: fk().references(() => member.id, { onDelete: 'set null' }),
  type: mysqlEnum(['comment', 'event']).notNull(),
  /** Nur Superuser sehen den Eintrag */
  internal: flag(),
  body: text().notNull(),
  createdAt: createdAt(),
}, t => [index('portal_wish_entry_wish_idx').on(t.wishId, t.createdAt)])

/** Zuständige (nur Superuser), beliebig viele je Ticket */
export const portalWishAssignee = mysqlTable('portal_wish_assignee', {
  wishId: fk().notNull().references(() => portalWish.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
}, t => [primaryKey({ columns: [t.wishId, t.memberId] }), index('portal_wish_assignee_member_idx').on(t.memberId)])

/** Verknüpfte Pull Requests (Nummer im Portal-Repo) */
export const portalWishPull = mysqlTable('portal_wish_pull', {
  wishId: fk().notNull().references(() => portalWish.id, { onDelete: 'cascade' }),
  number: int({ unsigned: true }).notNull(),
}, t => [primaryKey({ columns: [t.wishId, t.number] })])

/**
 * Dateien am Ticket. Hochgeladen wird vorab (staged, ohne Ticket oder noch nicht bestätigt); erst das Absenden,
 * Antworten oder Speichern hängt sie an. Nicht bestätigte Dateien räumt ein Job nach einem Tag weg.
 */
export const portalWishFile = mysqlTable('portal_wish_file', {
  id: pk(),
  wishId: fk().references(() => portalWish.id, { onDelete: 'cascade' }),
  uploaderId: fk().references(() => member.id, { onDelete: 'set null' }),
  name: varchar({ length: 160 }).notNull(),
  mime: varchar({ length: 64 }).notNull(),
  bytes: int({ unsigned: true }).notNull(),
  /** Nur Superuser sehen die Datei */
  internal: flag(),
  staged: flag(),
  data: mediumblob().notNull(),
  createdAt: createdAt(),
}, t => [
  index('portal_wish_file_wish_idx').on(t.wishId),
  index('portal_wish_file_staged_idx').on(t.staged, t.createdAt),
])

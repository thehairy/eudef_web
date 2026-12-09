import { index, int, json, mysqlEnum, mysqlTable, primaryKey, smallint, text, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, day, fk, flag, hexColor, instant, pk } from './_columns.ts'
import { member } from './member.ts'
import { upload } from './upload.ts'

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

/** Epics: Sammeltickets für größere Vorhaben, eigene Nummer EPC-n (keine vierte Art im Formular) */
export const portalEpic = mysqlTable('portal_epic', {
  id: pk(),
  seq: int({ unsigned: true }).notNull(),
  title: varchar({ length: 120 }).notNull(),
  color: hexColor().notNull(),
  body: text(),
  closedAt: instant(),
  createdAt: createdAt(),
}, t => [uniqueIndex('portal_epic_seq_uq').on(t.seq)])

/**
 * Releases = Deploys: „Nächster Deploy“ (state next, genau einer), geplante (planned) und live gegangene (live). Geht
 * ein Ticket automatisch live, landet es im Release des Deploys, der es live gebracht hat.
 */
export const PORTAL_RELEASE_STATES = ['next', 'planned', 'live'] as const
export const portalRelease = mysqlTable('portal_release', {
  id: pk(),
  name: varchar({ length: 80 }).notNull(),
  note: varchar({ length: 200 }),
  state: mysqlEnum(PORTAL_RELEASE_STATES).notNull(),
  /** geplant bis (Kalendertag) */
  plannedFor: day(),
  liveAt: instant(),
  /** Commit des Deploys (deploy_run.sha), der es live gebracht hat */
  sha: varchar({ length: 40 }),
  createdAt: createdAt(),
}, t => [index('portal_release_state_idx').on(t.state, t.liveAt), uniqueIndex('portal_release_sha_uq').on(t.sha)])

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
  /**
   * Spalte im Board (Stage aus der Ticket-Konfiguration, z. B. „test“ = Im Test). `status` bleibt der Grundstand, den
   * die Person sieht; NULL oder eine nicht (mehr) passende Stage = die eingebaute Spalte des Grundstands.
   */
  stage: varchar({ length: 32 }),
  /** Komponente (Kennung aus der Konfiguration) */
  component: varchar({ length: 32 }),
  labels: json().$type<string[]>(),
  /** Werte eigener Felder: Kennung des Felds → Wert */
  fields: json().$type<Record<string, string | number | boolean | string[]>>(),
  /** Checkliste (Unteraufgaben und Preset-Punkte), Form: TicketCheckItem in @eudef/domain */
  checklist: json().$type<{ id: string, t: string, d: boolean, req: boolean, after: boolean, link: string, preset: string }[]>(),
  epicId: fk().references(() => portalEpic.id, { onDelete: 'set null' }),
  releaseId: fk().references(() => portalRelease.id, { onDelete: 'set null' }),
  /** fällig am (Kalendertag) */
  dueOn: day(),
  /** Erinnerung „morgen fällig“ verschickt (für diesen Termin) */
  dueNotifiedAt: instant(),
  /** Schätzung (Story Points) */
  points: smallint({ unsigned: true }),
  /** Reihenfolge im Backlog (kleiner = wichtiger) */
  backlogRank: int().notNull().default(0),
  /** Erinnerung an die Person wegen unbeantworteter Rückfrage verschickt (1 = Person, 2 = auch Zuständige) */
  reminderStep: smallint({ unsigned: true }).notNull().default(0),
  /**
   * Seit wann das Ticket in seiner Spalte (Stage) steht. Grundlage für Fristen im Workflow, z. B. „Rückfrage seit
   * 7 Tagen unbeantwortet“. NULL bei Altbestand: dann gilt statusChangedAt bzw. createdAt.
   */
  stageChangedAt: instant(),
  createdAt: createdAt(),
  statusChangedAt: instant(),
  statusChangedById: fk().references(() => member.id, { onDelete: 'set null' }),
}, t => [
  index('portal_wish_status_idx').on(t.status, t.createdAt),
  index('portal_wish_member_idx').on(t.memberId),
  uniqueIndex('portal_wish_kind_seq_uq').on(t.kind, t.seq),
  index('portal_wish_flag_idx').on(t.flag),
  index('portal_wish_epic_idx').on(t.epicId),
  index('portal_wish_release_idx').on(t.releaseId),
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
  /** Zuletzt bearbeitet (nur Kommentare, nur vom Verfasser); null = nie */
  editedAt: instant(),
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
  uploadId: fk().notNull().references(() => upload.id),
  /** Nur Superuser sehen die Datei */
  internal: flag(),
  staged: flag(),
  createdAt: createdAt(),
}, t => [
  index('portal_wish_file_wish_idx').on(t.wishId),
  index('portal_wish_file_staged_idx').on(t.staged, t.createdAt),
])

/** Beobachter (Superuser): Glocke bei Änderungen am Ticket */
export const portalWishWatcher = mysqlTable('portal_wish_watcher', {
  wishId: fk().notNull().references(() => portalWish.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
}, t => [primaryKey({ columns: [t.wishId, t.memberId] }), index('portal_wish_watcher_member_idx').on(t.memberId)])

/** Verknüpfungen zwischen Tickets: from blockiert / hängt zusammen mit / ist Duplikat von to */
export const portalWishLink = mysqlTable('portal_wish_link', {
  fromId: fk().notNull().references(() => portalWish.id, { onDelete: 'cascade' }),
  toId: fk().notNull().references(() => portalWish.id, { onDelete: 'cascade' }),
  type: mysqlEnum(['blocks', 'relates', 'duplicates']).notNull(),
  createdAt: createdAt(),
}, t => [primaryKey({ columns: [t.fromId, t.toId] }), index('portal_wish_link_to_idx').on(t.toId)])

import { index, mysqlEnum, mysqlTable, primaryKey, smallint, text, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, day, fk, flag, hours, instant, name, pk, sortOrder, unlockLevel } from './_columns.ts'
import { member } from './member.ts'
import { area, role, unlockRule } from './role.ts'

/* Ausbildungscenter (06.2): Meilensteine je Bereich, von Hand gepflegt und im Profil abgehakt. */

/** Meilenstein eines Bereichs, z. B. „Abschluss Stufe II“ in der Kern-Infanterie. Reihenfolge = `sort`. */
export const milestone = mysqlTable('milestone', {
  id: pk(),
  areaId: fk().notNull().references(() => area.id, { onDelete: 'cascade' }),
  name: name(128).notNull(),
  description: text(),
  sort: sortOrder(),
  /**
   * Abgeschlossen durch den Skilltree (LMS): Projekt + Abzeichen oder Skill. Gesetzt → der Job `skilltree:milestones`
   * hakt den Meilenstein ab, sobald das verknüpfte Konto ihn im LMS erreicht hat; von Hand nicht mehr änderbar.
   */
  lmsProjectId: varchar({ length: 128 }),
  lmsKind: mysqlEnum(['badge', 'skill']),
  lmsRef: varchar({ length: 128 }),
  /** Name im LMS zum Anzeigen (Stand beim Zuordnen) */
  lmsName: varchar({ length: 256 }),
  createdAt: createdAt(),
}, t => [index('milestone_area_idx').on(t.areaId)])

/** Erreichter Meilenstein eines Mitglieds: wann, von wem abgehakt, Bemerkung */
export const memberMilestone = mysqlTable('member_milestone', {
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  milestoneId: fk().notNull().references(() => milestone.id, { onDelete: 'cascade' }),
  achievedOn: day().notNull(),
  byId: fk().references(() => member.id, { onDelete: 'set null' }),
  note: varchar({ length: 512 }).notNull().default(''),
  createdAt: createdAt(),
}, t => [primaryKey({ columns: [t.memberId, t.milestoneId] }), index('member_milestone_milestone_idx').on(t.milestoneId)])

export const RULE_CONDITION_KINDS = ['role_hours', 'area_operation', 'area_training', 'milestone', 'role_events'] as const

/**
 * Zusätzliche Bedingung einer bedingten Freigabe (Ausbildungscenter):
 * Stunden in einer Rolle (`roleId`, `hours`), Einsatz- bzw. Ausbildungszeit in einem Bereich (`areaId`, `hours`) oder
 * ein Meilenstein (`milestoneId`) oder eine Anzahl Einsätze in einer Rolle (`role_events`: `roleId`, Anzahl in `hours`). Verknüpft per UND, mit `orBefore` per ODER. Regeln mit solchen Bedingungen werden
 * einmalig vergeben (unlock_grant).
 */
export const unlockRuleCondition = mysqlTable('unlock_rule_condition', {
  id: pk(),
  ruleId: fk().notNull().references(() => unlockRule.id, { onDelete: 'cascade' }),
  kind: mysqlEnum(RULE_CONDITION_KINDS).notNull(),
  /* Kein Cascade: fiele eine Bedingung still weg, würde die Regel lockerer. Löschen prüft die App vorher. */
  roleId: fk().references(() => role.id),
  areaId: fk().references(() => area.id),
  milestoneId: fk().references(() => milestone.id),
  hours: hours(),
  /** Verknüpfung mit der vorigen Bedingung: ODER statt UND (UND bindet stärker: A und B oder C = (A und B) oder C) */
  orBefore: flag(),
  sort: sortOrder(),
}, t => [index('unlock_rule_condition_rule_idx').on(t.ruleId)])

/**
 * Vom Ausbildungscenter vergebene Freigabe: höchste Stufe, die das Portal einem Mitglied für eine Rolle schon einmal
 * eingetragen hat. Verhindert, dass eine später von Hand gesenkte Freigabe beim nächsten Abgleich wiederkommt.
 */
export const unlockGrant = mysqlTable('unlock_grant', {
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  roleId: fk().notNull().references(() => role.id, { onDelete: 'cascade' }),
  level: unlockLevel().notNull(),
  at: instant().notNull(),
}, t => [primaryKey({ columns: [t.memberId, t.roleId] })])

/**
 * Verknüpfung Portal-Mitglied ↔ Konto im Skilltree (LMS, lms.eudef.eu). Das Mitglied fragt mit seinem
 * Skilltree-Benutzernamen an (`confirmedAt` NULL), jemand mit „Meilensteine vergeben“ bestätigt. Erst dann holt das
 * Portal mit dem Client-Secret des Projekts ein Token für diesen Benutzer und zeigt den Fortschritt im Profil.
 */
export const skilltreeLink = mysqlTable('skilltree_link', {
  memberId: fk().primaryKey().references(() => member.id, { onDelete: 'cascade' }),
  /** Benutzername im Skilltree (proxy_user); je Konto nur ein Mitglied */
  username: varchar({ length: 128 }).notNull(),
  requestedAt: createdAt(),
  confirmedAt: instant(),
  confirmedById: fk().references(() => member.id, { onDelete: 'set null' }),
}, t => [uniqueIndex('skilltree_link_username_uq').on(t.username)])

/**
 * Skilltree Phase 4: Skilltree-Meldung eines Bereichs. Das Portal meldet den LMS-Skill (Projekt + Skill-ID) einmal je
 * Mitglied mit bestätigter Verknüpfung, sobald die Bedingungen erfüllt sind (Job `skilltree:reports`). Wer die
 * Bedingungen beim Anlegen bzw. Ändern schon erfüllt, wird als Altbestand vermerkt und nicht gemeldet
 * (Entscheidung thehairy 07.12.2026: nur ab jetzt).
 */
export const skilltreeReport = mysqlTable('skilltree_report', {
  id: pk(),
  areaId: fk().notNull().references(() => area.id, { onDelete: 'cascade' }),
  lmsProjectId: varchar({ length: 128 }).notNull(),
  lmsSkillId: varchar({ length: 128 }).notNull(),
  /** Name im LMS zum Anzeigen (Stand beim Zuordnen) */
  lmsName: varchar({ length: 256 }).notNull().default(''),
  sort: sortOrder(),
  createdAt: createdAt(),
}, t => [index('skilltree_report_area_idx').on(t.areaId)])

/** Bedingung einer Skilltree-Meldung; Aufbau wie `unlock_rule_condition` (Anzahl Einsätze steht in `hours`) */
export const skilltreeReportCondition = mysqlTable('skilltree_report_condition', {
  id: pk(),
  reportId: fk().notNull().references(() => skilltreeReport.id, { onDelete: 'cascade' }),
  kind: mysqlEnum(RULE_CONDITION_KINDS).notNull(),
  /* Kein Cascade (wie bei den Regeln): Löschen von Rolle/Bereich/Meilenstein entfernt die ganze Meldung */
  roleId: fk().references(() => role.id),
  areaId: fk().references(() => area.id),
  milestoneId: fk().references(() => milestone.id),
  hours: hours(),
  orBefore: flag(),
  sort: sortOrder(),
}, t => [index('skilltree_report_condition_report_idx').on(t.reportId)])

export const SKILLTREE_SENT_STATUS = ['baseline', 'ok', 'approval', 'error'] as const

/**
 * Stand einer Skilltree-Meldung je Mitglied: `baseline` = Altbestand (nicht gemeldet), `ok` = angerechnet bzw. vom
 * LMS angenommen, `approval` = wartet im LMS auf Genehmigung, `error` = fehlgeschlagen, neuer Versuch ab `nextTryAt`.
 */
export const skilltreeReportSent = mysqlTable('skilltree_report_sent', {
  reportId: fk().notNull().references(() => skilltreeReport.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  status: mysqlEnum(SKILLTREE_SENT_STATUS).notNull(),
  at: instant().notNull(),
  detail: varchar({ length: 512 }).notNull().default(''),
  tries: smallint({ unsigned: true }).notNull().default(0),
  nextTryAt: instant(),
}, t => [primaryKey({ columns: [t.reportId, t.memberId] }), index('skilltree_report_sent_member_idx').on(t.memberId)])

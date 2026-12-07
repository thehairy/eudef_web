import { index, mysqlEnum, mysqlTable, primaryKey, text, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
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

export const RULE_CONDITION_KINDS = ['role_hours', 'area_operation', 'area_training', 'milestone'] as const

/**
 * Zusätzliche Bedingung einer bedingten Freigabe (Ausbildungscenter):
 * Stunden in einer Rolle (`roleId`, `hours`), Einsatz- bzw. Ausbildungszeit in einem Bereich (`areaId`, `hours`) oder
 * ein Meilenstein (`milestoneId`). Verknüpft per UND, mit `orBefore` per ODER. Regeln mit solchen Bedingungen werden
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

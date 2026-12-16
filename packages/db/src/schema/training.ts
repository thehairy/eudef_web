import { index, mysqlEnum, mysqlTable, primaryKey, smallint, text, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, day, fk, flag, hours, instant, name, pk, sortOrder, unlockLevel } from './_columns.ts'
import { member } from './member.ts'
import { mission } from './mission.ts'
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

export const RULE_CONDITION_KINDS = ['role_hours', 'area_operation', 'area_training', 'milestone', 'role_events', 'area_events', 'lms', 'role_unlock'] as const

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
  /**
   * `lms` (WUN-52): Skill oder Abzeichen im Skilltree abgeschlossen, ohne Meilenstein dazwischen. Projekt + Art + ID im
   * LMS, Name zum Anzeigen (Stand beim Anlegen). Erreicht wird es über `member_lms_achievement`.
   */
  lmsProjectId: varchar({ length: 128 }),
  lmsKind: mysqlEnum(['badge', 'skill']),
  lmsRef: varchar({ length: 128 }),
  lmsName: varchar({ length: 256 }),
  /**
   * `role_unlock` (BUG-27): Rolle `roleId` hat wirksam eine dieser Stufen („X,1“; `-` = ohne Freigabe, zählt auch für
   * Verboten). Live über die Freigaben geprüft, nicht über den Ausbildungsstand.
   */
  levels: varchar({ length: 16 }),
  /** Verknüpfung mit der vorigen Bedingung: ODER statt UND (UND bindet stärker: A und B oder C = (A und B) oder C) */
  orBefore: flag(),
  sort: sortOrder(),
}, t => [index('unlock_rule_condition_rule_idx').on(t.ruleId)])

/**
 * Im Skilltree erreichte Skills/Abzeichen, die eine bedingte Freigabe direkt abfragt (WUN-52). Der Job
 * `skilltree:milestones` trägt sie ein, sobald das verknüpfte Konto sie im LMS erreicht hat; bleibt danach stehen
 * (wie ein Meilenstein), auch wenn das LMS es zurücknimmt.
 */
export const memberLmsAchievement = mysqlTable('member_lms_achievement', {
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  lmsProjectId: varchar({ length: 128 }).notNull(),
  lmsKind: mysqlEnum(['badge', 'skill']).notNull(),
  lmsRef: varchar({ length: 128 }).notNull(),
  achievedOn: day().notNull(),
  createdAt: createdAt(),
}, t => [primaryKey({ name: 'member_lms_achievement_pk', columns: [t.memberId, t.lmsProjectId, t.lmsKind, t.lmsRef] })])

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
 * Mitglied mit bestätigter Verknüpfung, sobald die Bedingungen erfüllt sind (Job `skilltree:reports`), auch wer sie
 * beim Anlegen schon erfüllt (Entscheidung thehairy 07.12.2026).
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

export const SKILLTREE_SENT_STATUS = ['ok', 'approval', 'error'] as const

/**
 * Stand einer Skilltree-Meldung je Mitglied: `ok` = angerechnet bzw. vom LMS angenommen, `approval` = wartet im LMS auf Genehmigung, `error` = fehlgeschlagen, neuer Versuch ab `nextTryAt`.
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

/**
 * Skilltree Phase 4: LMS-Skills einer Ausbildungsmission. Der Ausbilder (Recht „Meilensteine vergeben“) hakt nach dem
 * AAR je Teilnehmer „bestanden“ ab; das Portal meldet den Skill dann mit dem Missionsdatum (Wunsch thehairy 07.12.2026).
 * Hängt an der Mission, nicht an `mission_training`: das wird beim Bearbeiten neu geschrieben.
 */
export const missionSkill = mysqlTable('mission_skill', {
  id: pk(),
  missionId: fk().notNull().references(() => mission.id, { onDelete: 'cascade' }),
  lmsProjectId: varchar({ length: 128 }).notNull(),
  lmsSkillId: varchar({ length: 128 }).notNull(),
  /** Name im LMS zum Anzeigen (Stand beim Zuordnen) */
  lmsName: varchar({ length: 256 }).notNull().default(''),
  sort: sortOrder(),
}, t => [uniqueIndex('mission_skill_uq').on(t.missionId, t.lmsProjectId, t.lmsSkillId)])

export const MISSION_PASS_STATUS = ['pending', 'ok', 'approval', 'error'] as const

/**
 * „Bestanden“ je Skill und Teilnehmer. `pending` = noch nicht gemeldet (z. B. ohne bestätigte Verknüpfung), sonst wie
 * `skilltree_report_sent`. Zurücknehmen geht nur, solange nichts ans LMS gegangen ist.
 */
export const missionSkillPass = mysqlTable('mission_skill_pass', {
  skillId: fk().notNull().references(() => missionSkill.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  byId: fk().references(() => member.id, { onDelete: 'set null' }),
  passedAt: instant().notNull(),
  status: mysqlEnum(MISSION_PASS_STATUS).notNull().default('pending'),
  detail: varchar({ length: 512 }).notNull().default(''),
  tries: smallint({ unsigned: true }).notNull().default(0),
  nextTryAt: instant(),
  reportedAt: instant(),
}, t => [primaryKey({ columns: [t.skillId, t.memberId] }), index('mission_skill_pass_member_idx').on(t.memberId)])

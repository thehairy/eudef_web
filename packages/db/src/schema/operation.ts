import { sql } from 'drizzle-orm'
import { check, index, int, json, mysqlEnum, mysqlTable, primaryKey, text, tinyint, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, day, eventType, factor, flag, fk, hours, instant, name, pk, sortOrder, unlockLevel } from './_columns.ts'
import { member } from './member.ts'
import { ABORT_HOURS, mission, SIGNUP_STATUS } from './mission.ts'
import { rank } from './organisation.ts'
import { area, role } from './role.ts'

/*
 * Vergangene Einsätze, AAR, Teilnahme und Stunden. Summen je Bereich werden immer berechnet, nie gespeichert.
 * Personenbezüge sind nullable: Ehemalige (nicht importiert) und gelöschte Mitglieder stehen nur mit display_name.
 */

/** Einsatz in der Historie (Demo `history`, Sheets „OPs 24“) */
export const operation = mysqlTable('operation', {
  id: pk(),
  eventNo: int().unique(),
  missionId: fk().unique().references(() => mission.id, { onDelete: 'set null' }),
  type: eventType().notNull(),
  title: name(255).notNull(),
  date: day().notNull(),
  startsAt: instant(),
  endsAt: instant(),
  mapName: varchar({ length: 128 }).notNull().default(''),
  /** Gutschrift in Stunden (Missionszeit × Faktor) */
  creditHours: hours().notNull().default(0),
  /** Tatsächliche Dauer in Stunden; Grundlage der Ø Missionsdauer */
  durationHours: hours(),
  /** Offduty gewertet („Offduty-Zeiten werten“) */
  offDutyCounted: flag(),
  /** Missionsbauer; Name, wenn kein Mitglied zugeordnet werden kann (Import) */
  builderId: fk().references(() => member.id, { onDelete: 'set null' }),
  builderName: varchar({ length: 64 }).notNull().default(''),
  createdAt: createdAt(),
}, t => [index('operation_date_idx').on(t.date)])

/**
 * Rückmeldungen zu einem vergangenen Einsatz (Wochenblätter „Operationen 24-26“, Teilnahmeübersicht).
 * Für Missionen aus dem Portal stehen sie in `signup`; beim Abschluss bleiben sie dort.
 */
export const operationSignup = mysqlTable('operation_signup', {
  id: pk(),
  operationId: fk().notNull().references(() => operation.id, { onDelete: 'cascade' }),
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  displayName: varchar({ length: 64 }).notNull().default(''),
  status: mysqlEnum(SIGNUP_STATUS).notNull(),
  comment: varchar({ length: 512 }).notNull().default(''),
}, t => [
  uniqueIndex('operation_signup_operation_member_uq').on(t.operationId, t.memberId),
  index('operation_signup_member_idx').on(t.memberId),
])

/** Zeus eines Einsatzes, Position 1 = Hauptzeus */
export const operationZeus = mysqlTable('operation_zeus', {
  operationId: fk().notNull().references(() => operation.id, { onDelete: 'cascade' }),
  position: tinyint({ unsigned: true }).notNull(),
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  displayName: varchar({ length: 64 }).notNull().default(''),
}, t => [primaryKey({ columns: [t.operationId, t.position] }), index('operation_zeus_member_idx').on(t.memberId)])

export const AAR_RESULTS = ['fulfilled', 'partial', 'failed'] as const

/** After Action Report (Demo `past`); Entwurf bis zum Abschluss */
export const aar = mysqlTable('aar', {
  id: pk(),
  operationId: fk().notNull().unique().references(() => operation.id, { onDelete: 'cascade' }),
  status: mysqlEnum(['draft', 'final']).notNull().default('draft'),
  /** Ergebnis: erfüllt, teilweise erfüllt, nicht erfüllt (leer = nicht angegeben, z. B. Import) */
  result: mysqlEnum(AAR_RESULTS),
  summary: text(),
  /** Einsatzzeit-Gutschrift: Beginn, Ende, Faktor (über 0 bis 5, Standard 1) */
  creditStart: instant(),
  creditEnd: instant(),
  creditFactor: factor().notNull().default(1),
  /** Hinweise wie „Doppelte Missionszeit als Belohnung“ */
  notes: json().$type<string[]>(),
  /** Manöver und Ausbildungen: zusätzliche Ausbildungszeit je Bereich für alle Teilnehmer */
  extraTraining: json().$type<{ areaId: number, hours: number }[]>(),
  offDutyCount: int(),
  /** Pflicht-Feedback (Demo `fbReq`) */
  feedbackRequired: flag(),
  /** Zusatzblock im Feedbackbogen (Story, Hintergrund, Einsatzziele), eingeschaltet von dem, der den AAR schreibt */
  extraFeedback: flag(),
  /** Mission abgebrochen: Stundenregel (leer = nicht abgebrochen) und Grund */
  abortHours: mysqlEnum(ABORT_HOURS),
  abortReason: varchar({ length: 512 }).notNull().default(''),
  authorId: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  finalizedAt: instant(),
  /**
   * WUN-47: Faktor ≠ 1 ohne „Alle Missionen verwalten“ braucht eine Genehmigung. Bis dahin zählt Faktor 1;
   * `factorRequest` ist der beantragte Faktor, `factorStatus` leer = keine Genehmigung nötig.
   */
  factorRequest: factor(),
  factorStatus: mysqlEnum(['pending', 'approved', 'rejected']),
  factorDecidedById: fk().references(() => member.id, { onDelete: 'set null' }),
  factorDecidedAt: instant(),
  factorDecisionReason: varchar({ length: 512 }).notNull().default(''),
}, t => [check('aar_credit_factor_chk', sql`${t.creditFactor} > 0 AND ${t.creditFactor} <= 5`)])

/** Verlauf: Zeitleiste mit Uhrzeit und Ereignis */
export const aarTimeline = mysqlTable('aar_timeline', {
  id: pk(),
  aarId: fk().notNull().references(() => aar.id, { onDelete: 'cascade' }),
  time: varchar({ length: 5 }).notNull(),
  text: varchar({ length: 512 }).notNull(),
  sort: sortOrder(),
})

/** Archivierte Besetzung (Demo `past[].plan`), wie die Slotliste zum Missionsende aussah */
export const aarSlot = mysqlTable('aar_slot', {
  id: pk(),
  aarId: fk().notNull().references(() => aar.id, { onDelete: 'cascade' }),
  groupName: name().notNull(),
  groupSide: varchar({ length: 16 }).notNull().default(''),
  groupSort: sortOrder(),
  squadKey: varchar({ length: 8 }).notNull().default(''),
  roleId: fk().references(() => role.id, { onDelete: 'set null' }),
  roleName: name(64).notNull(),
  areaId: fk().references(() => area.id, { onDelete: 'set null' }),
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  /** Anzeige, wenn kein Mitglied: „>21 Spieler“, „Ehemaliges Mitglied“, „Gelöschtes Mitglied #3“ */
  displayName: varchar({ length: 64 }).notNull().default(''),
  /** Freigabe beim Slotten */
  unlockLevel: unlockLevel(),
  /** Nicht erschienen */
  noShow: flag(),
  /**
   * Nur für Slots ohne Mitglied (Ehemalige aus den Altdaten): entschuldigt (E) oder unentschuldigt (U), leer = unbekannt.
   * Für Mitglieder steht das Fehlen allein in `absence`; hier bleibt es dann leer.
   */
  absence: mysqlEnum(['excused', 'unexcused']),
  /** Nachgeslottet: nach / um / neu */
  change: mysqlEnum(['after', 'at', 'new']),
  /** Ursprünglicher Inhaber bei Nachslotten in einen fremden Slot */
  fromDisplayName: varchar({ length: 64 }).notNull().default(''),
  buddyTeam: tinyint({ unsigned: true }),
  sort: sortOrder(),
}, t => [index('aar_slot_aar_idx').on(t.aarId)])

/** Teilnahme eines Mitglieds an einem Einsatz (Demo `mem[].ops`) */
export const participation = mysqlTable('participation', {
  id: pk(),
  operationId: fk().notNull().references(() => operation.id, { onDelete: 'cascade' }),
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  displayName: varchar({ length: 64 }).notNull().default(''),
  roleId: fk().references(() => role.id, { onDelete: 'set null' }),
  roleName: name(64).notNull(),
  areaId: fk().notNull().references(() => area.id),
  /** Abweichende Stunden; NULL = Gutschrift des Einsatzes */
  creditHours: hours(),
  /** Kommen und Gehen (leer = ab Beginn bzw. bis Ende) */
  arrivedAt: instant(),
  leftAt: instant(),
  partial: flag(),
}, t => [
  uniqueIndex('participation_operation_member_uq').on(t.operationId, t.memberId),
  index('participation_member_idx').on(t.memberId),
])

export const TRAINING_KINDS = ['training', 'trainer', 'extra'] as const

/**
 * Ausbildungszeit-Buchung (Demo `train`). `kind`: Ausbildung (Teilnehmer), Ausbilder-Anteil, zusätzliche
 * Ausbildungszeit aus Manöver bzw. Ausbildung. Besondere Zeiten stehen in special_time.
 */
export const trainingBooking = mysqlTable('training_booking', {
  id: pk(),
  title: name(255).notNull(),
  kind: mysqlEnum(TRAINING_KINDS).notNull().default('training'),
  areaId: fk().notNull().references(() => area.id),
  trainerId: fk().references(() => member.id, { onDelete: 'set null' }),
  trainerName: varchar({ length: 64 }).notNull().default(''),
  hours: hours().notNull(),
  date: day(),
  operationId: fk().references(() => operation.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
})

/** Wer eine Ausbildungsbuchung gutgeschrieben bekommt (Demo `mem[].tr`) */
export const trainingCredit = mysqlTable('training_credit', {
  bookingId: fk().notNull().references(() => trainingBooking.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
}, t => [primaryKey({ columns: [t.bookingId, t.memberId] }), index('training_credit_member_idx').on(t.memberId)])

/** Altstunden je Bereich aus der Mitgliederliste (STTool „Extra“), vor der Einzelerfassung */
export const legacyHours = mysqlTable('legacy_hours', {
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  areaId: fk().notNull().references(() => area.id, { onDelete: 'cascade' }),
  hours: hours().notNull(),
}, t => [primaryKey({ columns: [t.memberId, t.areaId] })])

/** Besondere Zeit: Gutschrift oder Abzug mit Grund (Demo `special`), manuell oder aus Sanktion E1/E2 */
export const specialTime = mysqlTable('special_time', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  at: createdAt(),
  kind: mysqlEnum(['operation', 'training']).notNull(),
  areaId: fk().notNull().references(() => area.id),
  /** Vorzeichenbehaftet: negativ = Abzug */
  hours: hours().notNull(),
  reason: varchar({ length: 512 }).notNull(),
  byId: fk().references(() => member.id, { onDelete: 'set null' }),
  offenseRecordId: fk(),
}, t => [index('special_time_member_idx').on(t.memberId)])

/** Änderungsprotokoll der Nachbearbeitung je Event (Demo `edits`) */
export const eventEdit = mysqlTable('event_edit', {
  id: pk(),
  operationId: fk().notNull().references(() => operation.id, { onDelete: 'cascade' }),
  at: createdAt(),
  byId: fk().references(() => member.id, { onDelete: 'set null' }),
  text: text().notNull(),
}, t => [index('event_edit_operation_idx').on(t.operationId)])

export const PROMOTION_KINDS = ['regular', 'extraordinary', 'demotion'] as const

/** Beförderungsvorschlag aus dem AAR zur Freigabe (Demo `promoReq`) */
export const promotionRequest = mysqlTable('promotion_request', {
  id: pk(),
  operationId: fk().references(() => operation.id, { onDelete: 'set null' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  fromRankId: fk().references(() => rank.id),
  toRankId: fk().notNull().references(() => rank.id),
  kind: mysqlEnum(PROMOTION_KINDS).notNull().default('regular'),
  reason: varchar({ length: 512 }).notNull().default(''),
  proposedById: fk().references(() => member.id, { onDelete: 'set null' }),
  proposedAt: createdAt(),
  status: mysqlEnum(['pending', 'approved', 'rejected']).notNull().default('pending'),
  decidedById: fk().references(() => member.id, { onDelete: 'set null' }),
  decidedAt: instant(),
  decisionReason: varchar({ length: 512 }).notNull().default(''),
}, t => [index('promotion_request_status_idx').on(t.status)])

/** Vorgemerkte Beförderung, ausgesprochen bei der nächsten Mission oder zu einem Datum (Demo `promoPlan`) */
export const promotionPlan = mysqlTable('promotion_plan', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  toRankId: fk().notNull().references(() => rank.id),
  kind: mysqlEnum(PROMOTION_KINDS).notNull().default('regular'),
  reason: varchar({ length: 512 }).notNull().default(''),
  effectiveOn: day(),
  status: mysqlEnum(['planned', 'pronounced', 'withdrawn']).notNull().default('planned'),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  pronouncedAt: instant(),
  pronouncedById: fk().references(() => member.id, { onDelete: 'set null' }),
  pronouncedOperationId: fk().references(() => operation.id, { onDelete: 'set null' }),
}, t => [index('promotion_plan_member_idx').on(t.memberId)])

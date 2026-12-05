import { index, json, mysqlEnum, mysqlTable, primaryKey, smallint, tinyint, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, day, flag, fk, instant, name, pk, sortOrder } from './_columns.ts'
import { member } from './member.ts'
import { mission } from './mission.ts'
import { operation } from './operation.ts'
import { role } from './role.ts'

/*
 * Zwei Systeme: die automatische Staffel bei unentschuldigtem Fehlen (Konfiguration in setting.sancRules,
 * Wirkung aus absence berechnet) und die Sanktionsmatrix für Vergehen.
 */

/** Ebene der Sanktionsmatrix (Demo `mxLevels`); höhere Ebene darf alles darunter */
export const sanctionLevel = mysqlTable('sanction_level', {
  id: pk(),
  key: varchar({ length: 16 }).notNull().unique(),
  name: name(64).notNull(),
  level: tinyint({ unsigned: true }).notNull(),
})

/** Strafenkatalog (Demo `mxPen`): VW, E1 … E9, Z1–Z3 mit Wirkung im Portal */
export const penalty = mysqlTable('penalty', {
  id: pk(),
  code: varchar({ length: 8 }).notNull().unique(),
  name: name(128).notNull(),
  /** Wirkung: none, hE (Abzug Einsatzzeit), hA (Abzug Ausbildung), degrade, ban, noup, expel, rlock, roles, ingame */
  effect: varchar({ length: 16 }).notNull(),
  sort: sortOrder(),
})

/** Vergehen (Demo `mxOff`) */
export const offense = mysqlTable('offense', {
  id: pk(),
  key: varchar({ length: 32 }).notNull().unique(),
  name: name(255).notNull(),
  /** Wird automatisch aus dem AAR angelegt (Fehlen bei Ausbildung bzw. Manöver) */
  autoSource: mysqlEnum(['training_absence', 'drill_absence']),
  sort: sortOrder(),
})

/** Stufe 1–3 eines Vergehens */
export const offenseStage = mysqlTable('offense_stage', {
  offenseId: fk().notNull().references(() => offense.id, { onDelete: 'cascade' }),
  stage: tinyint({ unsigned: true }).notNull(),
  /** Mindestens nötige Ebene */
  levelId: fk().notNull().references(() => sanctionLevel.id),
  minText: varchar({ length: 255 }).notNull().default(''),
  maxText: varchar({ length: 255 }).notNull().default(''),
  midText: varchar({ length: 255 }).notNull().default(''),
}, t => [primaryKey({ columns: [t.offenseId, t.stage] })])

/** Erlaubte bzw. automatische Strafen je Stufe */
export const offenseStagePenalty = mysqlTable('offense_stage_penalty', {
  offenseId: fk().notNull().references(() => offense.id, { onDelete: 'cascade' }),
  stage: tinyint({ unsigned: true }).notNull(),
  penaltyId: fk().notNull().references(() => penalty.id, { onDelete: 'cascade' }),
  automatic: flag(),
  /** Parameter der automatischen Strafe: frac (Vielfaches der Eventzeit), weeks, days */
  params: json().$type<{ frac?: number, weeks?: number, days?: number }>(),
}, t => [primaryKey({ columns: [t.offenseId, t.stage, t.penaltyId] })])

/** Verhängtes Vergehen (Demo `offRec`) */
export const offenseRecord = mysqlTable('offense_record', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  offenseId: fk().notNull().references(() => offense.id),
  stage: tinyint({ unsigned: true }).notNull(),
  at: instant().notNull(),
  byId: fk().references(() => member.id, { onDelete: 'set null' }),
  /** Verhängt von, wenn keine Person (z. B. „Import Matrix“) */
  byName: varchar({ length: 64 }).notNull().default(''),
  reason: varchar({ length: 1024 }).notNull().default(''),
  /** Automatisch aus diesem Einsatz angelegt */
  operationId: fk().references(() => operation.id, { onDelete: 'set null' }),
  /** Vergehen in dieser Mission (Zeus der Mission haben dann Ebene Zeus/Admin) */
  missionId: fk().references(() => mission.id, { onDelete: 'set null' }),
  imported: flag(),
  revokedAt: instant(),
  revokedById: fk().references(() => member.id, { onDelete: 'set null' }),
  /** Punkte vollständig abgebaut (Akteneintrag durch den Job sanctions:decay geschrieben) */
  decayedAt: instant(),
  /** Herkunft beim Import („Mitgliederliste!Matrix!B12“), NULL = im Portal angelegt */
  importRef: varchar({ length: 64 }),
}, t => [index('offense_record_member_idx').on(t.memberId, t.at), uniqueIndex('offense_record_import_ref_uq').on(t.importRef)])

/** Verhängte Strafe mit Parametern (Stunden, Tage, Events, Rang …) und dem, was sie bewirkt hat, für die Rücknahme */
export const offenseRecordPenalty = mysqlTable('offense_record_penalty', {
  recordId: fk().notNull().references(() => offenseRecord.id, { onDelete: 'cascade' }),
  penaltyId: fk().notNull().references(() => penalty.id),
  params: json().$type<Record<string, unknown>>(),
  /** Erzeugte Wirkungen (IDs von special_time, sanction_manual, rank_lock, Degradierung von/zu) */
  effects: json().$type<Record<string, unknown>>(),
}, t => [primaryKey({ columns: [t.recordId, t.penaltyId] })])

/** Sanktion mit Wirkung, manuell oder aus der Matrix (Demo `sancMan`) */
export const sanctionManual = mysqlTable('sanction_manual', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  at: createdAt(),
  byId: fk().references(() => member.id, { onDelete: 'set null' }),
  reason: varchar({ length: 1024 }).notNull().default(''),
  offenseRecordId: fk().references(() => offenseRecord.id, { onDelete: 'cascade' }),
  revokedAt: instant(),
}, t => [index('sanction_manual_member_idx').on(t.memberId)])

/**
 * Einzelne Wirkung einer Sanktion:
 * wait (Wartezeit beim Slotten: hours, days) · block (Rollensperre: days) · down (Herabstufung: days, mode)
 * ban (Event-Sperre: days oder events) · noup (Sperrung Uptiering: days oder events)
 */
export const sanctionEffect = mysqlTable('sanction_effect', {
  id: pk(),
  sanctionId: fk().notNull().references(() => sanctionManual.id, { onDelete: 'cascade' }),
  kind: mysqlEnum(['wait', 'block', 'down', 'ban', 'noup']).notNull(),
  hours: smallint({ unsigned: true }),
  days: smallint({ unsigned: true }),
  events: smallint({ unsigned: true }),
  /** Nur down: eine Stufe herab oder ganz entziehen */
  downMode: mysqlEnum(['step', 'revoke']),
})

/** Betroffene Rollen von block/down */
export const sanctionEffectRole = mysqlTable('sanction_effect_role', {
  effectId: fk().notNull().references(() => sanctionEffect.id, { onDelete: 'cascade' }),
  roleId: fk().notNull().references(() => role.id, { onDelete: 'cascade' }),
}, t => [primaryKey({ columns: [t.effectId, t.roleId] })])

/** Zurückgesetzter Fehlen-Zähler (Demo `sancReset`); lift = laufende Sanktionen mit aufgehoben */
export const sanctionReset = mysqlTable('sanction_reset', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  at: createdAt(),
  byId: fk().references(() => member.id, { onDelete: 'set null' }),
  lift: flag(),
}, t => [index('sanction_reset_member_idx').on(t.memberId)])

/** Rangsperre aus Sanktion E8 (Demo `rankLocks`) */
export const rankLock = mysqlTable('rank_lock', {
  id: pk(),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  at: createdAt(),
  until: instant().notNull(),
  /** Nur reguläre Zeit: keine Beförderung vor dem regulären Datum */
  noEarly: flag(),
  /** Stichtag der letzten Beförderung beim Verhängen */
  lastPromotionOn: day(),
  offenseRecordId: fk().references(() => offenseRecord.id, { onDelete: 'cascade' }),
  revokedAt: instant(),
}, t => [index('rank_lock_member_idx').on(t.memberId)])

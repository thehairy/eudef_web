import { type AnyMySqlColumn, index, mysqlEnum, mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, day, eventType, fk, instant, pk, updatedAt } from './_columns.ts'
import { catalogLoadout, catalogMap } from './catalog.ts'
import { member } from './member.ts'
import { mission } from './mission.ts'

/*
 * Kalender zur Missionsvorplanung (WUN-49, 02.3 Kalender). Regeln in @eudef/domain mission-calendar.ts.
 * Ein Eintrag belegt einen Zeitraum (Berliner Ortszeit, mehrere je Tag ohne Überschneidung). Aus einem genehmigten
 * Eintrag entsteht im Assistenten eine Mission (missionId); ab dann zeigt der Kalender Datum, Zeit und Titel der Mission.
 * Verschieben oder Tauschen eines genehmigten Eintrags ohne „Missionsvorplanung“ ist ein Änderungsantrag (change*).
 */

export const MISSION_PLAN_STATUS = ['pending', 'approved', 'rejected', 'cancelled'] as const
export const MISSION_PLAN_CHANGE = ['move', 'swap'] as const

export const missionPlan = mysqlTable('mission_plan', {
  id: pk(),
  day: day().notNull(),
  /** „19:00“; Ende ≤ Beginn = Ende am nächsten Tag */
  startTime: varchar({ length: 5 }).notNull().default('19:00'),
  endTime: varchar({ length: 5 }).notNull().default('23:00'),
  type: eventType().notNull(),
  title: varchar({ length: 128 }).notNull(),
  /** Hauptzeus = Missionsverantwortlicher (thehairy 13.12.2026) */
  mainZeusId: fk().references(() => member.id, { onDelete: 'set null' }),
  builderId: fk().references(() => member.id, { onDelete: 'set null' }),
  mapId: fk().references(() => catalogMap.id, { onDelete: 'set null' }),
  /** Karte als Freitext, wenn sie nicht im Katalog steht */
  mapName: varchar({ length: 128 }).notNull().default(''),
  loadoutId: fk().references(() => catalogLoadout.id, { onDelete: 'set null' }),
  comment: varchar({ length: 1000 }).notNull().default(''),
  status: mysqlEnum(MISSION_PLAN_STATUS).notNull().default('pending'),
  /** Grund der Ablehnung bzw. Absage */
  statusNote: varchar({ length: 500 }).notNull().default(''),
  decidedById: fk().references(() => member.id, { onDelete: 'set null' }),
  decidedAt: instant(),
  /** Die Mission, die aus dem Eintrag entstanden ist */
  missionId: fk().references(() => mission.id, { onDelete: 'set null' }),
  /** Beantragte Änderung eines genehmigten Eintrags: Verschieben (changeDay/-Start/-End) oder Tauschen (changeSwapId) */
  changeKind: mysqlEnum(MISSION_PLAN_CHANGE),
  changeDay: day(),
  changeStart: varchar({ length: 5 }),
  changeEnd: varchar({ length: 5 }),
  changeSwapId: fk().references((): AnyMySqlColumn => missionPlan.id, { onDelete: 'set null' }),
  changeById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  index('mission_plan_day_idx').on(t.day),
  uniqueIndex('mission_plan_mission_uq').on(t.missionId),
  index('mission_plan_zeus_idx').on(t.mainZeusId),
])

/** Verlauf eines Eintrags (eingetragen, genehmigt, verschoben …) */
export const missionPlanLog = mysqlTable('mission_plan_log', {
  id: pk(),
  planId: fk().notNull().references(() => missionPlan.id, { onDelete: 'cascade' }),
  actorId: fk().references(() => member.id, { onDelete: 'set null' }),
  text: varchar({ length: 300 }).notNull(),
  at: createdAt(),
}, t => [index('mission_plan_log_plan_idx').on(t.planId, t.at)])

/** Sperrtag: an diesem Tag kann niemand eine Mission vorplanen (nur Vorplanung legt an) */
export const missionPlanBlock = mysqlTable('mission_plan_block', {
  id: pk(),
  day: day().notNull(),
  label: varchar({ length: 64 }).notNull(),
  note: varchar({ length: 256 }).notNull().default(''),
  createdById: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
}, t => [uniqueIndex('mission_plan_block_day_uq').on(t.day)])

import { sql } from 'drizzle-orm'
import { check, index, json, mysqlEnum, mysqlTable, smallint, text, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, fk, flag, instant, pk } from './_columns.ts'
import { member } from './member.ts'
import { career, orgUnit, post, rank } from './organisation.ts'

/* Betrieb und Sync: Audit, Outbox für den Worker, Rollen-Zuordnung für Discord und TeamSpeak. */

/** Wer hat was geändert – für alle Verwaltungsaktionen */
export const auditLog = mysqlTable('audit_log', {
  id: pk(),
  at: createdAt(),
  actorId: fk().references(() => member.id, { onDelete: 'set null' }),
  /** z. B. 'member.rank.change', 'mission.approve' */
  action: varchar({ length: 64 }).notNull(),
  entity: varchar({ length: 32 }).notNull(),
  entityId: varchar({ length: 64 }),
  data: json().$type<Record<string, unknown>>(),
}, t => [index('audit_log_entity_idx').on(t.entity, t.entityId), index('audit_log_at_idx').on(t.at)])

/**
 * Aufträge an den Worker (Discord-Ankündigung, DM, Rollen-Sync, TS-Sync, Zufallsverteilung …).
 * Die Website schreibt, der Worker arbeitet ab. Fällt Discord aus, geht nichts verloren.
 */
export const outbox = mysqlTable('outbox', {
  id: pk(),
  kind: varchar({ length: 64 }).notNull(),
  payload: json().$type<Record<string, unknown>>().notNull(),
  status: mysqlEnum(['pending', 'processing', 'done', 'failed']).notNull().default('pending'),
  attempts: smallint({ unsigned: true }).notNull().default(0),
  lastError: text(),
  runAfter: createdAt(),
  createdAt: createdAt(),
  processedAt: instant(),
}, t => [index('outbox_pending_idx').on(t.status, t.runAfter)])

/** Rang, Laufbahn, Dienstposten oder OE → Discord-Rolle bzw. TeamSpeak-Servergruppe */
export const roleMapping = mysqlTable('role_mapping', {
  id: pk(),
  target: mysqlEnum(['discord', 'teamspeak']).notNull(),
  externalId: varchar({ length: 64 }).notNull(),
  /* Ohne ON DELETE-Aktion wegen des CHECK (siehe permission_grant). */
  rankId: fk().references(() => rank.id),
  careerId: fk().references(() => career.id),
  postId: fk().references(() => post.id),
  orgUnitId: fk().references(() => orgUnit.id),
  /** Mitglieder-Rolle (Freischaltung) ohne weitere Bedingung */
  isMemberRole: flag(),
}, t => [
  check('role_mapping_source_chk', sql`(${t.rankId} IS NOT NULL) + (${t.careerId} IS NOT NULL) + (${t.postId} IS NOT NULL) + (${t.orgUnitId} IS NOT NULL) + ${t.isMemberRole} = 1`),
])

/**
 * Hintergrund-Jobs (Takt jede Minute, apps/web/server/lib/jobs.ts): letzter Lauf, letzter Erfolg und eine Sperre.
 * Liegt in der Datenbank, weil auf dem Webhosting (Passenger) Prozesse kommen und gehen und mehrere gleichzeitig laufen können.
 */
export const jobRun = mysqlTable('job_run', {
  name: varchar({ length: 64 }).primaryKey(),
  lastRunAt: instant(),
  lastOkAt: instant(),
  lastError: text(),
  /** Gesperrt bis: ein zweiter Prozess überspringt den Job, solange die Sperre gilt */
  lockedUntil: instant(),
})

import { sql } from 'drizzle-orm'
import { check, index, int, json, mysqlEnum, mysqlTable, smallint, text, varchar } from 'drizzle-orm/mysql-core'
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

/**
 * TeamSpeak-Abgleich je Client-UID: Datenbank-ID auf dem TS-Server und die Servergruppen, die der Abgleich zuletzt
 * gesetzt hat. Bewusst ohne Fremdschlüssel auf `member`: Wird eine Verknüpfung gelöscht (Trennen, Entlassung,
 * DSGVO-Löschung), bleibt die Zeile, bis der nächste Abgleich die Gruppen entzogen hat, und verschwindet dann.
 * Die Verknüpfung selbst steht in `external_identity` (provider 'teamspeak').
 */
export const tsClient = mysqlTable('ts_client', {
  uid: varchar({ length: 64 }).primaryKey(),
  /** client_database_id auf dem virtuellen Server */
  cldbid: int({ unsigned: true }).notNull(),
  /** Servergruppen-IDs, die der Abgleich gesetzt hat */
  applied: json().$type<string[]>().notNull(),
  appliedAt: instant(),
  lastError: text(),
})

/** Bestätigungscode für „TeamSpeak verknüpfen“: per Privatnachricht an den TS-Client geschickt, 10 Minuten gültig */
export const tsVerification = mysqlTable('ts_verification', {
  memberId: fk().primaryKey().references(() => member.id, { onDelete: 'cascade' }),
  uid: varchar({ length: 64 }).notNull(),
  cldbid: int({ unsigned: true }).notNull(),
  nickname: varchar({ length: 128 }).notNull(),
  /** SHA-256 des Codes */
  codeHash: varchar({ length: 64 }).notNull(),
  attempts: smallint({ unsigned: true }).notNull().default(0),
  createdAt: createdAt(),
  expiresAt: instant().notNull(),
})

/**
 * Live-Aktualisierung (@eudef/domain live.ts): ein Zähler je Bereich (`mission:<id>`, `missions`, `portal`), den jede
 * erfolgreiche Änderung über die API hochzählt. Offene Seiten fragen nur die Zähler ab und laden bei Änderung neu.
 * In der Datenbank, weil auf dem Webhosting mehrere Prozesse gleichzeitig laufen können.
 */
export const liveRev = mysqlTable('live_rev', {
  scope: varchar({ length: 64 }).primaryKey(),
  rev: int({ unsigned: true }).notNull().default(0),
  updatedAt: createdAt(),
})

/**
 * Arsenal-Abgleich (Punkteshop, Paket 1): was das Portal zuletzt je Mitglied in die Nutzertabelle der Arma-DB geschrieben
 * hat (SteamID, Rangkürzel, Rang_Zahl). Der Minutenjob arma:sync vergleicht den Soll-Stand (Steam-Verknüpfung, Rang,
 * Austritt) mit diesem Spiegel und schreibt nur Unterschiede. Bewusst ohne Fremdschlüssel auf `member`: Ist die Akte
 * gelöscht, bleibt die Zeile, bis der Abgleich die Zeilen der SteamID in der Arma-DB gelöscht hat.
 * rang_zahl -1 = Zeile fehlt in der Arma-DB (vom nächtlichen Abgleich gesetzt, wird neu geschrieben).
 */
export const armaPlayer = mysqlTable('arma_player', {
  memberId: int({ unsigned: true }).primaryKey(),
  steamId: varchar({ length: 32 }).notNull(),
  rang: varchar({ length: 16 }),
  rangZahl: smallint().notNull().default(0),
  syncedAt: instant().notNull(),
}, t => [index('arma_player_steam_idx').on(t.steamId)])

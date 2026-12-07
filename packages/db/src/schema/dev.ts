import { bigint, boolean, char, index, int, json, mysqlEnum, mysqlTable, primaryKey, text, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { createdAt, day, fk, flag, instant, pk, updatedAt } from './_columns.ts'
import { member } from './member.ts'
import { portalWish } from './wish.ts'

/*
 * Entwicklerportal (nur Superuser): was das Portal über seinen eigenen Betrieb festhält.
 * deploy_run: je ausgerolltem Stand ein Eintrag, geschrieben beim ersten Start mit diesem Stand (Commit aus der Datei
 * VERSION des Pakets). Daraus kommen „live seit“ und „bis live“ im Verlauf von 02 Deploy. Spätere Neustarts mit
 * demselben Stand (Passenger startet nach Leerlauf neu) ändern den Eintrag nicht.
 */
export const deployRun = mysqlTable('deploy_run', {
  id: pk(),
  /** Quell-Commit (SHA) des Pakets */
  sha: varchar({ length: 40 }).notNull(),
  /** Zeitpunkt des Pakets laut VERSION */
  builtAt: instant(),
  /** erster Start mit diesem Stand */
  startedAt: instant().notNull(),
  /** Dauer der Migrationen beim ersten Start (ms) */
  migrateMs: int({ unsigned: true }),
}, t => [uniqueIndex('deploy_run_sha').on(t.sha)])

/*
 * job_run_log: je Lauf eines Hintergrund-Jobs (server/lib/jobs.ts) eine Zeile, geschrieben an der einen Stelle, an der
 * alle Jobs laufen (runDueJobs), also auch „Jetzt ausführen“ und der Push-Anstoß. Daraus kommen Verlauf, Dauer und
 * „scheitert seit“ in 04 Jobs. Bleibt 7 Tage (JOB_LOG_KEEP_DAYS), der Takt löscht ältere Zeilen höchstens stündlich.
 * Der Stand je Job (Sperre, letzter Erfolg) bleibt in job_run.
 */
export const jobRunLog = mysqlTable('job_run_log', {
  id: pk(),
  /** Name wie in JOBS, z. B. 'discord:outbox' */
  job: varchar({ length: 64 }).notNull(),
  startedAt: instant().notNull(),
  durationMs: int({ unsigned: true }).notNull(),
  ok: boolean().notNull(),
  /** von Hand über „Jetzt ausführen“ */
  manual: flag(),
  /** Kurztext aus dem Rückgabewert, z. B. „2 verschickt“ (leer = nichts Brauchbares zurückgegeben) */
  result: varchar({ length: 160 }),
  /** Fehlermeldung, gekürzt */
  error: varchar({ length: 1000 }),
}, t => [index('job_run_log_job').on(t.job, t.startedAt), index('job_run_log_started').on(t.startedAt)])

/*
 * 05 Fehlerprotokoll: Fehler des Portals selbst (Server: unbehandelt und 500er, Browser: Abstürze). Gleiche Ursache =
 * eine Gruppe (Schlüssel aus bereinigter Meldung + oberster eigener Code-Zeile, Regeln in @eudef/domain/errors-log).
 * error_group bleibt, error_event (einzelne Vorkommen) wird nach 30 Tagen gelöscht. Keine IP, kein Inhalt der Anfrage;
 * Person nur als ID (für „N Personen“), von der Seite nur der Pfad, vom Browser nur Name, Version und System.
 */
export const ERROR_GROUP_SOURCES = ['server', 'browser'] as const
export const ERROR_GROUP_STATES = ['open', 'expected', 'ticket', 'ignored', 'fixed'] as const

export const errorGroup = mysqlTable('error_group', {
  id: pk(),
  /** SHA-256 (hex) des Gruppenschlüssels */
  keyHash: char({ length: 64 }).notNull(),
  source: mysqlEnum(ERROR_GROUP_SOURCES).notNull(),
  /** Meldung (erste Zeile, bereinigt) des letzten Vorkommens */
  title: varchar({ length: 300 }).notNull(),
  /** „POST /api/missions/:id/aar → 500“ bzw. „Browser · /portal/missionen/:id“ */
  location: varchar({ length: 255 }).notNull(),
  /** oberste eigene Code-Zeile, z. B. server/lib/aar.ts:311 */
  file: varchar({ length: 255 }),
  /** Stacktrace des letzten Vorkommens (gekürzt) */
  stack: text(),
  /** Seite (nur Pfad) des letzten Vorkommens */
  page: varchar({ length: 255 }),
  firstSeenAt: instant().notNull(),
  lastSeenAt: instant().notNull(),
  /** alle Vorkommen (auch die, deren Einzeleintrag schon gelöscht ist) */
  count: int({ unsigned: true }).notNull().default(0),
  /** verschiedene angemeldete Personen */
  people: int({ unsigned: true }).notNull().default(0),
  state: mysqlEnum(ERROR_GROUP_STATES).notNull().default('open'),
  stateChangedAt: instant(),
  /** null = automatisch (wieder geöffnet, erwartet geschlossen) */
  stateChangedById: fk().references(() => member.id, { onDelete: 'set null' }),
  /** Stand (Commit), mit dem „behoben“ markiert wurde: kommt der Fehler in einem anderen Stand wieder, geht sie auf */
  fixedRelease: varchar({ length: 40 }),
  /** BUG-Ticket im Wünsche-Board */
  wishId: fk().references(() => portalWish.id, { onDelete: 'set null' }),
  /** Zähler beim Anlegen des Tickets („seit Ticket +N“) */
  countAtTicket: int({ unsigned: true }),
  firstRelease: varchar({ length: 40 }),
  firstDeployNo: int({ unsigned: true }),
  lastRelease: varchar({ length: 40 }),
  lastDeployNo: int({ unsigned: true }),
}, t => [
  uniqueIndex('error_group_key_uq').on(t.keyHash),
  index('error_group_state_idx').on(t.state, t.lastSeenAt),
  index('error_group_last_idx').on(t.lastSeenAt),
])

export const errorEvent = mysqlTable('error_event', {
  id: pk(),
  groupId: fk().notNull().references(() => errorGroup.id, { onDelete: 'cascade' }),
  at: instant().notNull(),
  /** angemeldete Person; null = ohne Anmeldung oder ohne Anfrage (Job, Start) */
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  page: varchar({ length: 255 }),
  /** „Firefox 146 · Windows“ */
  browser: varchar({ length: 64 }),
  /** Stand (Commit) des Servers beim Vorkommen */
  releaseSha: varchar({ length: 40 }),
  deployNo: int({ unsigned: true }),
}, t => [
  index('error_event_group_idx').on(t.groupId, t.at),
  index('error_event_member_idx').on(t.groupId, t.memberId),
  index('error_event_at_idx').on(t.at),
])

/*
 * 06 Datenbank: tägliche Messung der Belegung je Tabelle (Job db:snapshot, Werte aus information_schema). Daraus
 * Wachstum pro Woche und die Prognose bis zum Kontingent. Messungen älter als DB_SNAPSHOT_KEEP_DAYS (gut ein Jahr)
 * löscht der Job; bei rund 160 Tabellen sind das etwa 60 000 kleine Zeilen.
 */
export const dbSizeSnapshot = mysqlTable('db_size_snapshot', {
  /** Kalendertag der Messung (UTC) */
  day: day().notNull(),
  tableName: varchar({ length: 64 }).notNull(),
  /** Zeilen laut information_schema (bei InnoDB geschätzt) */
  rowCount: bigint({ mode: 'number', unsigned: true }).notNull(),
  dataBytes: bigint({ mode: 'number', unsigned: true }).notNull(),
  indexBytes: bigint({ mode: 'number', unsigned: true }).notNull(),
}, t => [primaryKey({ columns: [t.day, t.tableName] })])

/*
 * 06 Datenbank: wann eine Migration zum ersten Mal eingespielt gesehen wurde. __drizzle_migrations kennt nur den
 * Zeitstempel aus dem Journal, nicht den Zeitpunkt des Einspielens. Migrationen laufen beim Start (app.cjs), deshalb
 * hält der Server beim Start (und der Tagesjob) neue Einträge fest. Was schon vor der ersten Aufzeichnung da war,
 * bekommt seenAt null („vor der Aufzeichnung“).
 */
export const dbMigrationSeen = mysqlTable('db_migration_seen', {
  /** created_at aus __drizzle_migrations = Zeitstempel der Migration im Journal */
  migrationAt: bigint({ mode: 'number' }).primaryKey(),
  hash: varchar({ length: 64 }).notNull(),
  seenAt: instant(),
  /** Stand (Commit), mit dem der Server lief, als er die Migration zum ersten Mal sah */
  build: varchar({ length: 40 }),
})

/*
 * 07 Feature-Schalter: welche Schalter es gibt, legt der Code fest (@eudef/domain FEATURE_FLAGS); hier steht nur die
 * aktuelle Stufe (off | su | test | all) je Schlüssel, wer sie wann zuletzt gesetzt hat. Unbekannte Schlüssel (im Code
 * ausgebaut) zählen nicht, fehlende haben die Standardstufe aus dem Code. Stufe als Text, damit neue Stufen keine
 * Migration brauchen; ungültige Werte gelten als nicht gesetzt.
 */
export const featureFlag = mysqlTable('feature_flag', {
  key: varchar({ length: 64 }).primaryKey(),
  stage: varchar({ length: 8 }).notNull(),
  changedAt: instant().notNull(),
  changedById: fk().references(() => member.id, { onDelete: 'set null' }),
})

/** Tester-Liste: sieht Schalter in der Stufe „Tester“ (Superuser sehen sie ohnehin) */
export const featureTester = mysqlTable('feature_tester', {
  memberId: fk().primaryKey().references(() => member.id, { onDelete: 'cascade' }),
  addedAt: createdAt(),
  addedById: fk().references(() => member.id, { onDelete: 'set null' }),
})

/*
 * 08 Als Mitglied ansehen: Protokoll jeder Ansicht (wer, wen, wann, wie lange). Die laufende Ansicht hängt über
 * session.view_as_id an der Sitzung des Superusers; die Sitzungen des Mitglieds bleiben unberührt.
 * ended_at bleibt leer, solange sie läuft; abgelaufene schließt der Server beim nächsten Aufruf oder der Job dev:view-as.
 */
export const devViewAs = mysqlTable('dev_view_as', {
  id: pk(),
  viewerId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  memberId: fk().notNull().references(() => member.id, { onDelete: 'cascade' }),
  startedAt: instant().notNull(),
  expiresAt: instant().notNull(),
  endedAt: instant(),
  endReason: mysqlEnum(['beendet', 'abgelaufen', 'ungueltig', 'ersetzt']),
}, t => [index('dev_view_as_started_idx').on(t.startedAt), index('dev_view_as_open_idx').on(t.endedAt, t.expiresAt)])

/*
 * 06 Datenbank › Werkzeug: Protokoll jeder Abfrage (auch abgelehnter und reiner Lese-Abfragen), wer, wann, welche
 * Verbindung, Art, SQL, Dauer, Zeilen. Im Portal nicht löschbar; der Tagesjob db:log-prune löscht nach 180 Tagen.
 * Art und Verbindung als Text, damit Schreibmodus (Stufe 2) und weitere Verbindungen (Arma 3, Stufe 3) keine Migration
 * brauchen.
 */
export const dbQueryLog = mysqlTable('db_query_log', {
  id: pk(),
  at: instant().notNull(),
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  /** portal | später weitere Verbindungen */
  connection: varchar({ length: 32 }).notNull(),
  /** read | browse | explain | refused | blocked | error (Stufe 2: write, write_mode …) */
  kind: varchar({ length: 16 }).notNull(),
  statement: text().notNull(),
  /** Tabelle beim Blättern im Datagrid */
  tableName: varchar({ length: 64 }),
  rows: int({ unsigned: true }),
  durationMs: int({ unsigned: true }),
  /** Grund der Ablehnung oder Fehlermeldung */
  note: varchar({ length: 500 }),
}, t => [index('db_query_log_at_idx').on(t.at), index('db_query_log_member_idx').on(t.memberId, t.at)])

/** Gespeicherte Abfragen der SQL-Konsole: eigene oder für alle Superuser geteilte */
export const dbSavedQuery = mysqlTable('db_saved_query', {
  id: pk(),
  name: varchar({ length: 120 }).notNull(),
  statement: text().notNull(),
  connection: varchar({ length: 32 }).notNull().default('portal'),
  shared: flag(),
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

/**
 * Entwicklerportal › 06 Datenbank, Schreibmodus (Stufe 2): jede ausgeführte Änderung mit den Zeilen davor und danach,
 * damit sie sich rückgängig machen lässt (höchstens 1.000 Zeilen je Änderung). Vollständige Zeilen, auch geschützte
 * Spalten, weil sonst kein Zurücksetzen ginge; die Seite bekommt geschützte Spalten nie zu sehen. 180 Tage.
 */
export const dbWriteLog = mysqlTable('db_write_log', {
  id: pk(),
  at: instant().notNull(),
  memberId: fk().references(() => member.id, { onDelete: 'set null' }),
  connection: varchar({ length: 32 }).notNull(),
  tableName: varchar({ length: 64 }).notNull(),
  /** update | delete | insert | edit (Datagrid) | undo */
  kind: varchar({ length: 16 }).notNull(),
  statement: text().notNull(),
  /** Grund des Schreibmodus */
  reason: varchar({ length: 300 }).notNull(),
  rows: int({ unsigned: true }).notNull(),
  /** Primärschlüssel-Spalten, Zeilen davor/danach (Werte als JSON, Binärdaten als { $b64 }) */
  keyColumns: json().$type<string[]>().notNull(),
  before: json().$type<Record<string, unknown>[]>().notNull(),
  after: json().$type<Record<string, unknown>[]>().notNull(),
  /** Bei kind = undo: die zurückgenommene Änderung */
  undoOf: bigint({ mode: 'number', unsigned: true }),
  undoneAt: instant(),
  undoneById: fk().references(() => member.id, { onDelete: 'set null' }),
}, t => [index('db_write_log_at_idx').on(t.at)])

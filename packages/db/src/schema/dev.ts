import { int, mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { instant, pk } from './_columns.ts'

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

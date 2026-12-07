import { boolean, index, int, mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { flag, instant, pk } from './_columns.ts'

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

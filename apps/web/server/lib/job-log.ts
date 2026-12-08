/**
 * Entwicklerportal › 04 Jobs: Protokoll der Hintergrund-Jobs. runDueJobs (server/lib/jobs.ts) schreibt je Lauf eine
 * Zeile in job_run_log, der Takt (Nitro-Task oder Cron) hält seinen letzten Schlag in der Einstellung `jobs.tick` fest
 * und löscht höchstens einmal pro Stunde und Prozess Läufe, die älter als 7 Tage sind. Schreibfehler im Protokoll
 * stoppen keinen Job, sie landen nur in der Konsole.
 */
import { eq, lt, schema as s, type Database } from '@eudef/db'
import { JOB_ERROR_MAX, JOB_LOG_KEEP_DAYS, jobResultText, jobTruncate } from '@eudef/domain'

export const JOB_TICK_KEY = 'jobs.tick'
/** Woher der Takt kam: Nitro-Task im Website-Prozess oder Cronjob über /api/cron/tick */
export type TickSource = 'task' | 'cron'

export interface JobLogRow {
  job: string
  startedAt: Date
  durationMs: number
  ok: boolean
  manual?: boolean
  result?: unknown
  error?: string
}

export async function writeJobLog(db: Database, rows: JobLogRow[]) {
  if (!rows.length) return
  try {
    await db.insert(s.jobRunLog).values(rows.map(r => ({
      job: r.job,
      startedAt: r.startedAt,
      durationMs: Math.max(0, Math.round(r.durationMs)),
      ok: r.ok,
      manual: !!r.manual,
      result: r.ok ? jobResultText(r.job, r.result) || null : null,
      error: r.error ? jobTruncate(r.error, JOB_ERROR_MAX) : null,
    })))
  }
  catch (e) {
    console.error('[jobs] Protokoll nicht geschrieben:', e)
  }
}

export async function pruneJobLog(db: Database, now = new Date()): Promise<number> {
  const [res] = await db.delete(s.jobRunLog).where(lt(s.jobRunLog.startedAt, new Date(now.getTime() - JOB_LOG_KEEP_DAYS * 86_400_000)))
  return res.affectedRows
}

let lastPrune = 0

/** Schlag des Takts festhalten; dabei höchstens stündlich das Protokoll kürzen */
export async function recordTick(db: Database, source: TickSource, now = new Date()) {
  try {
    const value = { at: now.toISOString(), source }
    await db.insert(s.setting).values({ key: JOB_TICK_KEY, value }).onDuplicateKeyUpdate({ set: { value } })
    if (now.getTime() - lastPrune >= 3_600_000) {
      lastPrune = now.getTime()
      const n = await pruneJobLog(db, now)
      if (n) console.info(`[jobs] ${n} Protokollzeilen älter als ${JOB_LOG_KEEP_DAYS} Tage gelöscht`)
    }
  }
  catch (e) {
    console.error('[jobs] Takt nicht festgehalten:', e)
  }
}

export async function loadTick(db: Database): Promise<{ at: Date, source: TickSource | null } | null> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, JOB_TICK_KEY)).limit(1)
  const v = row?.value as { at?: unknown, source?: unknown } | undefined
  if (!v || typeof v.at !== 'string') return null
  const at = new Date(v.at)
  if (Number.isNaN(at.getTime())) return null
  return { at, source: v.source === 'task' || v.source === 'cron' ? v.source : null }
}

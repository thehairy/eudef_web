/**
 * Entwicklerportal › 04 Jobs (nur Superuser): alle Hintergrund-Jobs aus JOBS mit Takt, letztem Lauf, Ergebnis, nächstem
 * Lauf und den letzten 40 Läufen aus job_run_log, dazu der letzte Schlag des Takts. „Jetzt ausführen“ läuft über
 * runDueJobs mit derselben Sperre wie der Takt (job_run): Läuft der Job gerade, wartet der Knopf bis zu 15 s auf die
 * Sperre und meldet sonst „läuft gerade“. Jeder Lauf von Hand kommt ins Audit-Log. Regeln in @eudef/domain/jobs-log.
 */
import { and, count, type Database, desc, eq, gt, gte, schema as s, sql } from '@eudef/db'
import {
  JOB_LOG_BARS, jobBars, jobFailStreak, jobNextRun, jobResultText, type JobRunEntry, jobScheduleText, jobState, jobText, jobTickState,
} from '@eudef/domain'
import { DAILY_RETRY_MS, JOBS, type JobContext, runDueJobs } from './jobs.ts'
import { loadTick } from './job-log.ts'
import { type Actor, ServiceError } from './member-admin.ts'

const DAY = 86_400_000

interface JobRow {
  name: string
  lastRunAt: Date | null
  lastOkAt: Date | null
  lastError: string | null
  lockedUntil: Date | null
}

async function loadRunStates(db: Database): Promise<Map<string, JobRow>> {
  const rows = await db.select().from(s.jobRun)
  return new Map(rows.map(r => [r.name, r]))
}

async function recentRuns(db: Database, job: string, limit: number): Promise<JobRunEntry[]> {
  const rows = await db.select({
    startedAt: s.jobRunLog.startedAt, durationMs: s.jobRunLog.durationMs, ok: s.jobRunLog.ok, result: s.jobRunLog.result,
    error: s.jobRunLog.error, manual: s.jobRunLog.manual,
  }).from(s.jobRunLog).where(eq(s.jobRunLog.job, job)).orderBy(desc(s.jobRunLog.startedAt), desc(s.jobRunLog.id)).limit(limit)
  return rows
}

/** Seit wann ein Job scheitert: erster Fehlschlag nach dem letzten Erfolg, mit Anzahl (bis 7 Tage zurück) */
async function failingSince(db: Database, job: string, lastOkAt: Date | null): Promise<{ since: Date | null, count: number }> {
  const [row] = await db.select({ since: sql<Date | null>`min(${s.jobRunLog.startedAt})`.mapWith(s.jobRunLog.startedAt), n: count() }).from(s.jobRunLog)
    .where(and(eq(s.jobRunLog.job, job), eq(s.jobRunLog.ok, false), lastOkAt ? gt(s.jobRunLog.startedAt, lastOkAt) : undefined))
  return { since: row?.since ?? null, count: row?.n ?? 0 }
}

/** Kurzstand für Übersicht, Kopfzeile und Zähler in der Seitenleiste */
export async function loadJobsSummary(db: Database, now = new Date()) {
  const [states, tick] = await Promise.all([loadRunStates(db), loadTick(db)])
  const failingJobs = JOBS.filter(j => !!states.get(j.name)?.lastError)
  const failing = await Promise.all(failingJobs.map(async (j) => {
    const st = states.get(j.name)!
    const f = await failingSince(db, j.name, st.lastOkAt)
    return {
      name: j.name,
      text: jobText(j.name),
      error: st.lastError ?? '',
      since: (f.since ?? st.lastRunAt)?.toISOString() ?? null,
      count: f.count,
      next: jobNextRun(j, st, now, DAILY_RETRY_MS).at.toISOString(),
    }
  }))
  return {
    now: now.toISOString(),
    total: JOBS.length,
    failing,
    tickAt: tick?.at.toISOString() ?? null,
    tick: jobTickState(tick?.at ?? null, now),
  }
}

/** Alles für die Seite 04 Jobs */
export async function loadJobsPage(db: Database, now = new Date()) {
  const since24h = new Date(now.getTime() - DAY)
  const [states, tick, stats, runs] = await Promise.all([
    loadRunStates(db),
    loadTick(db),
    db.select({
      job: s.jobRunLog.job,
      n: count(),
      errors: sql<string>`sum(case when ${s.jobRunLog.ok} then 0 else 1 end)`,
      avgMs: sql<string | null>`avg(${s.jobRunLog.durationMs})`,
    }).from(s.jobRunLog).where(gte(s.jobRunLog.startedAt, since24h)).groupBy(s.jobRunLog.job),
    Promise.all(JOBS.map(j => recentRuns(db, j.name, JOB_LOG_BARS))),
  ])
  const statOf = new Map(stats.map(r => [r.job, { runs: r.n, errors: Number(r.errors ?? 0), avgMs: r.avgMs === null ? null : Math.round(Number(r.avgMs)) }]))
  const jobs = await Promise.all(JOBS.map(async (j, i) => {
    const st = states.get(j.name)
    const list = runs[i]!
    const { state, running } = jobState(st, list, now)
    let fail: { since: string | null, count: number } | null = null
    if (state === 'err') {
      const streak = jobFailStreak(list)
      const f = streak.complete ? { since: streak.since, count: streak.count } : await failingSince(db, j.name, st?.lastOkAt ?? null)
      fail = { since: (f.since ?? st?.lastRunAt)?.toISOString() ?? null, count: Math.max(1, f.count) }
    }
    const last = list[0] ?? null
    const next = jobNextRun(j, st, now, DAILY_RETRY_MS)
    return {
      name: j.name,
      text: jobText(j.name),
      schedule: jobScheduleText(j, now),
      daily: !!j.dailyAtUtc,
      state,
      running,
      last: last ? { at: last.startedAt.toISOString(), ms: last.durationMs, ok: last.ok, result: last.result ?? null, manual: !!last.manual } : null,
      lastRunAt: st?.lastRunAt?.toISOString() ?? null,
      lastOkAt: st?.lastOkAt?.toISOString() ?? null,
      lastError: st?.lastError ?? (last && !last.ok ? last.error ?? null : null),
      fail,
      next: { at: next.at.toISOString(), backoff: next.backoff },
      bars: jobBars(list),
      stats: statOf.get(j.name) ?? { runs: 0, errors: 0, avgMs: null },
      leaseMs: j.leaseMs,
      staleAfterMs: j.staleAfterMs,
    }
  }))
  // Gescheiterte zuerst, sonst Reihenfolge wie in JOBS
  jobs.sort((a, b) => Number(b.state === 'err') - Number(a.state === 'err'))
  return {
    now: now.toISOString(),
    tick: { at: tick?.at.toISOString() ?? null, source: tick?.source ?? null, state: jobTickState(tick?.at ?? null, now) },
    jobs,
  }
}

/** So lange wartet „Jetzt ausführen“ auf die Sperre, wenn der Job gerade läuft */
const WAIT_MS = 15_000

/** „Jetzt ausführen“: den Job sofort laufen lassen, über dieselbe Sperre wie der Takt */
export async function runJobNow(db: Database, actor: Actor, ctx: JobContext, name: string, wait = WAIT_MS) {
  const job = JOBS.find(j => j.name === name)
  if (!job) throw new ServiceError('Diesen Job gibt es nicht.', 404)
  const start = Date.now()
  let out = (await runDueJobs(ctx, new Date(), [job], { force: true, manual: true }))[0]!
  while (out.status === 'locked' && Date.now() - start < wait) {
    await new Promise(r => setTimeout(r, 1000))
    out = (await runDueJobs(ctx, new Date(), [job], { force: true, manual: true }))[0]!
  }
  const res = out.status === 'ok'
    ? { status: 'ok' as const, ms: out.ms, result: jobResultText(name, out.result) }
    : out.status === 'error'
      ? { status: 'error' as const, ms: out.ms, error: out.error }
      : { status: 'locked' as const }
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'dev.job.run', entity: 'job', entityId: name, data: res })
  return res
}

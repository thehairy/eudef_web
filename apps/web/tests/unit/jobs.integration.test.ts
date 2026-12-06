/**
 * Sperre und Stand der Hintergrund-Jobs in `job_run` gegen eine echte Datenbank: Zwei Prozesse, die gleichzeitig takten
 * (Nitro-Task und Cronjob, oder zwei Passenger-Prozesse), führen einen Job nur einmal aus. Ohne DATABASE_URL übersprungen.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { createDb, like, schema as s } from '@eudef/db'
import { acquireJob, type JobContext, type JobDef, loadJobStates, runDueJobs } from '../../server/lib/jobs.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Hintergrund-Jobs: Sperre und Stand in der Datenbank', () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `jt${Date.now().toString(36)}`
  const ctx = { db, discord: {} } as unknown as JobContext
  const job = (name: string, run: JobDef['run'], dailyAtUtc?: string): JobDef => ({ name: `${tag}:${name}`, dailyAtUtc, staleAfterMs: 60_000, leaseMs: 60_000, run })

  afterAll(async () => {
    await db.delete(s.jobRun).where(like(s.jobRun.name, `${tag}:%`))
    await pool.end()
  })

  it('die Sperre bekommt nur ein Prozess, nach Ablauf wieder frei', async () => {
    const now = new Date()
    const name = `${tag}:lock`
    const got = await Promise.all([acquireJob(db, name, now, 60_000), acquireJob(db, name, now, 60_000), acquireJob(db, name, now, 60_000)])
    expect(got.filter(Boolean)).toHaveLength(1)
    expect(await acquireJob(db, name, new Date(now.getTime() + 61_000), 60_000)).toBe(true)
  })

  it('zwei gleichzeitige Takte führen einen Job einmal aus, Erfolg und Fehler landen in job_run', async () => {
    let runs = 0
    const jobs = [
      job('count', async () => {
        runs++
        await new Promise(r => setTimeout(r, 50))
        return runs
      }),
      job('fail', async () => {
        throw new Error('kaputt')
      }),
    ]
    const now = new Date()
    const [a, b] = await Promise.all([runDueJobs(ctx, now, jobs), runDueJobs(ctx, now, jobs)])
    expect(runs).toBe(1)
    expect([a[0]!.status, b[0]!.status].sort()).toEqual(['locked', 'ok'])
    const states = await loadJobStates(db)
    expect(states.get(`${tag}:count`)!.lastOkAt).not.toBeNull()
    expect(states.get(`${tag}:fail`)!.lastError).toBe('kaputt')
    expect(states.get(`${tag}:fail`)!.lastOkAt).toBeNull()
    // Sperre ist nach dem Lauf wieder frei
    expect((await runDueJobs(ctx, new Date(), jobs))[0]!.status).toBe('ok')
    expect(runs).toBe(2)
  })

  it('Zeitstempel kommen in UTC zurück, auch wenn der Server in Ortszeit läuft', async () => {
    const before = Date.now()
    await db.insert(s.auditLog).values({ action: `${tag}.tz`, entity: 'test' })
    const [r] = await db.select({ at: s.auditLog.at }).from(s.auditLog).where(like(s.auditLog.action, `${tag}.tz`))
    expect(Math.abs(r!.at.getTime() - before)).toBeLessThan(60_000)
    await db.delete(s.auditLog).where(like(s.auditLog.action, `${tag}.tz`))
  })
})

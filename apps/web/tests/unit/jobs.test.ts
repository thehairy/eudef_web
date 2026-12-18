/** Takt der Hintergrund-Jobs (server/lib/jobs.ts): wann ein Job dran ist und wann /api/health ihn als überfällig meldet. */
import { jobKnown } from '@eudef/domain'
import { describe, expect, it } from 'vitest'
import { DAILY_RETRY_MS, isDue, JOBS, jobHealthOf, type JobDef, type JobState, lastSlot } from '../../server/lib/jobs.ts'

const daily: JobDef = { name: 'test:daily', dailyAtUtc: '03:15', staleAfterMs: 26 * 3_600_000, leaseMs: 60_000, run: async () => null }
const tick: JobDef = { name: 'test:tick', staleAfterMs: 5 * 60_000, leaseMs: 60_000, run: async () => null }
const at = (iso: string) => new Date(iso)
const state = (p: Partial<JobState>): JobState => ({ lastRunAt: null, lastOkAt: null, lastError: null, ...p })

describe('Takt der Hintergrund-Jobs', () => {
  it('kennt die Jobs mit ihren Zeiten', () => {
    expect(JOBS.map(j => [j.name, j.dailyAtUtc ?? 'Takt'])).toEqual([
      ['missions:autoassign', 'Takt'], ['missions:close', 'Takt'], ['discord:outbox', 'Takt'], ['push:send', 'Takt'], ['discord:roles', 'Takt'], ['discord:missions', 'Takt'], ['bingo:tick', 'Takt'], ['arma:sync', 'Takt'], ['teamspeak:sync', 'Takt'], ['status:check', 'Takt'], ['aar:reminders', 'Takt'], ['training:grants', 'Takt'], ['skilltree:milestones', 'Takt'], ['skilltree:revocations', '04:10'], ['skilltree:reports', 'Takt'], ['changelog:tick', 'Takt'], ['wishes:ship', 'Takt'], ['sanctions:decay', '03:15'], ['privacy:retention', '03:30'], ['gallery:trash', '03:45'], ['uploads:prune', '03:50'], ['status:prune', '04:00'], ['errors:prune', '04:15'], ['db:snapshot', '04:30'], ['db:log-prune', '04:45'], ['arma:reconcile', '04:50'], ['credits:holds', 'Takt'], ['credits:reconcile', 'Takt'], ['credits:milestones', '03:55'], ['credits:monthly', '04:05'], ['credits:deposits', '03:05'], ['shop:tick', 'Takt'], ['credits:verify', '03:40'], ['presence:tick', 'Takt'], ['dev:view-as', 'Takt'],
    ])
  })

  it('jeder Job hat eine Beschreibung für Entwicklerportal › 04 Jobs', () => {
    expect(JOBS.filter(j => !jobKnown(j.name)).map(j => j.name)).toEqual([])
  })

  it('der letzte Termin liegt heute oder gestern (UTC)', () => {
    expect(lastSlot('03:15', at('2026-12-06T03:15:00Z')).toISOString()).toBe('2026-12-06T03:15:00.000Z')
    expect(lastSlot('03:15', at('2026-12-06T03:14:59Z')).toISOString()).toBe('2026-12-05T03:15:00.000Z')
    expect(lastSlot('03:15', at('2026-01-01T00:00:00Z')).toISOString()).toBe('2025-12-31T03:15:00.000Z')
  })

  it('Takt-Jobs laufen bei jedem Takt', () => {
    expect(isDue(tick, state({ lastOkAt: at('2026-12-06T10:00:00Z') }), at('2026-12-06T10:00:30Z'))).toBe(true)
  })

  it('Takt-Jobs mit Abstand laufen erst wieder nach dem Abstand seit dem letzten Lauf', () => {
    const every: JobDef = { ...tick, everyMs: 15 * 60_000 }
    const ran = state({ lastRunAt: at('2026-12-06T10:00:00Z') })
    expect(isDue(every, ran, at('2026-12-06T10:14:59Z'))).toBe(false)
    expect(isDue(every, ran, at('2026-12-06T10:15:00Z'))).toBe(true)
    expect(isDue(every, undefined, at('2026-12-06T10:00:00Z'))).toBe(true)
  })

  it('ein Tagesjob läuft einmal nach seinem Termin, auch wenn der Takt verspätet kommt', () => {
    const before = at('2026-12-06T03:14:00Z')
    const okYesterday = state({ lastRunAt: at('2026-12-05T03:15:00Z'), lastOkAt: at('2026-12-05T03:15:02Z') })
    expect(isDue(daily, okYesterday, before)).toBe(false)
    // Prozess schlief über den Termin (Passenger): der erste Takt danach holt ihn nach
    expect(isDue(daily, okYesterday, at('2026-12-06T09:41:00Z'))).toBe(true)
    const okToday = state({ lastRunAt: at('2026-12-06T09:41:00Z'), lastOkAt: at('2026-12-06T09:41:01Z') })
    expect(isDue(daily, okToday, at('2026-12-06T09:42:00Z'))).toBe(false)
  })

  it('ein noch nie gelaufener Tagesjob läuft beim ersten Takt', () => {
    expect(isDue(daily, undefined, at('2026-12-06T12:00:00Z'))).toBe(true)
  })

  it('nach einem Fehler wartet ein Tagesjob, bevor er es erneut versucht', () => {
    const failed = state({ lastRunAt: at('2026-12-06T03:15:00Z'), lastOkAt: at('2026-12-05T03:15:01Z'), lastError: 'kaputt' })
    expect(isDue(daily, failed, at('2026-12-06T03:16:00Z'))).toBe(false)
    expect(isDue(daily, failed, new Date(at('2026-12-06T03:15:00Z').getTime() + DAILY_RETRY_MS))).toBe(true)
  })

  it('meldet einen Job als überfällig, wenn sein letzter Erfolg zu lange her ist', () => {
    const start = at('2026-12-06T10:00:00Z')
    const now = at('2026-12-06T10:06:00Z')
    const states = new Map([
      ['missions:autoassign', state({ lastOkAt: at('2026-12-06T10:00:30Z') })],
      ['privacy:retention', state({ lastOkAt: at('2026-12-06T03:30:00Z'), lastError: null })],
    ])
    const jobs = Object.fromEntries(jobHealthOf(states, now, start).map(j => [j.name, j]))
    expect(jobs['missions:autoassign']!.stale).toBe(true)
    // nie gelaufen: zählt ab dem Prozessstart
    expect(jobs['discord:outbox']!.stale).toBe(true)
    expect(jobs['privacy:retention']!.stale).toBe(false)
    expect(jobs['sanctions:decay']!.stale).toBe(false)
    expect(jobHealthOf(new Map(), at('2026-12-06T10:01:00Z'), start).every(j => !j.stale)).toBe(true)
  })
})

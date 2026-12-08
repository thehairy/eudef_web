import { describe, expect, it } from 'vitest'
import {
  JOB_TICK_LATE_MS, jobAgo, jobBars, jobClock, jobDailySlot, jobFailStreak, jobKnown, jobMs, jobNextRun, jobResultText,
  jobScheduleText, jobState, jobsTile, jobText, jobTickState, jobTruncate, type JobRunEntry,
} from '../src/jobs-log.ts'

const at = (iso: string) => new Date(iso)
const NOW = at('2026-12-07T18:46:20Z') // 19:46:20 in Berlin
const RETRY = 10 * 60_000
const run = (iso: string, ok: boolean, over: Partial<JobRunEntry> = {}): JobRunEntry => ({ startedAt: at(iso), durationMs: 200, ok, ...over })

describe('Entwicklerportal › Jobs', () => {
  it('beschreibt die Jobs auf Deutsch', () => {
    expect(jobText('discord:outbox')).toBe('Discord-Nachrichten verschicken')
    expect(jobKnown('status:prune')).toBe(true)
    expect(jobText('gibt:esnicht')).toBe('')
    expect(jobKnown('gibt:esnicht')).toBe(false)
  })

  it('macht aus dem Rückgabewert einen kurzen Text', () => {
    expect(jobResultText('discord:outbox', { sent: 2, failed: 0 })).toBe('2 verschickt')
    expect(jobResultText('discord:outbox', { sent: 0, failed: 0 })).toBe('nichts fällig')
    expect(jobResultText('push:send', { sent: 4, removed: 1, errors: 0 })).toBe('4 zugestellt, 1 Abos gelöscht')
    expect(jobResultText('discord:roles', { skipped: true })).toBe('übersprungen (ausgeschaltet)')
    expect(jobResultText('discord:roles', { applied: 3, truncated: true, errors: 0 })).toBe('3 Rollen geändert, Rest beim nächsten Takt')
    expect(jobResultText('discord:missions', { created: 1, posted: 0, archived: 0, stats: 0, errors: ['x', 'y'] })).toBe('1 Channels angelegt, 2 Fehler')
    expect(jobResultText('gallery:trash', 3)).toBe('3 Bilder gelöscht')
    expect(jobResultText('gallery:trash', 0)).toBe('nichts fällig')
    expect(jobResultText('privacy:retention', { loginIps: 1212, sessions: 18, sessionIps: 0, former: 0, interviews: 0 })).toBe('1.212 Login-IPs, 18 Sitzungen')
    expect(jobResultText('missions:autoassign', [])).toBe('nichts fällig')
    expect(jobResultText('missions:autoassign', [{ missionId: 1, placed: 3, left: 0 }, { missionId: 2, placed: 1, left: 2 }])).toBe('4 verteilt in 2 Missionen')
    expect(jobResultText('teamspeak:sync', { status: 'disabled' })).toBe('ausgeschaltet')
    expect(jobResultText('teamspeak:sync', { status: 'ok', online: 14, added: 0, removed: 0 })).toBe('14 online')
    expect(jobResultText('status:check', { states: { ts: 'up', game: 'up', lms: 'down', portal: 'up' }, posted: 0 })).toBe('4 Dienste geprüft')
    expect(jobResultText('skilltree:reports', null)).toBe('')
    expect(jobResultText('unbekannt:job', { a: 2, b: 0 })).toBe('2 a')
    expect(jobResultText('unbekannt:job', { text: 'x' })).toBe('')
    expect(jobResultText('unbekannt:job', undefined)).toBe('')
    expect(jobResultText('unbekannt:job', 'x'.repeat(300))).toHaveLength(160)
  })

  it('kürzt Texte mit Auslassungszeichen', () => {
    expect(jobTruncate('  kurz\n und gut ', 20)).toBe('kurz und gut')
    expect(jobTruncate('abcdef', 4)).toBe('abc…')
  })

  it('beschreibt den Takt, Tagesjobs in Berliner Zeit', () => {
    expect(jobScheduleText({}, NOW)).toBe('jede Minute')
    expect(jobScheduleText({ everyMs: 5 * 60_000 }, NOW)).toBe('alle 5 min')
    expect(jobScheduleText({ everyMs: 2 * 3_600_000 }, NOW)).toBe('alle 2 h')
    expect(jobScheduleText({ dailyAtUtc: '03:15' }, NOW)).toBe('täglich 04:15')
    // Sommerzeit: zwei Stunden
    expect(jobScheduleText({ dailyAtUtc: '03:15' }, at('2026-07-01T12:00:00Z'))).toBe('täglich 05:15')
  })

  it('findet den letzten Termin eines Tagesjobs', () => {
    expect(jobDailySlot('03:15', at('2026-12-06T03:15:00Z')).toISOString()).toBe('2026-12-06T03:15:00.000Z')
    expect(jobDailySlot('03:15', at('2026-12-06T03:14:59Z')).toISOString()).toBe('2026-12-05T03:15:00.000Z')
  })

  it('rechnet den nächsten Lauf aus der Takt-Definition', () => {
    expect(jobNextRun({}, undefined, NOW, RETRY)).toEqual({ at: at('2026-12-07T18:47:00Z'), backoff: false })
    const every = { everyMs: 15 * 60_000 }
    expect(jobNextRun(every, { lastRunAt: at('2026-12-07T18:45:00Z'), lastOkAt: null, lastError: null }, NOW, RETRY).at).toEqual(at('2026-12-07T19:00:00Z'))
    expect(jobNextRun(every, { lastRunAt: at('2026-12-07T18:00:00Z'), lastOkAt: null, lastError: null }, NOW, RETRY).at).toEqual(at('2026-12-07T18:47:00Z'))
    const daily = { dailyAtUtc: '03:15' }
    // heute schon erfolgreich: morgen
    expect(jobNextRun(daily, { lastRunAt: at('2026-12-07T03:15:00Z'), lastOkAt: at('2026-12-07T03:15:01Z'), lastError: null }, NOW, RETRY))
      .toEqual({ at: at('2026-12-08T03:15:00Z'), backoff: false })
    // gerade gescheitert: nach der Wartezeit
    expect(jobNextRun(daily, { lastRunAt: at('2026-12-07T18:40:00Z'), lastOkAt: at('2026-12-06T03:15:01Z'), lastError: 'kaputt' }, NOW, RETRY))
      .toEqual({ at: at('2026-12-07T18:50:00Z'), backoff: true })
    // Termin verpasst (Prozess schlief): beim nächsten Takt
    expect(jobNextRun(daily, { lastRunAt: at('2026-12-06T03:15:00Z'), lastOkAt: at('2026-12-06T03:15:01Z'), lastError: null }, NOW, RETRY).at).toEqual(at('2026-12-07T18:47:00Z'))
  })

  it('leitet den Zustand aus job_run und den letzten Läufen ab', () => {
    expect(jobState(undefined, [], NOW)).toEqual({ state: 'never', running: false })
    expect(jobState({ lastRunAt: NOW, lastOkAt: NOW, lastError: null }, [], NOW).state).toBe('ok')
    expect(jobState({ lastRunAt: NOW, lastOkAt: null, lastError: 'Timeout' }, [], NOW).state).toBe('err')
    expect(jobState(undefined, [run('2026-12-07T18:46:00Z', false)], NOW).state).toBe('err')
    expect(jobState(undefined, [run('2026-12-07T18:46:00Z', true)], NOW).state).toBe('ok')
    expect(jobState({ lastRunAt: NOW, lastOkAt: NOW, lastError: null, lockedUntil: at('2026-12-07T18:50:00Z') }, [], NOW).running).toBe(true)
    expect(jobState({ lastRunAt: NOW, lastOkAt: NOW, lastError: null, lockedUntil: at('2026-12-07T18:40:00Z') }, [], NOW).running).toBe(false)
  })

  it('zählt die Fehlerserie und weiß, seit wann ein Job scheitert', () => {
    const runs = [run('2026-12-07T18:45:00Z', false), run('2026-12-07T18:40:00Z', false), run('2026-12-07T18:35:00Z', true), run('2026-12-07T18:30:00Z', false)]
    expect(jobFailStreak(runs)).toEqual({ count: 2, since: at('2026-12-07T18:40:00Z'), complete: true })
    expect(jobFailStreak(runs.slice(0, 2))).toEqual({ count: 2, since: at('2026-12-07T18:40:00Z'), complete: false })
    expect(jobFailStreak(runs.slice(2))).toEqual({ count: 0, since: null, complete: true })
    expect(jobFailStreak([])).toEqual({ count: 0, since: null, complete: false })
  })

  it('formatiert Dauern kurz', () => {
    expect(jobMs(212)).toBe('212 ms')
    expect(jobMs(1840)).toBe('1,8 s')
    expect(jobMs(125_000)).toBe('2:05 min')
    expect(jobMs(null)).toBe('–')
  })

  it('zeichnet die letzten Läufe als Balken, älteste links', () => {
    const bars = jobBars([
      run('2026-12-07T18:46:00Z', false, { error: 'Timeout nach 30 s' }),
      run('2026-12-07T18:45:00Z', true, { durationMs: 400, result: '2 verschickt' }),
      run('2026-12-07T18:44:00Z', true, { durationMs: 10, manual: true }),
    ])
    expect(bars.map(b => [b.h, b.ok])).toEqual([[8, true], [100, true], [100, false]])
    expect(bars[0]!.tip).toBe('ok · 10 ms · 19:44 (von Hand)')
    expect(bars[1]!.tip).toBe('ok · 400 ms · 2 verschickt · 19:45')
    expect(bars[2]!.tip).toBe('Fehler · Timeout nach 30 s · 19:46')
    expect(jobBars(Array.from({ length: 50 }, () => run('2026-12-07T18:46:00Z', true)))).toHaveLength(40)
  })

  it('merkt, wenn der Takt nicht mehr läuft', () => {
    expect(jobTickState(null, NOW)).toBe('never')
    expect(jobTickState(at('2026-12-07T18:46:02Z'), NOW)).toBe('ok')
    expect(jobTickState(new Date(NOW.getTime() - JOB_TICK_LATE_MS - 1), NOW)).toBe('late')
  })

  it('schreibt Zeiten relativ oder als Uhrzeit', () => {
    expect(jobAgo(at('2026-12-07T18:46:02Z'), NOW)).toBe('vor 18 s')
    expect(jobAgo(at('2026-12-07T18:40:00Z'), NOW)).toBe('vor 6 min')
    expect(jobAgo(at('2026-12-07T17:40:00Z'), NOW)).toBe('18:40')
    expect(jobClock(at('2026-12-06T03:15:00Z'), NOW)).toBe('06.12. 04:15')
  })

  it('füllt die Kachel der Übersicht', () => {
    expect(jobsTile({ total: 18, failing: [], tickAt: at('2026-12-07T18:46:02Z') }, NOW)).toEqual({ value: '18/18', state: 'ok', sub: 'alle ok · Takt vor 18 s' })
    expect(jobsTile({ total: 18, failing: [{ name: 'skilltree:reports', since: at('2026-12-07T17:50:00Z') }], tickAt: NOW }, NOW))
      .toEqual({ value: '17/18', state: 'err', sub: 'skilltree:reports scheitert seit 18:50' })
    expect(jobsTile({ total: 18, failing: [{ name: 'a:b', since: null }, { name: 'c:d', since: null }], tickAt: NOW }, NOW).sub).toBe('a:b scheitert (+1 weitere)')
    expect(jobsTile({ total: 18, failing: [], tickAt: at('2026-12-07T18:30:00Z') }, NOW)).toEqual({ value: '18/18', state: 'warn', sub: 'Takt läuft nicht (zuletzt 19:30)' })
    expect(jobsTile({ total: 18, failing: [], tickAt: null }, NOW).sub).toBe('Takt lief noch nie')
  })
})

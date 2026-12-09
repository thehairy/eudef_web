import { describe, expect, it } from 'vitest'
import { dashboardMoment, MOMENT_POST_MS, MOMENT_PRE_MS, RECAP_VISIT_GAP_MS, recapWindow, weekAhead } from '../src/dashboard.ts'

const now = new Date('2026-12-11T17:45:00.000Z')
const ago = (ms: number) => new Date(now.getTime() - ms)
const later = (ms: number) => new Date(now.getTime() + ms)
const H = 3_600_000

describe('Rückblick seit dem letzten Besuch', () => {
  it('ohne früheren Besuch: die letzten sieben Tage', () => {
    const w = recapWindow({ seenAt: null, since: null }, now)
    expect(w.firstVisit).toBe(true)
    expect(w.since).toEqual(ago(7 * 864e5))
    expect(w.next).toEqual({ seenAt: now, since: w.since })
  })

  it('nach einer Pause beginnt ein neuer Besuch beim letzten Aufruf', () => {
    const seenAt = ago(RECAP_VISIT_GAP_MS + 1)
    const w = recapWindow({ seenAt, since: ago(5 * 864e5) }, now)
    expect(w.since).toEqual(seenAt)
    expect(w.firstVisit).toBe(false)
  })

  it('innerhalb eines Besuchs bleibt die Grenze stehen (Neuladen verschluckt nichts)', () => {
    const since = ago(3 * 864e5)
    const w = recapWindow({ seenAt: ago(10 * 60_000), since }, now)
    expect(w.since).toEqual(since)
    expect(w.next.since).toEqual(since)
  })

  it('höchstens 30 Tage zurück', () => {
    const w = recapWindow({ seenAt: ago(90 * 864e5), since: null }, now)
    expect(w.since).toEqual(ago(30 * 864e5))
  })
})

describe('Moment für „Jetzt“', () => {
  it('normaler Tag ohne Einsatz in der Nähe', () => {
    expect(dashboardMoment([{ id: 1, startsAt: later(4 * 864e5), endsAt: later(4 * 864e5 + 3 * H) }], now)).toEqual({ kind: 'day', missionId: null })
    expect(dashboardMoment([], now)).toEqual({ kind: 'day', missionId: null })
    // Überziehung: ohne Abschluss bleibt sie „live“, abgeschlossen zählt die Nachbereitung ab dem Abschluss
    const over = { id: 7, startsAt: later(-5 * H), endsAt: later(-H) }
    expect(dashboardMoment([{ ...over, closedAt: null }], now)).toEqual({ kind: 'live', missionId: 7 })
    expect(dashboardMoment([{ ...over, closedAt: later(-0.5 * H) }], now)).toEqual({ kind: 'post', missionId: 7 })
  })

  it('Bereitschaft ab drei Stunden vor Beginn', () => {
    expect(dashboardMoment([{ id: 2, startsAt: later(MOMENT_PRE_MS), endsAt: later(MOMENT_PRE_MS + 3 * H) }], now).kind).toBe('pre')
    expect(dashboardMoment([{ id: 2, startsAt: later(MOMENT_PRE_MS + 1), endsAt: later(MOMENT_PRE_MS + 3 * H) }], now).kind).toBe('day')
  })

  it('laufender Einsatz geht vor Bereitschaft und Nachbereitung', () => {
    const m = dashboardMoment([
      { id: 3, startsAt: ago(5 * H), endsAt: ago(H) },
      { id: 4, startsAt: ago(H), endsAt: later(2 * H) },
      { id: 5, startsAt: later(H), endsAt: later(4 * H) },
    ], now)
    expect(m).toEqual({ kind: 'live', missionId: 4 })
  })

  it('Nachbereitung bis zwölf Stunden nach dem Ende, der zuletzt beendete zählt', () => {
    const m = dashboardMoment([
      { id: 6, startsAt: ago(10 * H), endsAt: ago(8 * H) },
      { id: 7, startsAt: ago(6 * H), endsAt: ago(2 * H) },
    ], now)
    expect(m).toEqual({ kind: 'post', missionId: 7 })
    expect(dashboardMoment([{ id: 8, startsAt: ago(MOMENT_POST_MS + 4 * H), endsAt: ago(MOMENT_POST_MS + 1) }], now).kind).toBe('day')
  })
})

describe('Woche für „Kommt noch“', () => {
  it('sieben Berliner Kalendertage ab heute', () => {
    // 23:30 UTC ist in Berlin schon der nächste Tag
    expect(weekAhead(new Date('2026-12-06T23:30:00.000Z'))).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'])
  })
})

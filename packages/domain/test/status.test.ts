import { describe, expect, it } from 'vitest'
import {
  availability, dailyHistory, headerStatus, FAILS_UNTIL_DOWN, formatOutage, gameserverOffAllowed, gameserverQueryTarget, maintenanceActive,
  nextServiceState, noticeEnd, noticePhase, overallState, sortNotices, statusTransition, type StatusState,
} from '../src/status.ts'

const none = { maintenance: false, offAllowed: false }

describe('Serverstatus: Zustand nach einer Prüfung', () => {
  it('Ausfall erst nach drei Fehlversuchen in Folge, vorher bleibt der alte Zustand', () => {
    let st = nextServiceState({ state: 'ok', failCount: 0 }, 'fail', none)
    expect(st).toEqual({ state: 'ok', failCount: 1 })
    st = nextServiceState(st, 'fail', none)
    expect(st.state).toBe('ok')
    st = nextServiceState(st, 'fail', none)
    expect(st).toEqual({ state: 'down', failCount: FAILS_UNTIL_DOWN })
    expect(nextServiceState(st, 'ok', none)).toEqual({ state: 'ok', failCount: 0 })
  })
  it('langsam sofort, gescheiterte Prüfung ist kein Ausfall', () => {
    expect(nextServiceState({ state: 'ok', failCount: 0 }, 'slow', none).state).toBe('slow')
    expect(nextServiceState({ state: 'ok', failCount: 2 }, 'unknown', none)).toEqual({ state: 'unknown', failCount: 0 })
  })
  it('Wartung zeigt „Wartung“, auch wenn der Dienst antwortet; ohne Einsatz ist aus normal', () => {
    expect(nextServiceState(null, 'ok', { maintenance: true, offAllowed: false }).state).toBe('maint')
    expect(nextServiceState(null, 'fail', { maintenance: true, offAllowed: false }).state).toBe('maint')
    expect(nextServiceState(null, 'fail', { maintenance: false, offAllowed: true }).state).toBe('off')
  })
  it('nach Wartung oder „aus“ zählt die Schonfrist als unbekannt, nicht als betriebsbereit', () => {
    expect(nextServiceState({ state: 'off', failCount: 5 }, 'fail', none)).toEqual({ state: 'down', failCount: 6 })
    expect(nextServiceState({ state: 'maint', failCount: 0 }, 'fail', none)).toEqual({ state: 'unknown', failCount: 1 })
  })
  it('Wechsel für Discord und Glocke', () => {
    expect(statusTransition('ok', 'down')).toBe('down')
    expect(statusTransition('down', 'down')).toBeNull()
    expect(statusTransition('down', 'ok')).toBe('recovered')
    expect(statusTransition('down', 'maint')).toBe('recovered')
    expect(statusTransition(null, 'down')).toBe('down')
  })
})

describe('Serverstatus: Verlauf und Verfügbarkeit', () => {
  const now = new Date('2026-12-07T15:00:00Z')
  it('je Tag der schlimmste Zustand, Tage ohne Messung „n“', () => {
    const days = dailyHistory([
      { at: new Date('2026-12-07T10:00:00Z'), state: 'ok' },
      { at: new Date('2026-12-07T10:01:00Z'), state: 'down' },
      { at: new Date('2026-12-07T10:02:00Z'), state: 'slow' },
      { at: new Date('2026-12-06T22:30:00Z'), state: 'maint' }, // 23:30 Berlin, noch der 06.
      { at: new Date('2026-12-06T23:30:00Z'), state: 'ok' }, // 00:30 Berlin, schon der 07.
    ], now, 3)
    expect(days.map(d => d.date)).toEqual(['2026-12-05', '2026-12-06', '2026-12-07'])
    expect(days.map(d => d.code)).toEqual(['n', 'm', 'd'])
    expect(days[2]).toMatchObject({ downMinutes: 1, slowMinutes: 1 })
  })
  it('Verfügbarkeit ohne Wartung, aus und unbekannt', () => {
    const at = now
    expect(availability([])).toBeNull()
    expect(availability([{ at, state: 'off' }, { at, state: 'maint' }])).toBeNull()
    const list = [...Array.from({ length: 999 }, () => ({ at, state: 'ok' as const })), { at, state: 'down' as const }, { at, state: 'unknown' as const }]
    expect(availability(list)).toBe(99.9)
  })
  it('Gesamtstatus: der schlimmste Dienst, „aus“ ist kein Problem', () => {
    expect(overallState(['ok', 'off'])).toBe('ok')
    expect(overallState(['ok', 'slow', 'maint'])).toBe('maint')
    expect(overallState(['maint', 'down'])).toBe('down')
    expect(overallState(['ok', 'unknown'])).toBe('partial-unknown')
    expect(overallState(['unknown'])).toBe('unknown')
    expect(overallState([])).toBe('unknown')
  })
})

describe('Serverstatus: Meldungen', () => {
  const now = new Date('2026-12-07T15:00:00Z')
  const h = (n: number) => new Date(now.getTime() + n * 3_600_000)
  it('Wartung endet zum geplanten Ende, Störung erst wenn behoben', () => {
    expect(noticePhase({ kind: 'maintenance', startsAt: h(1), endsAt: h(2), resolvedAt: null }, now)).toBe('planned')
    expect(noticePhase({ kind: 'maintenance', startsAt: h(-1), endsAt: h(1), resolvedAt: null }, now)).toBe('active')
    expect(noticePhase({ kind: 'maintenance', startsAt: h(-2), endsAt: h(-1), resolvedAt: null }, now)).toBe('past')
    expect(noticePhase({ kind: 'incident', startsAt: h(-2), endsAt: h(-1), resolvedAt: null }, now)).toBe('active')
    expect(noticePhase({ kind: 'incident', startsAt: h(-2), endsAt: null, resolvedAt: h(-1) }, now)).toBe('past')
    expect(noticeEnd({ kind: 'maintenance', startsAt: h(-2), endsAt: h(-1), resolvedAt: null }, now)).toEqual(h(-1))
    expect(noticeEnd({ kind: 'incident', startsAt: h(-2), endsAt: h(-1), resolvedAt: null }, now)).toBeNull()
  })
  it('Wartung nur für die genannten Dienste', () => {
    const list = [{ kind: 'maintenance' as const, startsAt: h(-1), endsAt: h(1), resolvedAt: null, services: ['gameserver'] }]
    expect(maintenanceActive(list, 'gameserver', now)).toBe(true)
    expect(maintenanceActive(list, 'teamspeak', now)).toBe(false)
  })
  it('Reihenfolge: laufend, geplant (früheste zuerst), vorbei (neueste zuerst)', () => {
    const list = [
      { id: 1, kind: 'incident' as const, startsAt: h(-50), endsAt: null, resolvedAt: h(-49) },
      { id: 2, kind: 'maintenance' as const, startsAt: h(30), endsAt: h(31), resolvedAt: null },
      { id: 3, kind: 'maintenance' as const, startsAt: h(5), endsAt: h(6), resolvedAt: null },
      { id: 4, kind: 'incident' as const, startsAt: h(-1), endsAt: null, resolvedAt: null },
      { id: 5, kind: 'incident' as const, startsAt: h(-10), endsAt: null, resolvedAt: h(-9) },
    ]
    expect(sortNotices(list, now).map(n => n.id)).toEqual([4, 3, 2, 5, 1])
  })
  it('Dauer lesbar', () => {
    expect(formatOutage(18 * 60_000)).toBe('18 min')
    expect(formatOutage(125 * 60_000)).toBe('2 h 05 min')
    expect(formatOutage(3 * 86_400_000)).toBe('3 T 0 h')
  })
})

describe('Serverstatus: Gameserver', () => {
  const now = new Date('2026-12-07T18:00:00Z')
  it('aus ist normal, außer ab 2 h vor Beginn bis zum Ende', () => {
    const m = (start: string, end: string) => ({ startsAt: new Date(start), endsAt: new Date(end) })
    expect(gameserverOffAllowed([], now, 2)).toBe(true)
    expect(gameserverOffAllowed([m('2026-12-07T19:30:00Z', '2026-12-07T22:00:00Z')], now, 2)).toBe(false)
    expect(gameserverOffAllowed([m('2026-12-07T21:00:00Z', '2026-12-07T23:00:00Z')], now, 2)).toBe(true)
    expect(gameserverOffAllowed([m('2026-12-07T16:00:00Z', '2026-12-07T17:59:00Z')], now, 2)).toBe(true)
  })
  it('Abfrage-Port = Spielport + 1', () => {
    expect(gameserverQueryTarget('203.0.113.5:2302')).toEqual({ host: '203.0.113.5', port: 2303 })
    expect(gameserverQueryTarget('arma.example.net')).toEqual({ host: 'arma.example.net', port: 2303 })
    expect(gameserverQueryTarget('')).toBeNull()
    expect(gameserverQueryTarget('a b')).toBeNull()
  })
})

describe('Serverstatus: zusammengefasste Messwerte', () => {
  it('zählt je Stunde zusammengefasste Messungen', () => {
    const now = new Date('2026-12-07T15:00:00Z')
    const at = new Date('2026-12-07T10:00:00Z')
    expect(availability([{ at, state: 'ok', count: 57 }, { at, state: 'down', count: 3 }])).toBe(95)
    expect(dailyHistory([{ at, state: 'down', count: 3 }, { at, state: 'slow', count: 0 }], now, 1)[0]).toMatchObject({ code: 'd', downMinutes: 3, slowMinutes: 0 })
  })
})

describe('headerStatus', () => {
  const now = new Date('2026-12-07T16:00:00Z') // 17:00 Berlin
  const svc = (over: Partial<Record<'teamspeak' | 'gameserver' | 'skilltree' | 'portal', StatusState>> = {}) => ([
    { key: 'teamspeak', label: 'TeamSpeak', state: over.teamspeak ?? 'ok' },
    { key: 'gameserver', label: 'Gameserver', state: over.gameserver ?? 'ok' },
    { key: 'skilltree', label: 'Skilltree', state: over.skilltree ?? 'ok' },
    { key: 'portal', label: 'Portal', state: over.portal ?? 'ok' },
  ] as const)
  const base = { notices: [], planned: [] }

  it('alles läuft: nur Symbol', () => {
    expect(headerStatus({ services: svc(), ...base }, now)).toEqual({ state: 'ok', text: null, sentence: 'Alle Dienste laufen.' })
  })

  it('Ausfall geht vor allem anderen; mehrere werden gezählt', () => {
    expect(headerStatus({ services: svc({ gameserver: 'down', skilltree: 'slow' }), ...base }, now).text).toBe('Gameserver gestört')
    expect(headerStatus({ services: svc({ gameserver: 'down', teamspeak: 'down' }), ...base }, now)).toMatchObject({ state: 'down', text: '2 Dienste gestört' })
  })

  it('laufende Wartung zeigt das Ende in Berliner Zeit', () => {
    const r = headerStatus({ services: svc({ gameserver: 'maint' }), notices: [{ kind: 'maintenance', services: ['gameserver'], endsAt: '2026-12-07T19:30:00Z' }], planned: [] }, now)
    expect(r).toEqual({ state: 'maint', text: 'Wartung bis 20:30', sentence: 'Wartung bis 20:30: Gameserver.' })
  })

  it('langsam, wenn sonst nichts ist', () => {
    expect(headerStatus({ services: svc({ skilltree: 'slow' }), ...base }, now)).toMatchObject({ state: 'slow', text: 'Skilltree langsam' })
  })

  it('geplante Wartung nur innerhalb von 24 Stunden, mit heute/morgen', () => {
    expect(headerStatus({ services: svc(), notices: [], planned: [{ startsAt: '2026-12-07T19:00:00Z' }] }, now)).toMatchObject({ state: 'planned', text: 'Wartung heute 20:00' })
    expect(headerStatus({ services: svc(), notices: [], planned: [{ startsAt: '2026-12-08T09:00:00Z' }] }, now).text).toBe('Wartung morgen 10:00')
    expect(headerStatus({ services: svc(), notices: [], planned: [{ startsAt: '2026-12-09T19:00:00Z' }] }, now).text).toBeNull()
  })

  it('fehlende Prüfung ist kein Alarm', () => {
    expect(headerStatus({ services: svc({ teamspeak: 'unknown' }), ...base }, now)).toMatchObject({ state: 'partial-unknown', text: null })
    expect(headerStatus({ services: [], ...base }, now)).toMatchObject({ state: 'unknown', text: null })
  })
})

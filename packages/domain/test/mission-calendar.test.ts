import { describe, expect, it } from 'vitest'
import { isoWeek, localRange, normalizeMissionCalendarSettings, pastKind, planStats, planUntil, slotError, statKind } from '../src/mission-calendar.ts'

const ctx = (extra: Partial<Parameters<typeof slotError>[1]> = {}) => ({
  today: '2030-06-01',
  until: '2030-08-31',
  blockedDays: new Set(['2030-06-15']),
  occupants: [{ key: 'p1', planId: 1, label: '„Muster“ 19:00–23:00', range: localRange('2030-06-08', '19:00', '23:00')! }],
  ...extra,
})

describe('Kalender zur Missionsvorplanung (WUN-49)', () => {
  it('Zeitraum: Ende ≤ Beginn endet am nächsten Tag, gleich = ungültig', () => {
    const [a, b] = localRange('2030-06-08', '20:00', '00:30')!
    expect(b - a).toBe(270)
    expect(localRange('2030-06-08', '19:00', '19:00')).toBeNull()
    expect(localRange('2030-06-08', '25:00', '23:00')).toBeNull()
  })

  it('mehrere Einträge je Tag, aber ohne Überschneidung', () => {
    expect(slotError({ day: '2030-06-08', start: '14:00', end: '17:00' }, ctx())).toBeNull()
    expect(slotError({ day: '2030-06-08', start: '18:00', end: '19:00' }, ctx())).toBeNull()
    expect(slotError({ day: '2030-06-08', start: '22:00', end: '23:30' }, ctx())).toMatch(/Überschneidung mit „Muster“/)
    // der eigene Eintrag zählt beim Verschieben nicht
    expect(slotError({ day: '2030-06-08', start: '20:00', end: '23:30' }, ctx({ skipPlanIds: [1] }))).toBeNull()
    // über Mitternacht in den nächsten Tag hinein
    expect(slotError({ day: '2030-06-07', start: '22:00', end: '19:30' }, ctx())).toMatch(/Überschneidung/)
  })

  it('Vergangenheit, Freigabegrenze und Sperrtag', () => {
    expect(slotError({ day: '2030-05-31', start: '19:00', end: '23:00' }, ctx())).toMatch(/Vergangenheit/)
    expect(slotError({ day: '2030-09-01', start: '19:00', end: '23:00' }, ctx())).toMatch(/freigegeben/)
    expect(slotError({ day: '2030-06-15', start: '19:00', end: '23:00' }, ctx())).toMatch(/Sperrtag/)
    expect(slotError({ day: '2030-02-30', start: '19:00', end: '23:00' }, ctx())).toMatch(/gültiges Datum/)
  })

  it('Grenze: gespeichert oder 90 Tage ab heute', () => {
    expect(planUntil(normalizeMissionCalendarSettings({ until: '2031-12-31' }), '2030-06-01')).toBe('2031-12-31')
    expect(planUntil(normalizeMissionCalendarSettings({ until: 'kaputt' }), '2030-06-01')).toBe('2030-08-30')
  })

  it('Vergangenes: Grün durchgeführt, Rot nicht durchgeführt/abgebrochen, Blau geplant', () => {
    const today = '2030-06-01'
    expect(pastKind({ day: '2030-05-01', status: 'approved', mission: { status: 'ended', aborted: false } }, today)).toBe('done')
    expect(pastKind({ day: '2030-05-01', status: 'approved', mission: { status: 'published', aborted: true } }, today)).toBe('aborted')
    expect(pastKind({ day: '2030-05-01', status: 'cancelled', mission: null }, today)).toBe('failed')
    expect(pastKind({ day: '2030-05-01', status: null, mission: { status: 'cancelled', aborted: false } }, today)).toBe('failed')
    expect(pastKind({ day: '2030-05-01', status: 'approved', mission: null }, today)).toBe('planned')
    expect(pastKind({ day: '2030-06-01', status: 'approved', mission: null }, today)).toBeNull()
    expect(pastKind({ day: '2030-05-01', status: 'rejected', mission: null }, today)).toBeNull()
  })

  it('Statistik je Hauptzeus, „Als Bauer“ nur ohne Doppelzählung', () => {
    const today = '2030-06-01'
    expect(statKind({ day: '2030-07-01', status: 'approved', mission: null }, today)).toBe('upcoming')
    expect(statKind({ day: '2030-07-01', status: 'pending', mission: null }, today)).toBe('pending')
    const rows = planStats([
      { day: '2030-05-01', type: 'main_event', zeus: 'Muster', builder: 'Probe', kind: 'done' },
      { day: '2030-05-08', type: 'main_event', zeus: 'Muster', builder: 'Muster', kind: 'aborted' },
      { day: '2030-07-01', type: 'drill', zeus: 'Probe', builder: null, kind: 'pending' },
    ])
    expect(rows[0]).toMatchObject({ name: 'Muster', done: 1, aborted: 1, total: 2, builder: 0 })
    expect(rows[1]).toMatchObject({ name: 'Probe', pending: 1, builder: 1, total: 1 })
  })

  it('Kalenderwoche nach ISO 8601', () => {
    expect(isoWeek('2027-01-01')).toBe(53)
    expect(isoWeek('2027-01-04')).toBe(1)
    expect(isoWeek('2026-12-13')).toBe(50)
  })
})

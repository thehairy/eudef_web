import { describe, expect, it } from 'vitest'
import {
  berlinDate,
  berlinDateTimeToUtc,
  berlinOffsetMinutes,
  formatGermanDate,
  hoursBetween,
  missionEnd,
  parseGermanDate,
} from '../src/time.ts'

describe('Berliner Zeit ↔ UTC', () => {
  it('Winterzeit: 19:00 Berlin = 18:00 UTC', () => {
    expect(berlinDateTimeToUtc('2026-12-04', '19:00').toISOString()).toBe('2026-12-04T18:00:00.000Z')
  })

  it('Sommerzeit: 19:00 Berlin = 17:00 UTC', () => {
    expect(berlinDateTimeToUtc('2026-07-04', '19:00').toISOString()).toBe('2026-07-04T17:00:00.000Z')
  })

  it('Offset 60 im Winter, 120 im Sommer', () => {
    expect(berlinOffsetMinutes(new Date('2026-01-15T12:00:00Z'))).toBe(60)
    expect(berlinOffsetMinutes(new Date('2026-07-15T12:00:00Z'))).toBe(120)
  })

  it('Lücke im März: 02:30 gibt es nicht und wird nach vorn geschoben', () => {
    // 29.03.2026: 02:00 → 03:00
    expect(berlinDateTimeToUtc('2026-03-29', '02:30').toISOString()).toBe('2026-03-29T01:30:00.000Z')
  })

  it('Doppelte Stunde im Oktober: 02:30 nimmt die erste (Sommerzeit)', () => {
    // 25.10.2026: 03:00 → 02:00
    expect(berlinDateTimeToUtc('2026-10-25', '02:30').toISOString()).toBe('2026-10-25T00:30:00.000Z')
  })

  it('Kalendertag in Berlin', () => {
    expect(berlinDate(new Date('2026-12-04T23:30:00Z'))).toBe('2026-12-05')
  })
})

describe('Missionsende', () => {
  it('am selben Tag', () => {
    const start = berlinDateTimeToUtc('2026-12-04', '19:00')
    const end = missionEnd(start, '23:00')
    expect(end.toISOString()).toBe('2026-12-04T22:00:00.000Z')
    expect(hoursBetween(start, end)).toBe(4)
  })

  it('nach Mitternacht zählt das Ende zum nächsten Tag', () => {
    const start = berlinDateTimeToUtc('2026-12-04', '21:00')
    const end = missionEnd(start, '00:30')
    expect(end.toISOString()).toBe('2026-12-04T23:30:00.000Z')
    expect(hoursBetween(start, end)).toBe(3.5)
  })

  it('über die Zeitumstellung im Oktober: echte Dauer ist eine Stunde länger', () => {
    const start = berlinDateTimeToUtc('2026-10-24', '22:00')
    const end = missionEnd(start, '03:00')
    expect(hoursBetween(start, end)).toBe(6)
  })

  it('über die Zeitumstellung im März: echte Dauer ist eine Stunde kürzer', () => {
    const start = berlinDateTimeToUtc('2026-03-28', '22:00')
    const end = missionEnd(start, '03:00')
    expect(hoursBetween(start, end)).toBe(4)
  })
})

describe('Deutsche Datumstexte', () => {
  it('liest TT.MM.JJJJ', () => {
    expect(parseGermanDate('04.12.2026')).toBe('2026-12-04')
    expect(parseGermanDate('7.5.2025')).toBe('2025-05-07')
  })

  it('Platzhalter und Unsinn ergeben null', () => {
    expect(parseGermanDate('dd.mm.yyyy')).toBeNull()
    expect(parseGermanDate('30.12.1899')).toBeNull()
    expect(parseGermanDate('2022')).toBeNull()
    expect(parseGermanDate('31.02.2026')).toBeNull()
    expect(parseGermanDate('')).toBeNull()
    expect(parseGermanDate(null)).toBeNull()
  })

  it('formatiert zurück', () => {
    expect(formatGermanDate('2026-12-04')).toBe('04.12.2026')
  })
})

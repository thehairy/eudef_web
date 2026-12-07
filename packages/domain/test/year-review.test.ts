import { describe, expect, it } from 'vitest'
import { average, callsignOf, defaultYearReviewSettings, hoursAsDays, longestStreak, normalizeYearReviewSettings, playerType, sideLabel, yearReviewVisible } from '../src/year-review.ts'

const base = { mainShare: 0.5, streak: 2, roles: 3, topRoleShare: 0.3, maps: 3, lateNights: 0, joinedThisYear: false, operations: 10 }

describe('Jahresrückblick: Einstellungen', () => {
  it('Standard im Dezember: laufendes Jahr, aus, 20.12. bis 10.01.', () => {
    const d = defaultYearReviewSettings('2026-12-07')
    expect(d).toMatchObject({ enabled: false, year: 2026, showFrom: '2026-12-20', showUntil: '2027-01-10', designs: ['akte', 'abspann'] })
  })
  it('Standard im Januar: Vorjahr', () => {
    expect(defaultYearReviewSettings('2027-01-05').year).toBe(2026)
  })
  it('Ungültiges fällt auf den Standard zurück, Standard-Design muss freigegeben sein', () => {
    const st = normalizeYearReviewSettings({ enabled: true, year: 1, designs: ['akte', 'quatsch'], defaultDesign: 'abspann', chapters: { zeus: false }, showFrom: '2026-12-24', showUntil: '2026-12-01', minOperations: -3 }, '2026-12-07')
    expect(st.year).toBe(2026)
    expect(st.designs).toEqual(['akte'])
    expect(st.defaultDesign).toBe('akte')
    expect(st.chapters.zeus).toBe(false)
    expect(st.chapters.compare).toBe(true)
    expect(st.showUntil).toBe('2026-12-24')
    expect(st.minOperations).toBe(3)
  })
  it('sichtbar nur eingeschaltet und im Zeitraum', () => {
    const st = { ...defaultYearReviewSettings('2026-12-07'), enabled: true }
    expect(yearReviewVisible(st, '2026-12-19')).toBe(false)
    expect(yearReviewVisible(st, '2026-12-20')).toBe(true)
    expect(yearReviewVisible(st, '2027-01-10')).toBe(true)
    expect(yearReviewVisible({ ...st, enabled: false }, '2026-12-24')).toBe(false)
  })
})

describe('Jahresrückblick: Zahlen', () => {
  it('Durchschnitt auf eine Stelle', () => {
    expect(average([1, 2, 2])).toBe(1.7)
    expect(average([])).toBe(0)
  })
  it('längste Serie über Hauptevents nach Datum', () => {
    const ev = [{ id: 1, date: '2026-01-02' }, { id: 2, date: '2026-01-09' }, { id: 3, date: '2026-01-16' }, { id: 4, date: '2026-01-23' }, { id: 5, date: '2026-01-30' }] as const
    expect(longestStreak(ev, new Set([1, 3, 4, 5]))).toEqual({ length: 3, from: '2026-01-16', to: '2026-01-30' })
    expect(longestStreak(ev, new Set())).toEqual({ length: 0, from: null, to: null })
  })
  it('Spielertyp in fester Reihenfolge', () => {
    expect(playerType({ ...base, joinedThisYear: true, mainShare: 1, streak: 20 })).toBe('neu')
    expect(playerType({ ...base, mainShare: 0.84, streak: 11 })).toBe('verlaesslich')
    expect(playerType({ ...base, roles: 9 })).toBe('allrounder')
    expect(playerType({ ...base, topRoleShare: 0.6 })).toBe('spezialist')
    expect(playerType({ ...base, maps: 6 })).toBe('kartenkenner')
    expect(playerType({ ...base, lateNights: 3 })).toBe('nachtschwaermer')
    expect(playerType(base)).toBe('stammspieler')
  })
  it('Rufname, Seite, Tage', () => {
    expect(callsignOf('Alpha 1', 1)).toBe('Alpha 1-2')
    expect(callsignOf('', 0)).toBe('')
    expect(sideLabel('West')).toBe('BLUFOR')
    expect(sideLabel('opfor')).toBe('OPFOR')
    expect(sideLabel('GUER')).toBe('INDFOR')
    expect(sideLabel('?')).toBe(null)
    expect(hoursAsDays(142)).toBe('5 Tage und 22 Stunden')
    expect(hoursAsDays(23)).toBe(null)
  })
})

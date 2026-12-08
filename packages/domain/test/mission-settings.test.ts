import { describe, expect, it } from 'vitest'
import { DEFAULT_MISSION_SETTINGS, missionSettingsErrors, normalizeMissionSettings, offsetText, slotsLocked, splitMinutes } from '../src/index.ts'

describe('Missions-Einstellungen', () => {
  it('Standard und Normalisierung', () => {
    expect(normalizeMissionSettings(null)).toEqual(DEFAULT_MISSION_SETTINGS)
    expect(normalizeMissionSettings({ up1Before: 120, up2Before: 30, lockSlotsWhenRunning: false })).toEqual({ up1Before: 120, up2Before: 30, lockSlotsWhenRunning: false })
    // 2nd UP vor 1st UP → beide auf Standard
    expect(normalizeMissionSettings({ up1Before: 30, up2Before: 120 })).toEqual(DEFAULT_MISSION_SETTINGS)
    expect(normalizeMissionSettings({ up1Before: -5, up2Before: 'x' })).toEqual(DEFAULT_MISSION_SETTINGS)
  })

  it('Prüfung beim Speichern', () => {
    expect(missionSettingsErrors(DEFAULT_MISSION_SETTINGS)).toEqual([])
    expect(missionSettingsErrors({ up1Before: 60, up2Before: 120, lockSlotsWhenRunning: true })).toHaveLength(1)
    expect(missionSettingsErrors({ up1Before: 31 * 1440, up2Before: 0, lockSlotsWhenRunning: true })).toHaveLength(1)
  })

  it('Vorlauf als Text', () => {
    expect(splitMinutes(1530)).toEqual({ days: 1, hours: 1, minutes: 30 })
    expect(offsetText(4320)).toBe('3 Tage')
    expect(offsetText(1500)).toBe('1 Tag 1 Std.')
    expect(offsetText(0)).toBe('zum Beginn')
  })

  it('Slots ab Missionsbeginn gesperrt, wenn eingeschaltet', () => {
    const m = { startsAt: new Date('2026-12-18T19:00:00Z') }
    expect(slotsLocked(m, new Date('2026-12-18T18:59:00Z'))).toBe(false)
    expect(slotsLocked(m, new Date('2026-12-18T19:00:00Z'))).toBe(true)
    expect(slotsLocked(m, new Date('2026-12-19T19:00:00Z'))).toBe(true)
    expect(slotsLocked(m, new Date('2026-12-18T20:00:00Z'), { lockSlotsWhenRunning: false })).toBe(false)
  })
})

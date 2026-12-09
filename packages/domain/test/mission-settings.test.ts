import { describe, expect, it } from 'vitest'
import { autoCloseAt, autoCloseDue, DEFAULT_MISSION_SETTINGS, missionClosed, missionRunning, missionSettingsErrors, normalizeMissionSettings, offsetText, overtimeMinutes, slotsLocked, splitMinutes } from '../src/index.ts'

describe('Missions-Einstellungen', () => {
  it('Standard und Normalisierung', () => {
    expect(normalizeMissionSettings(null)).toEqual(DEFAULT_MISSION_SETTINGS)
    expect(normalizeMissionSettings({ up1Before: 120, up2Before: 30, lockSlotsWhenRunning: false })).toEqual({ ...DEFAULT_MISSION_SETTINGS, up1Before: 120, up2Before: 30, lockSlotsWhenRunning: false })
    // 2nd UP vor 1st UP → beide auf Standard
    expect(normalizeMissionSettings({ up1Before: 30, up2Before: 120 })).toEqual(DEFAULT_MISSION_SETTINGS)
    expect(normalizeMissionSettings({ up1Before: -5, up2Before: 'x' })).toEqual(DEFAULT_MISSION_SETTINGS)
    // Standard: Leitung beendet selbst
    expect(DEFAULT_MISSION_SETTINGS.autoClose).toBe(false)
    expect(normalizeMissionSettings({ autoClose: true, autoCloseAfter: 30 })).toMatchObject({ autoClose: true, autoCloseAfter: 30 })
    expect(normalizeMissionSettings({ autoClose: true, autoCloseAfter: 25 * 60 }).autoCloseAfter).toBe(DEFAULT_MISSION_SETTINGS.autoCloseAfter)
  })

  it('Prüfung beim Speichern', () => {
    expect(missionSettingsErrors(DEFAULT_MISSION_SETTINGS)).toEqual([])
    const d = DEFAULT_MISSION_SETTINGS
    expect(missionSettingsErrors({ ...d, up1Before: 60, up2Before: 120 })).toHaveLength(1)
    expect(missionSettingsErrors({ ...d, up1Before: 31 * 1440, up2Before: 0 })).toHaveLength(1)
    expect(missionSettingsErrors({ ...d, autoCloseAfter: -1 })).toHaveLength(1)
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

  describe('Missionsende', () => {
    const m = { status: 'published', startsAt: new Date('2026-12-18T19:00:00Z'), endsAt: new Date('2026-12-18T23:00:00Z'), closedAt: null as Date | null }
    const at = (iso: string) => new Date(iso)

    it('läuft über das geplante Ende hinaus, bis sie abgeschlossen ist', () => {
      expect(missionRunning(m, at('2026-12-18T18:59:00Z'))).toBe(false)
      expect(missionRunning(m, at('2026-12-18T22:00:00Z'))).toBe(true)
      expect(missionRunning(m, at('2026-12-18T23:30:00Z'))).toBe(true)
      expect(overtimeMinutes(m, at('2026-12-18T23:23:30Z'))).toBe(23)
      expect(overtimeMinutes(m, at('2026-12-18T22:00:00Z'))).toBe(0)
      const closed = { ...m, closedAt: at('2026-12-18T23:10:00Z') }
      expect(missionClosed(closed, at('2026-12-18T23:10:00Z'))).toBe(true)
      expect(missionRunning(closed, at('2026-12-18T23:30:00Z'))).toBe(false)
      expect(overtimeMinutes(closed, at('2026-12-18T23:30:00Z'))).toBe(0)
      expect(missionClosed({ ...m, status: 'ended' }, at('2026-12-18T20:00:00Z'))).toBe(true)
      expect(missionClosed({ ...m, status: 'cancelled' }, at('2026-12-18T20:00:00Z'))).toBe(true)
    })

    it('automatisch abschließen nur, wenn eingeschaltet, X Minuten nach dem geplanten Ende', () => {
      const auto = { autoClose: true, autoCloseAfter: 30 }
      expect(autoCloseAt(m, { autoClose: false, autoCloseAfter: 30 })).toBeNull()
      expect(autoCloseAt(m, auto)).toEqual(at('2026-12-18T23:30:00Z'))
      expect(autoCloseDue(m, at('2026-12-18T23:29:00Z'), auto)).toBe(false)
      expect(autoCloseDue(m, at('2026-12-18T23:30:00Z'), auto)).toBe(true)
      expect(autoCloseDue({ ...m, closedAt: at('2026-12-18T23:05:00Z') }, at('2026-12-19T00:00:00Z'), auto)).toBe(false)
      expect(autoCloseDue({ ...m, status: 'draft' }, at('2026-12-19T00:00:00Z'), auto)).toBe(false)
    })
  })
})

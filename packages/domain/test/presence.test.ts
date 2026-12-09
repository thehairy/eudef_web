import { describe, expect, it } from 'vitest'
import { presenceBucket, presenceDevice, presenceMissionId, presencePath, presenceSettings, presenceState } from '../src/presence.ts'

const now = new Date('2026-12-06T20:00:00Z')
const ago = (min: number) => new Date(now.getTime() - min * 60_000)

describe('Online-Status im Portal', () => {
  it('online bei Herzschlag und Eingabe in den letzten fünf Minuten', () => {
    expect(presenceState({ lastSeenAt: ago(0.5), lastActiveAt: ago(4.9) }, now)).toBe('online')
  })
  it('abwesend, wenn das Fenster offen ist, aber seit über fünf Minuten nichts passiert', () => {
    expect(presenceState({ lastSeenAt: ago(0.5), lastActiveAt: ago(5.1) }, now)).toBe('idle')
    expect(presenceState({ lastSeenAt: ago(1), lastActiveAt: null }, now)).toBe('idle')
  })
  it('offline, wenn der Herzschlag über drei Minuten ausbleibt oder nie kam', () => {
    expect(presenceState({ lastSeenAt: ago(3.1), lastActiveAt: ago(3.1) }, now)).toBe('offline')
    expect(presenceState({ lastSeenAt: null, lastActiveAt: null }, now)).toBe('offline')
  })
})

describe('11 Im Portal: Pfad, Gerät, Viertelstunde', () => {
  it('ersetzt Kennungen außer bei Missionen und schneidet Abfrage ab', () => {
    expect(presencePath('/portal/mitglieder/42?tab=hours')).toBe('/portal/mitglieder/:id')
    expect(presencePath('/portal/missionen/17#slots')).toBe('/portal/missionen/17')
    expect(presencePath('/portal/missionen/17/')).toBe('/portal/missionen/17')
    expect(presencePath('/portal')).toBe('/portal')
    expect(presencePath('/entwickler/tickets')).toBe('/entwickler/tickets')
    expect(presencePath('/impressum')).toBeNull()
    expect(presencePath('https://example.invalid/portal')).toBeNull()
    expect(presenceMissionId('/portal/missionen/17')).toBe(17)
    expect(presenceMissionId('/portal/mitglieder/:id')).toBeNull()
  })
  it('erkennt Gerät, Browser und System', () => {
    expect(presenceDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1', true, 390))
      .toEqual({ device: 'phone', browser: 'Safari', os: 'iOS' })
    expect(presenceDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0', false, 1920))
      .toEqual({ device: 'desktop', browser: 'Edge', os: 'Windows' })
    expect(presenceDevice('Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', true, 800))
      .toEqual({ device: 'tablet', browser: 'Chrome', os: 'Android' })
    expect(presenceDevice('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0', false, 1920))
      .toEqual({ device: 'desktop', browser: 'Firefox', os: 'Linux' })
  })
  it('rundet auf die Viertelstunde und liest Einstellungen robust', () => {
    expect(presenceBucket(new Date('2026-12-09T20:14:59.999Z')).toISOString()).toBe('2026-12-09T20:00:00.000Z')
    expect(presenceBucket(new Date('2026-12-09T20:15:00.000Z')).toISOString()).toBe('2026-12-09T20:15:00.000Z')
    expect(presenceSettings(null)).toEqual({ place: true, log: true })
    expect(presenceSettings({ place: false, log: 'x' })).toEqual({ place: false, log: true })
  })
})

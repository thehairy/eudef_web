import { describe, expect, it } from 'vitest'
import { presenceState } from '../src/presence.ts'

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

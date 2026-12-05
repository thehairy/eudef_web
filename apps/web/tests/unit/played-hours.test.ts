import { describe, expect, it } from 'vitest'
import { playedHours } from '../../server/lib/people.ts'

const at = (h: string) => new Date(`2026-01-10T${h}:00.000Z`)

describe('Gespielte Stunden im Kopf der Akte', () => {
  it('nimmt die Missionsdauer ohne Faktor und Abzug', () => {
    expect(playedHours({ duration: 4, startsAt: null, endsAt: null, partial: false, arrivedAt: null, leftAt: null })).toBe(4)
  })
  it('ohne Dauer: Zeit zwischen Beginn und Ende', () => {
    expect(playedHours({ duration: null, startsAt: at('18:00'), endsAt: at('21:30'), partial: false, arrivedAt: null, leftAt: null })).toBe(3.5)
  })
  it('anteilig: Kommen bis Gehen, begrenzt auf die Missionszeit', () => {
    expect(playedHours({ duration: 4, startsAt: at('18:00'), endsAt: at('22:00'), partial: true, arrivedAt: at('19:15'), leftAt: at('23:00') })).toBe(2.75)
  })
})

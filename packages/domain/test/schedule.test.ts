import { describe, expect, it } from 'vitest'
import { normalizeSchedule, scheduleErrors, scheduleTimes } from '../src/missions/schedule.ts'

describe('Ablauf einer Mission', () => {
  it('kein Array heißt Standard, ungültige Schritte fallen weg', () => {
    expect(normalizeSchedule(undefined)).toBeNull()
    expect(normalizeSchedule(null)).toBeNull()
    expect(normalizeSchedule([{ at: '-30', title: ' Joinen ', text: '' }, { at: 'irgendwann', title: 'X' }, { at: '0', title: '' }]))
      .toEqual([{ at: '-30', title: 'Joinen', text: '' }])
    expect(normalizeSchedule([])).toEqual([])
  })

  it('meldet Fehler mit Schrittnummer', () => {
    expect(scheduleErrors([{ at: '0', title: 'Briefing', text: '' }, { at: 'x', title: '', text: '' }])).toEqual([
      'Ablauf, Schritt 2: Zeitpunkt „x“ verstehe ich nicht (z. B. -30, 0, +15, Ende).',
      'Ablauf, Schritt 2: Titel fehlt.',
    ])
  })

  it('rechnet Uhrzeiten von Beginn und Ende und sortiert', () => {
    const start = new Date('2026-12-12T18:00:00Z')
    const end = new Date('2026-12-12T22:00:00Z')
    const t = scheduleTimes([
      { at: 'Ende', title: 'AAR', text: '' },
      { at: '0', title: 'Briefing', text: '' },
      { at: '-30', title: 'Joinen', text: '' },
    ], start, end)
    expect(t.map(x => [x.title, x.at.toISOString()])).toEqual([
      ['Joinen', '2026-12-12T17:30:00.000Z'],
      ['Briefing', '2026-12-12T18:00:00.000Z'],
      ['AAR', '2026-12-12T22:00:00.000Z'],
    ])
  })
})

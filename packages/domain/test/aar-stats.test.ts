import { describe, expect, it } from 'vitest'
import {
  type AarQuestion, choiceSpreads, durationStats, EMPTY_CONDITIONS, personTracking, previousValues, questionTrends, type StatAnswer, type StatEvent,
} from '../src/index.ts'

const q = (id: number, over: Partial<AarQuestion> = {}): AarQuestion => ({
  id, key: `q${id}`, section: 'mission', label: `Frage ${id}`, hint: '', type: 'scale', target: 'none', required: true, inStats: true,
  restricted: false, options: [], conditions: { ...EMPTY_CONDITIONS }, sort: id, active: true, ...over,
})
const ev = (aarId: number, date: string, type: StatEvent['type'] = 'main_event'): StatEvent => ({ aarId, operationId: aarId + 100, title: `Event ${aarId}`, date, type })
const a = (aarId: number, questionId: number, value: number | null, over: Partial<StatAnswer> = {}): StatAnswer => ({
  aarId, questionId, authorId: 1, targetId: null, value, text: '', memberId: null, ...over,
})

describe('AAR-Statistik: Verlauf', () => {
  it('Mittelwert je Event in Datumsreihenfolge, Ja/Nein als Ja-Anteil, Fragen ohne „in Statistik“ fehlen', () => {
    const qs = [q(1), q(2, { type: 'yesno' }), q(3, { inStats: false }), q(4, { type: 'text' })]
    const events = [ev(2, '2026-11-08'), ev(1, '2026-11-01')]
    const answers = [a(1, 1, 4), a(1, 1, 5), a(2, 1, 3), a(1, 2, 1), a(1, 2, 0), a(1, 2, 1), a(1, 2, 1), a(1, 3, 5)]
    const t = questionTrends(qs, events, answers)
    expect(t.map(x => x.questionId)).toEqual([1, 2])
    expect(t[0]!.points.map(p => [p.aarId, p.value, p.n])).toEqual([[1, 4.5, 2], [2, 3, 1]])
    expect(t[0]!.overall).toBe(4)
    expect(t[1]!.unit).toBe('%')
    expect(t[1]!.points[0]!.value).toBe(75)
  })

  it('Offduty zählt nur bei Fragen je Zeus', () => {
    const qs = [q(1), q(2, { target: 'each_zeus' })]
    const events = [ev(1, '2026-11-01', 'off_duty')]
    const answers = [a(1, 1, 2), a(1, 2, 5, { targetId: 9 })]
    expect(questionTrends(qs, events, answers).map(x => x.questionId)).toEqual([2])
  })

  it('Auswahl: Verteilung über den Zeitraum, unbekannte Texte hinten', () => {
    const qs = [q(1, { type: 'choice', options: ['Zu leicht', 'Passt', 'Zu schwer'] })]
    const answers = [a(1, 1, null, { text: 'Passt' }), a(2, 1, null, { text: 'Passt' }), a(2, 1, null, { text: 'Alt' })]
    const [c] = choiceSpreads(qs, [ev(1, '2026-11-01'), ev(2, '2026-11-08')], answers)
    expect(c!.options).toEqual([{ label: 'Zu leicht', n: 0 }, { label: 'Passt', n: 2 }, { label: 'Zu schwer', n: 0 }, { label: 'Alt', n: 1 }])
    expect([c!.n, c!.events]).toEqual([3, 2])
  })

  it('Vergleich: letztes früheres Event derselben Art mit Antworten auf die Frage', () => {
    const qs = [q(1), q(2)]
    const cur = ev(4, '2026-11-22')
    const history = [ev(1, '2026-11-01'), ev(2, '2026-11-08'), ev(3, '2026-11-15', 'drill'), ev(5, '2026-11-29')]
    const answers = [a(1, 1, 2), a(1, 2, 4), a(2, 1, 5), a(3, 1, 1), a(5, 1, 1)]
    const m = previousValues(qs, cur, history, answers)
    expect(m.get(1)?.value).toBe(5)
    expect(m.get(1)?.event.aarId).toBe(2)
    /* Frage 2 hat im letzten Hauptevent keine Antwort: das davor zählt */
    expect(m.get(2)?.event.aarId).toBe(1)
  })
})

describe('AAR-Statistik: Tracking einer Person', () => {
  const qs = [
    q(1, { target: 'each_zeus' }),
    q(2, { section: 'lead', target: 'lead_up' }),
    q(3, { section: 'players', target: 'group' }),
    q(4, { section: 'players', target: 'group', type: 'text', inStats: false }),
    q(5, { section: 'players', type: 'person', key: 'best' }),
    q(6, { section: 'players', type: 'person', key: 'worst', restricted: true }),
  ]
  const events = [ev(1, '2026-11-01'), ev(2, '2026-11-08')]
  const me = 7
  const answers = [
    a(1, 1, 4, { targetId: me, authorId: 1 }), a(1, 1, 5, { targetId: me, authorId: 2 }), a(2, 1, 3, { targetId: me, authorId: 3 }),
    a(1, 2, 5, { targetId: me, authorId: 1 }), a(1, 2, 4, { targetId: me, authorId: 2 }),
    a(1, 3, 4, { targetId: me, authorId: 1 }), a(1, 3, 4, { targetId: me, authorId: 2 }), a(1, 3, 2, { targetId: me, authorId: 3 }),
    a(1, 4, null, { targetId: me, authorId: 3, text: 'Ruhig geblieben' }),
    a(2, 3, 5, { targetId: me, authorId: 1 }),
    a(2, 4, null, { targetId: me, authorId: 1, text: 'Zu laut' }),
    a(1, 5, null, { memberId: me, authorId: 4 }), a(2, 6, null, { memberId: me, authorId: 5 }),
    a(1, 1, 1, { targetId: 99 }),
  ]

  it('Anonym: Mittelwerte erst ab 3 verschiedenen Bewertern, Freitexte nur aus Events mit genug Bewertern', () => {
    const v = personTracking(me, qs, events, answers, { anonymous: true, seeRestricted: false })
    expect(v.map(x => x.role)).toEqual(['zeus', 'lead', 'player'])
    const zeus = v[0]!.rows[0]!
    expect([zeus.hidden, zeus.avg, zeus.n, zeus.events]).toEqual([false, 4, 3, 2])
    const lead = v[1]!.rows[0]!
    expect([lead.hidden, lead.avg, lead.n]).toEqual([true, null, 2])
    const player = v[2]!
    expect(player.rows[0]!.avg).toBe(3.8)
    /* Event 1: 3 Bewerter in der Gruppe → Text sichtbar; Event 2: nur 1 → zurückgehalten */
    expect(player.texts.map(t => t.text)).toEqual(['Ruhig geblieben'])
    expect(player.votes).toEqual([{ key: 'best', label: 'Frage 5', n: 1 }])
  })

  it('Führung mit Namen-Recht: alles sichtbar, schlechtester Spieler nur mit Recht', () => {
    const v = personTracking(me, qs, events, answers, { anonymous: false, seeRestricted: true })
    expect(v[1]!.rows[0]!.avg).toBe(4.5)
    expect(v[2]!.texts).toHaveLength(2)
    expect(v[2]!.votes.map(x => x.key)).toEqual(['best', 'worst'])
  })
})

describe('durationStats', () => {
  const op = (operationId: number, date: string, hours: number) => ({ operationId, title: `E${operationId}`, date, hours })

  it('Mittelwert, Median, kürzester und längster Einsatz; ohne Dauer zählt nicht', () => {
    const d = durationStats([op(1, '2026-01-03', 3), op(2, '2026-01-10', 4.5), op(3, '2026-03-01', 2), op(4, '2026-03-08', 0), op(5, '2026-03-15', 3.5)])
    expect(d.n).toBe(4)
    expect(d.avg).toBe(3.3)
    expect(d.median).toBe(3.3)
    expect(d.shortest?.operationId).toBe(3)
    expect(d.longest?.operationId).toBe(2)
  })

  it('Ø je Monat lückenlos, Monate ohne Einsatz mit n = 0', () => {
    const d = durationStats([op(1, '2025-12-20', 3), op(2, '2026-02-07', 4), op(3, '2026-02-14', 5)])
    expect(d.months).toEqual([
      { month: '2025-12', avg: 3, n: 1 },
      { month: '2026-01', avg: null, n: 0 },
      { month: '2026-02', avg: 4.5, n: 2 },
    ])
  })

  it('Verteilung in ganzen Stunden, ab dem sechsten Schritt offen', () => {
    expect(durationStats([op(1, '2026-01-01', 2.5), op(2, '2026-01-02', 3), op(3, '2026-01-03', 3.9)]).buckets)
      .toEqual([{ from: 2, to: 3, n: 1 }, { from: 3, to: 4, n: 2 }])
    const wide = durationStats([op(1, '2026-01-01', 1), op(2, '2026-01-02', 9.5)]).buckets
    expect(wide).toHaveLength(6)
    expect(wide.at(-1)).toEqual({ from: 6, to: null, n: 1 })
  })

  it('leer ohne Einsätze', () => {
    expect(durationStats([])).toMatchObject({ n: 0, avg: null, months: [], buckets: [] })
  })
})

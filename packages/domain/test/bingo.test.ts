import { describe, expect, it } from 'vitest'
import {
  autoRef, BINGO_FREE, BINGO_LINES, bingoFieldProblem, bingoPhase, cardProgress, dealCard, eligibleRefs, fieldRef,
  firstBingo, marksFor, normalizeBingoSettings, parseBingoRef,
} from '../src/bingo.ts'

const pool = (n: number, extra: { id: number, subjectId: number | null }[] = []) =>
  [...Array.from({ length: n }, (_, i) => ({ id: i + 1, subjectId: null })), ...extra]

describe('Missions-Bingo: Einstellungen', () => {
  it('ist ohne Einstellung aus, alle Auto-Felder an', () => {
    expect(normalizeBingoSettings(undefined)).toEqual({ enabled: false, auto: { late_signoff: true, empty_slot: true, ended_early: true } })
  })
  it('übernimmt Auto-Felder einzeln und vergisst alte Einspruch-Zahlen', () => {
    expect(normalizeBingoSettings({ enabled: true, objections: 3, auto: { empty_slot: false } })).toEqual({ enabled: true, auto: { empty_slot: false, late_signoff: true, ended_early: true } })
  })
})

describe('Missions-Bingo: Verweise und Texte', () => {
  it('liest Feld-, Auto- und Freifeld-Verweise', () => {
    expect(parseBingoRef(fieldRef(12))).toEqual({ kind: 'field', id: 12 })
    expect(parseBingoRef(autoRef('empty_slot'))).toEqual({ kind: 'auto', key: 'empty_slot' })
    expect(parseBingoRef(BINGO_FREE)).toEqual({ kind: 'free' })
    expect(parseBingoRef('a:unbekannt')).toBeNull()
    expect(parseBingoRef('x1')).toBeNull()
  })
  it('prüft Länge und Dubletten neuer Felder', () => {
    expect(bingoFieldProblem('ab')).toMatch(/Mindestens/)
    expect(bingoFieldProblem('x'.repeat(61))).toMatch(/Höchstens/)
    expect(bingoFieldProblem('  kein   funk ', ['Kein Funk'])).toMatch(/gibt es schon/)
    expect(bingoFieldProblem('Teamkill', ['Kein Funk'])).toBeNull()
  })
})

describe('Missions-Bingo: Phase', () => {
  const m = { status: 'published', startsAt: new Date('2026-12-11T19:00:00Z'), endsAt: new Date('2026-12-11T22:00:00Z'), closedAt: new Date('2026-12-11T22:00:00Z') as Date | null }
  it('vor Beginn, während, danach', () => {
    expect(bingoPhase(m, new Date('2026-12-11T18:59:00Z'))).toBe('pre')
    expect(bingoPhase(m, new Date('2026-12-11T19:00:00Z'))).toBe('live')
    expect(bingoPhase(m, new Date('2026-12-11T22:00:00Z'))).toBe('over')
    // Überziehung: läuft weiter, bis die Mission abgeschlossen ist
    expect(bingoPhase({ ...m, closedAt: null }, new Date('2026-12-11T22:30:00Z'))).toBe('live')
    expect(bingoPhase({ ...m, status: 'ended' }, new Date('2026-12-11T20:00:00Z'))).toBe('over')
  })
  it('spielt nicht bei Entwürfen und abgesagten Missionen', () => {
    expect(bingoPhase({ ...m, status: 'cancelled' }, new Date('2026-12-11T20:00:00Z'))).toBe('off')
    expect(bingoPhase({ ...m, status: 'draft' }, new Date('2026-12-11T20:00:00Z'))).toBe('off')
  })
})

describe('Missions-Bingo: Karten', () => {
  const players = new Set([1, 2, 3])
  it('nimmt Felder über Mitspieler, aber nie über sich selbst und nie über Nicht-Mitspieler', () => {
    const refs = eligibleRefs(pool(2, [{ id: 10, subjectId: 2 }, { id: 11, subjectId: 1 }, { id: 12, subjectId: 9 }]), players, 1, ['empty_slot'])
    expect(refs).toEqual(['f1', 'f2', 'f10', 'a:empty_slot'])
  })
  it('teilt 24 verschiedene Felder plus freie Mitte aus, gleich bei gleichem Startwert', () => {
    const refs = eligibleRefs(pool(30), players, 1, [])
    const a = dealCard(refs, 42)!
    expect(a).toHaveLength(25)
    expect(a[12]).toBe(BINGO_FREE)
    expect(new Set(a).size).toBe(25)
    expect(dealCard(refs, 42)).toEqual(a)
    expect(dealCard(refs, 43)).not.toEqual(a)
  })
  it('teilt nichts aus, wenn weniger als 24 Felder passen', () => {
    expect(dealCard(eligibleRefs(pool(23), players, 1, []), 1)).toBeNull()
  })
})

describe('Missions-Bingo: Auswertung', () => {
  const cells = dealCard(eligibleRefs(pool(24), new Set([1]), 1, []), 7)!
  it('hat 12 Linien', () => expect(BINGO_LINES).toHaveLength(12))
  it('zählt die beste Linie, die Mitte ist frei', () => {
    expect(cardProgress(cells, new Set()).best).toBe(1)
    const row = [10, 11, 13, 14].map(i => cells[i]!)
    expect(cardProgress(cells, new Set(row.slice(0, 3))).best).toBe(4)
    expect(cardProgress(cells, new Set(row)).line).toEqual([10, 11, 12, 13, 14])
  })
  it('findet die Meldung, mit der die Karte Bingo hat', () => {
    const col = [2, 7, 17, 22].map(i => cells[i]!)
    expect(firstBingo(cells, ['f999', col[0]!, col[1]!, col[2]!, 'f998', col[3]!])).toBe(5)
    expect(firstBingo(cells, col.slice(0, 3))).toBeNull()
  })
})

describe('Missions-Bingo: eigene Abhakungen', () => {
  const reports = [
    { ref: 'f1', by: 1 },
    { ref: 'a:empty_slot', by: null },
    { ref: 'f2', by: 2 },
    { ref: 'f1', by: 2 },
    { ref: 'f3', by: 1 },
  ]
  it('zählt für eine Karte nur eigene und automatische Abhakungen', () => {
    expect(marksFor(reports, 1).map(r => r.ref)).toEqual(['f1', 'a:empty_slot', 'f3'])
    expect(marksFor(reports, 2).map(r => r.ref)).toEqual(['a:empty_slot', 'f2', 'f1'])
    expect(marksFor(reports, 3).map(r => r.ref)).toEqual(['a:empty_slot'])
  })
  it('zählt dasselbe Feld nur einmal', () => {
    expect(marksFor([{ ref: 'a:x', by: null }, { ref: 'a:x', by: null }], 1)).toHaveLength(1)
  })
})

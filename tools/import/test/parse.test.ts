import { describe, expect, it } from 'vitest'
import { cleanRankName, eventTypeFromTitle, inferYear, isCancelledTitle, nameKey, parseDay, parseNumber, parseOperationHeader, parseUnlockCode, slug, splitNames } from '../src/parse.ts'
import { isConstantFormula } from '../src/xlsx.ts'

describe('parseDay', () => {
  it('liest Datumszellen und Texte TT.MM.JJJJ', () => {
    expect(parseDay(new Date('2025-03-16T00:00:00Z'))).toEqual({ day: '2025-03-16', imprecise: false })
    expect(parseDay('17.5.2025')).toEqual({ day: '2025-05-17', imprecise: false })
    expect(parseDay('2025-05-17')).toEqual({ day: '2025-05-17', imprecise: false })
  })

  it('wertet Platzhalter als fehlend und Jahreszahlen als ungenau', () => {
    expect(parseDay('dd.mm.yyyy')).toEqual({ day: null, imprecise: true })
    expect(parseDay(new Date('1899-12-30T00:00:00Z'))).toEqual({ day: null, imprecise: true })
    expect(parseDay('2022')).toEqual({ day: null, imprecise: true })
    expect(parseDay('31.02.2025')).toEqual({ day: null, imprecise: true })
    expect(parseDay(null)).toEqual({ day: null, imprecise: false })
    expect(parseDay('  ')).toEqual({ day: null, imprecise: false })
  })
})

describe('Namen', () => {
  it('trennt mehrere Personen in einer Zelle', () => {
    expect(splitNames('Alpha, Bravo')).toEqual(['Alpha', 'Bravo'])
    expect(splitNames('Alpha/Bravo; Charlie')).toEqual(['Alpha', 'Bravo', 'Charlie'])
    expect(splitNames('Alpha (Bravo)')).toEqual(['Alpha', 'Bravo'])
    expect(splitNames('Alpha, (Bravo, Charlie)')).toEqual(['Alpha', 'Bravo', 'Charlie'])
    expect(splitNames('')).toEqual([])
  })

  it('gleicht Schreibweisen ohne Groß-/Kleinschreibung und Leerzeichen ab', () => {
    expect(nameKey('Kilo 123')).toBe(nameKey('kilo123'))
    expect(nameKey('FooBAR')).toBe(nameKey('foobar'))
    expect(nameKey('Kilo1234')).not.toBe(nameKey('Kilo123'))
  })

  it('bildet Slugs wie die Demo', () => {
    expect(slug('Stv. GrpFhr.')).toBe('stvgrpfhr')
    expect(slug('OPFOR-RPler')).toBe(slug('OPFOR RPler'))
    expect(slug('Präzision')).toBe('prazision')
    expect(slug('Schütze IFV/AFV')).toBe('schutzeifvafv')
  })

  it('entfernt Fußnoten-Sternchen am Rang', () => {
    expect(cleanRankName('Fahnenjunker*')).toBe('Fahnenjunker')
    expect(cleanRankName('Fähnrich**')).toBe('Fähnrich')
  })
})

describe('Einsatzspalten', () => {
  it('liest die Kopfzeilen in allen Varianten', () => {
    expect(parseOperationHeader('21.11.2026: Operation Nord')).toEqual({ dayOfMonth: 21, month: 11, year: 2026, title: 'Operation Nord' })
    expect(parseOperationHeader('16.11.2024 Operation Süd')).toMatchObject({ year: 2024, title: 'Operation Süd' })
    expect(parseOperationHeader('09.08.2025:: OPERATION West')).toMatchObject({ year: 2025, title: 'OPERATION West' })
    expect(parseOperationHeader('27.08 "Im Nebel 2"')).toMatchObject({ dayOfMonth: 27, month: 8, year: null, title: 'Im Nebel 2' })
    expect(parseOperationHeader('02.08:"unter Feuer"')).toMatchObject({ year: null, title: 'unter Feuer' })
    expect(parseOperationHeader('KOPIERVORLAGE!')).toBeNull()
    expect(parseOperationHeader('01.01.2025:')).toBeNull()
  })

  it('leitet das fehlende Jahr aus dem neueren Nachbarn ab', () => {
    const h = parseOperationHeader('27.08 "Im Nebel"')!
    expect(inferYear(h, '2024-10-11')).toBe('2024-08-27')
    expect(inferYear(parseOperationHeader('28.12 Alt')!, '2025-01-03')).toBe('2024-12-28')
    expect(inferYear(h, null)).toBeNull()
  })

  it('erkennt die Art aus dem Titel', () => {
    expect(eventTypeFromTitle('Offduty Silent Frequency')).toBe('off_duty')
    expect(eventTypeFromTitle('OffDuty')).toBe('off_duty')
    expect(eventTypeFromTitle('Manöver Q4 2026')).toBe('drill')
    expect(eventTypeFromTitle('Operation Nord')).toBe('main_event')
    expect(isCancelledTitle('Ausgefallen da Serverprobleme')).toBe(true)
    expect(isCancelledTitle('Operation Ausgefallen')).toBe(false)
  })
})

describe('Freigabe-Codes', () => {
  it('führt NE wie V als verboten, mit Herkunft', () => {
    expect(parseUnlockCode('X')).toEqual({ level: 'X', source: 'X' })
    expect(parseUnlockCode('1-UP')).toEqual({ level: '1', source: '1-UP' })
    expect(parseUnlockCode('2-up')).toEqual({ level: '2', source: '2-UP' })
    expect(parseUnlockCode('V')).toEqual({ level: 'N', source: 'V' })
    expect(parseUnlockCode('NE')).toEqual({ level: 'N', source: 'NE' })
    expect(parseUnlockCode('vielleicht')).toBeNull()
  })
})

describe('Zahlen und Formeln', () => {
  it('liest Zahlen mit Komma und Punkt', () => {
    expect(parseNumber(4.5)).toBe(4.5)
    expect(parseNumber('4,5')).toBe(4.5)
    expect(parseNumber('')).toBeNull()
    expect(parseNumber('abc')).toBeNull()
  })

  it('erkennt Formeln ohne Zellbezug als Eingabe', () => {
    expect(isConstantFormula('300+8+0.5')).toBe(true)
    expect(isConstantFormula('B11*2')).toBe(false)
    expect(isConstantFormula('SUM(1,2)')).toBe(false)
  })
})

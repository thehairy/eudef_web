import { describe, expect, it } from 'vitest'
import {
  addMonths, deletedAlias, deletionDueOn, formerMemberPurgeOn, ipCutoff, isFormerMemberDue, mentionsName, replaceName, replaceNameDeep,
  snippetAround,
} from '../src/privacy.ts'

describe('Fristen (DS-02, DS-04, DS-12)', () => {
  it('Monate addieren: fehlender Tag wird zum Monatsletzten', () => {
    expect(addMonths('2026-12-05', 1)).toBe('2027-01-05')
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29')
    expect(addMonths('2026-03-15', 12)).toBe('2027-03-15')
    expect(addMonths('2026-12-31', -1)).toBe('2026-11-30')
  })

  it('Löschauftrag: Frist 1 Monat ab Auftrag', () => {
    expect(deletionDueOn('2026-12-05')).toBe('2027-01-05')
  })

  it('12 Monate nach dem Austritt fällig, vorher nicht', () => {
    expect(formerMemberPurgeOn('2026-02-28')).toBe('2027-02-28')
    expect(isFormerMemberDue('2026-02-28', '2027-02-27')).toBe(false)
    expect(isFormerMemberDue('2026-02-28', '2027-02-28')).toBe(true)
    expect(isFormerMemberDue(null, '2099-01-01')).toBe(false)
  })

  it('IP-Adressen: Stichtag 90 Tage zurück', () => {
    const now = new Date('2026-12-05T12:00:00Z')
    expect(ipCutoff(now).toISOString()).toBe('2026-09-06T12:00:00.000Z')
  })
})

describe('Name in Freitexten ersetzen (DS-07, DS-12)', () => {
  const alias = deletedAlias(3)

  it('nur als ganzes Wort, Groß-/Kleinschreibung beachtet', () => {
    expect(replaceName('Muster führte, Mustermann folgte. Danke an Muster!', 'Muster', alias))
      .toEqual({ text: `${alias} führte, Mustermann folgte. Danke an ${alias}!`, count: 2 })
    expect(replaceName('muster war da', 'Muster', alias).count).toBe(0)
    expect(replaceName('Über-Muster', 'Muster', alias).text).toBe(`Über-${alias}`)
    expect(replaceName('Musterß', 'Muster', alias).count).toBe(0)
  })

  it('Sonderzeichen im Namen zählen wörtlich', () => {
    expect(replaceName('Lob für A.B. und AxB', 'A.B.', alias)).toEqual({ text: `Lob für ${alias} und AxB`, count: 1 })
    expect(mentionsName('Hallo Probe', 'Probe')).toBe(true)
    expect(mentionsName('Hallo Proben', 'Probe')).toBe(false)
  })

  it('JSON-Werte (Briefing, Protokolle) werden tief durchsucht', () => {
    const r = replaceNameDeep({ a: ['Probe führt', { b: 'mit Probe' }], n: 3, k: null }, 'Probe', alias)
    expect(r.count).toBe(2)
    expect(r.value).toEqual({ a: [`${alias} führt`, { b: `mit ${alias}` }], n: 3, k: null })
  })

  it('Vorschau zeigt die Umgebung der ersten Fundstelle', () => {
    expect(snippetAround('Kurz: Probe kam zu spät.', 'Probe')).toBe('Kurz: Probe kam zu spät.')
    expect(snippetAround(`${'x'.repeat(60)} Probe ${'y'.repeat(60)}`, 'Probe', 5)).toBe('…xxxx Probe yyyy…')
    expect(snippetAround('niemand', 'Probe')).toBeNull()
  })
})

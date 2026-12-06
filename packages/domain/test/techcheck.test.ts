import { describe, expect, it } from 'vitest'
import { formatTechcheck, isTechcheckStep, type TechcheckInput, techcheckIssues } from '../src/techcheck.ts'

const base: TechcheckInput = {
  day: '2026-11-11', birthYear: null, foundVia: '', experience: null, armaHours: null,
  mods: {}, checks: {}, dlcs: [], previousUnits: '', remark: '', result: null,
}

describe('Techcheck-Notiz', () => {
  it('entspricht im Grundaufbau der bisherigen Discord-Notiz', () => {
    expect(formatTechcheck('Probe', {
      ...base, birthYear: 2008, foundVia: 'Muster', experience: 'Wenig', mods: { ace: false, kat: false, acre: false },
    })).toBe(['Techcheck: Probe', '11.11.2026', 'GB: 2008 (ca. 18 J.)', 'gefunden über: Muster', 'Arma 3 Erfahrung: Wenig', 'ACE: nein', 'KAT: nein', 'ACRE: nein'].join('\n'))
  })

  it('lässt leere Punkte weg und hängt die erweiterten Punkte an', () => {
    expect(formatTechcheck('Probe', base)).toBe('Techcheck: Probe\n11.11.2026')
    const text = formatTechcheck('Probe', {
      ...base, armaHours: 1200, experience: 'Viel', checks: { teamspeak: true, radio: false, modset: null }, dlcs: ['A', 'B'],
      previousUnits: 'Testclan', result: 'retry', remark: ' Mikro neu einstellen ',
    })
    expect(text).toContain('Arma 3 Erfahrung: Viel (1.200 h)')
    expect(text).toContain('Frühere Einheiten: Testclan')
    expect(text).toContain('Technik: TeamSpeak ok, Funk (ACRE) Problem')
    expect(text).not.toContain('Modset')
    expect(text).toContain('DLCs: A, B')
    expect(text.split('\n').slice(-2)).toEqual(['Ergebnis: wiederholen', 'Bemerkung: Mikro neu einstellen'])
    expect(formatTechcheck('Probe', { ...base, armaHours: 30 })).toContain('Arma 3 Erfahrung: 30 h')
  })

  it('prüft Datum, Geburtsjahr und Stunden', () => {
    expect(techcheckIssues(base)).toEqual([])
    expect(techcheckIssues({ ...base, day: '2026-13-01' })[0]).toMatch(/Datum/)
    expect(techcheckIssues({ ...base, birthYear: 2027 })[0]).toMatch(/Geburtsjahr/)
    expect(techcheckIssues({ ...base, birthYear: 1900 })[0]).toMatch(/Geburtsjahr/)
    expect(techcheckIssues({ ...base, armaHours: -1 })[0]).toMatch(/Stunden/)
  })

  it('erkennt den Aufnahme-Punkt', () => {
    expect(isTechcheckStep('Techcheck')).toBe(true)
    expect(isTechcheckStep('Tech-Check gemacht')).toBe(true)
    expect(isTechcheckStep('Modset installiert')).toBe(false)
  })
})

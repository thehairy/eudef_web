import { describe, expect, it } from 'vitest'
import { legalFromConfig, missingLegalFields } from '../../app/composables/useLegal.ts'

describe('Impressum-Angaben (LP-07)', () => {
  it('meldet fehlende Pflichtangaben, solange die .env leer ist', () => {
    const info = legalFromConfig({})
    expect(info.country).toBe('Deutschland')
    // Standort: leer (z. B. leere Env-Variable) = „Deutschland“
    expect(info.hostingLocation).toBe('Deutschland')
    expect(info.serverLogDays).toBe('7')
    expect(legalFromConfig({ serverLogDays: '14' }).serverLogDays).toBe('14')
    expect(legalFromConfig({ serverLogDays: 'viele' }).serverLogDays).toBe('7')
    expect(missingLegalFields(info)).toEqual(['name', 'street', 'city', 'email'])
  })

  it('ist vollständig mit Name, Anschrift, E-Mail und Standort; Telefon und Register sind freiwillig', () => {
    const info = legalFromConfig({
      name: ' Max Muster ',
      street: 'Probeweg 1',
      city: '12345 Musterstadt',
      email: 'kontakt@example.org',
      hostingLocation: 'Nürnberg, Deutschland',
    })
    expect(info.name).toBe('Max Muster')
    expect(missingLegalFields(info)).toEqual([])
  })
})

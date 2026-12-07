import { describe, expect, it } from 'vitest'
import {
  aarCreditError, DEFAULT_AAR_CREDIT, feedbackCredit, feedbackRequiredDefault, FEEDBACK_ALWAYS_REQUIRED, normalizeAarCredit,
  scaledCredit, staffelApplies, tierAt, tierEnd,
} from '../src/index.ts'

/* Veröffentlicht Montag 01.03.2027, 20:00 Uhr Berlin (19:00 UTC) */
const published = new Date('2027-03-01T19:00:00Z')
const on = { ...DEFAULT_AAR_CREDIT, active: true, since: '2027-01-01T00:00:00.000Z' }
const at = (iso: string) => new Date(iso)

describe('AAR-Zeitstaffel', () => {
  it('Standard: Testphase aus, 7 T 100 %, 14 T 75 %, 21 T 50 %, danach 0 %', () => {
    expect(DEFAULT_AAR_CREDIT).toMatchObject({ active: false, final: 0 })
    expect(DEFAULT_AAR_CREDIT.tiers).toEqual([{ days: 7, percent: 100 }, { days: 14, percent: 75 }, { days: 21, percent: 50 }])
    expect(FEEDBACK_ALWAYS_REQUIRED).toEqual(['main_event', 'drill'])
    expect(feedbackRequiredDefault('training')).toBe(true)
    expect(feedbackRequiredDefault('off_duty')).toBe(false)
  })

  it('Stufen enden um 23:59 Uhr Berlin am N-ten Kalendertag nach der Veröffentlichung', () => {
    expect(tierEnd(published, 7).toISOString()).toBe('2027-03-08T22:59:59.999Z')
    expect(tierAt(on, published, at('2027-03-08T22:59:00Z'))).toMatchObject({ percent: 100, next: 75 })
    expect(tierAt(on, published, at('2027-03-08T23:00:00Z'))).toMatchObject({ percent: 75, next: 50 })
    expect(tierAt(on, published, at('2027-03-22T21:00:00Z'))).toMatchObject({ percent: 50, next: 0 })
    // Sommerzeit ab 28.03.: Ende Tag 21 = 22.03. noch Winterzeit
    expect(tierAt(on, published, at('2027-03-22T23:00:00Z'))).toEqual({ percent: 0, until: null, next: null })
  })

  it('Testphase, kein Pflicht-Feedback oder AAR vor dem Einschalten: volle Zeit, nichts zurückgehalten', () => {
    const x = { required: true, publishedAt: published, submittedAt: null, percent: null, credit: 4 }
    const late = at('2027-05-01T12:00:00Z')
    expect(feedbackCredit(DEFAULT_AAR_CREDIT, x, late)).toMatchObject({ held: false, percent: 100 })
    expect(feedbackCredit(on, { ...x, required: false }, late)).toMatchObject({ held: false, percent: 100 })
    expect(feedbackCredit({ ...on, since: '2027-03-02T00:00:00Z' }, x, late)).toMatchObject({ held: false, percent: 100 })
    expect(staffelApplies(on, x)).toBe(true)
  })

  it('Offen: zurückgehalten mit laufender Stufe; nach der letzten Stufe Endwert ohne Zurückhaltung', () => {
    const x = { required: true, publishedAt: published, submittedAt: null, percent: null, credit: 4 }
    expect(feedbackCredit(on, x, at('2027-03-10T12:00:00Z'))).toMatchObject({ held: true, percent: 75, next: 50 })
    expect(feedbackCredit(on, x, at('2027-04-01T12:00:00Z'))).toEqual({ held: false, percent: 0, until: null, next: null })
    expect(feedbackCredit(on, { ...x, credit: 0 }, at('2027-03-02T12:00:00Z'))).toMatchObject({ held: false, percent: 100 })
  })

  it('Abgegeben: festgeschriebener Prozentsatz, sonst die Stufe am Abgabetag', () => {
    const x = { required: true, publishedAt: published, submittedAt: at('2027-03-12T10:00:00Z'), percent: null, credit: 4 }
    expect(feedbackCredit(on, x, at('2027-06-01T00:00:00Z'))).toMatchObject({ held: false, percent: 75 })
    expect(feedbackCredit(on, { ...x, percent: 50 }, at('2027-06-01T00:00:00Z'))).toMatchObject({ percent: 50 })
    expect(scaledCredit(4, 75)).toBe(3)
    expect(scaledCredit(3.5, 75)).toBe(2.63)
  })

  it('Einstellung säubern und prüfen', () => {
    expect(normalizeAarCredit(null)).toEqual(DEFAULT_AAR_CREDIT)
    expect(normalizeAarCredit({ active: true, since: 'x', tiers: [{ days: 14, percent: 80 }, { days: 3, percent: 120 }, { days: 0, percent: 5 }], final: -3 }))
      .toEqual({ active: true, since: null, tiers: [{ days: 3, percent: 100 }, { days: 14, percent: 80 }], final: 0 })
    expect(normalizeAarCredit({ active: false, since: '2027-01-01T00:00:00Z' }).since).toBeNull()
    expect(aarCreditError(DEFAULT_AAR_CREDIT)).toBeNull()
    expect(aarCreditError({ ...DEFAULT_AAR_CREDIT, tiers: [{ days: 7, percent: 50 }, { days: 14, percent: 75 }] })).toMatch(/nicht mehr Prozent/)
    expect(aarCreditError({ ...DEFAULT_AAR_CREDIT, tiers: [{ days: 7, percent: 50 }], final: 60 })).toMatch(/Endwert/)
  })
})

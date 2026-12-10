import { describe, expect, it } from 'vitest'
import {
  autoPriceError, autoPriceFor, balanceBuckets, creditIndex, decayAmount, DEFAULT_REGULATOR_SETTINGS, gini, interestAmount, lastClosedMonth,
  nextClosingDay, normalizeRegulatorSettings, purchasingPower, regulatorError, regulatorSuggestions, ruleAppliesTo, type SuggestionInput, topShare,
} from '../src/index.ts'

const on = <T extends { enabled: boolean }>(r: T, patch: Partial<T> = {}): T => ({ ...r, enabled: true, ...patch })

describe('Regler: Einstellungen', () => {
  it('liefert Standardwerte, alles aus', () => {
    const s = normalizeRegulatorSettings(undefined)
    expect(s).toEqual(DEFAULT_REGULATOR_SETTINGS)
    expect(s.decay.enabled || s.interest.enabled || s.autoPrice.enabled).toBe(false)
  })

  it('begrenzt Prozente auf eine Nachkommastelle und 0–50', () => {
    const s = normalizeRegulatorSettings({ decay: { enabled: true, pct: '2,45', allowance: -5 }, interest: { pct: 99 } })
    expect(s.decay).toEqual({ enabled: true, since: null, pct: 2.5, allowance: 0 })
    expect(s.interest.pct).toBe(50)
  })

  it('verwirft eine Basis ohne Bezugs-Item oder mit 0', () => {
    expect(normalizeRegulatorSettings({ index: { productId: null, base: { at: 'x', perAccount: 10, price: 5 } } }).index.base).toBeNull()
    expect(normalizeRegulatorSettings({ index: { productId: 3, base: { at: 'x', perAccount: 0, price: 5 } } }).index.base).toBeNull()
    expect(normalizeRegulatorSettings({ index: { productId: 3, base: { at: 'x', perAccount: 12.34, price: 5 } } }).index.base).toEqual({ at: 'x', perAccount: 12.3, price: 5 })
  })

  it('prüft Prozent über 0 und Bezugs-Item für die Preisautomatik', () => {
    const d = DEFAULT_REGULATOR_SETTINGS
    expect(regulatorError({ ...d, decay: on(d.decay, { pct: 0 }) })).toMatch(/Verfall/)
    expect(regulatorError({ ...d, interest: on(d.interest, { pct: 0 }) })).toMatch(/Zinsen/)
    expect(regulatorError({ ...d, autoPrice: on(d.autoPrice) })).toMatch(/Bezugs-Item/)
    expect(regulatorError({ ...d, autoPrice: on(d.autoPrice), index: { productId: 1, base: null } })).toBeNull()
  })
})

describe('Regler: Verfall und Zinsen', () => {
  const decay = { enabled: true, since: null, pct: 2, allowance: 1000 }
  const interest = { enabled: true, since: null, pct: 1, maxBalance: 500, cap: 3 }

  it('gilt erst für den Monat, der nach dem Einschalten endet', () => {
    const end = new Date('2026-12-01T00:00:00+01:00')
    expect(ruleAppliesTo({ enabled: true, since: '2026-11-20T10:00:00Z' }, end)).toBe(true)
    expect(ruleAppliesTo({ enabled: true, since: '2026-12-10T10:00:00Z' }, end)).toBe(false)
    expect(ruleAppliesTo({ enabled: false, since: null }, end)).toBe(false)
  })

  it('Verfall nur über dem Freibetrag, kaufmännisch gerundet', () => {
    expect(decayAmount(900, decay)).toBe(0)
    expect(decayAmount(1000, decay)).toBe(0)
    expect(decayAmount(1025, decay)).toBe(1) // 0,5 → 1
    expect(decayAmount(2000, decay)).toBe(20)
    expect(decayAmount(2000, { ...decay, enabled: false })).toBe(0)
  })

  it('Zinsen bis zur Obergrenze und höchstens cap', () => {
    expect(interestAmount(-10, interest)).toBe(0)
    expect(interestAmount(200, interest)).toBe(2)
    expect(interestAmount(5000, interest)).toBe(3) // 500 × 1 % = 5, Grenze 3
    expect(interestAmount(5000, { ...interest, cap: 0 })).toBe(5)
    expect(interestAmount(5000, { ...interest, cap: 0, maxBalance: 0 })).toBe(50)
  })

  it('Monatsabschluss nach Berliner Kalender', () => {
    expect(lastClosedMonth(new Date('2027-01-01T00:30:00Z'))).toBe('2026-12') // 01:30 in Berlin
    expect(lastClosedMonth(new Date('2026-12-31T22:30:00Z'))).toBe('2026-11') // 23:30 am 31.12. in Berlin
    expect(nextClosingDay(new Date('2026-12-10T12:00:00Z'))).toBe('2027-01-01')
    expect(nextClosingDay(new Date('2026-05-10T12:00:00Z'))).toBe('2026-06-01')
  })
})

describe('Regler: Inflationsindex', () => {
  it('100 bei gleicher Kaufkraft, mehr Credits je Konto = höher', () => {
    const base = { at: '2026-12-01', perAccount: 200, price: 50 }
    expect(creditIndex({ perAccount: 200, price: 50 }, base)).toBe(100)
    expect(creditIndex({ perAccount: 300, price: 50 }, base)).toBe(150)
    expect(creditIndex({ perAccount: 300, price: 75 }, base)).toBe(100) // Preis zog mit
    expect(creditIndex({ perAccount: 300, price: 50 }, null)).toBeNull()
    expect(creditIndex({ perAccount: -10, price: 50 }, base)).toBe(0)
    expect(purchasingPower(250, 50)).toBe(5)
  })
})

describe('Regler: Preisautomatik', () => {
  const rule = { enabled: true, maxStepPct: 10, roundTo: 5 }
  const p = { price: 100, minPrice: 80, maxPrice: 150, basePrice: 100, baseIndex: 100 }

  it('folgt dem Index, je Monat höchstens um den Schritt, innerhalb der Grenzen', () => {
    expect(autoPriceFor(p, 104, rule)).toBe(105)
    expect(autoPriceFor(p, 150, rule)).toBe(110) // Schrittgrenze 10 %
    expect(autoPriceFor({ ...p, price: 145 }, 200, rule)).toBe(150) // Höchstpreis
    expect(autoPriceFor(p, 50, { ...rule, maxStepPct: 0 })).toBe(80) // Mindestpreis
    expect(autoPriceFor(p, 150, { ...rule, enabled: false })).toBe(100)
    expect(autoPriceFor({ ...p, minPrice: null }, 150, rule)).toBe(100)
  })

  it('rundet kleine Preise auf 1', () => {
    expect(autoPriceFor({ price: 10, minPrice: 1, maxPrice: 100, basePrice: 10, baseIndex: 100 }, 110, rule)).toBe(11)
  })

  it('nur mit Grenzen, nie fürs Bezugs-Item oder Marktplatz', () => {
    expect(autoPriceError({ minPrice: 1, maxPrice: 2, market: false, reference: false })).toBeNull()
    expect(autoPriceError({ minPrice: null, maxPrice: 2, market: false, reference: false })).toMatch(/Mindest/)
    expect(autoPriceError({ minPrice: 1, maxPrice: 2, market: false, reference: true })).toMatch(/Bezugs-Item/)
    expect(autoPriceError({ minPrice: 1, maxPrice: 2, market: true, reference: false })).toMatch(/Marktplatz/)
  })
})

describe('Regler: Kennzahlen', () => {
  it('Anteil der Reichsten, Gini, Verteilung', () => {
    expect(topShare([100, 0, 0, 0, 0, 0, 0, 0, 0, 0])).toBe(1)
    expect(topShare([10, 10, 10, 10, 10, 10, 10, 10, 10, 10])).toBe(0.1)
    expect(gini([10, 10, 10, 10])).toBe(0)
    expect(gini([0, 0, 0, 100])).toBe(0.75)
    expect(balanceBuckets([-5, 0, 50, 3000]).filter(b => b.n).map(b => b.label)).toEqual(['im Minus', '0', '1–99', 'ab 2.500'])
  })
})

describe('Regler: Vorschläge', () => {
  const base: SuggestionInput = {
    currency: 'Credits', settings: { ...DEFAULT_REGULATOR_SETTINGS, index: { productId: 9, base: null } }, index: 100, accounts: 20, median: 100,
    inflow: 1000, outflow: 800, top10Share: 0.2, products: [],
  }
  const keys = (x: Partial<SuggestionInput>) => regulatorSuggestions({ ...base, ...x }).map(s => s.key)

  it('ruhig ohne Auffälligkeiten', () => {
    expect(keys({})).toEqual([])
  })

  it('Index, Senken, Horten, fehlendes Bezugs-Item', () => {
    expect(keys({ index: 130 })).toEqual(['index-high'])
    expect(keys({ index: 80 })).toEqual(['index-low'])
    expect(keys({ outflow: 100 })).toEqual(['flow-sinks'])
    expect(keys({ outflow: 2000 })).toEqual(['flow-sources'])
    expect(keys({ top10Share: 0.6 })).toEqual(['hoarding'])
    expect(keys({ settings: DEFAULT_REGULATOR_SETTINGS, index: null })).toEqual(['index-missing'])
  })

  it('Preisvorschläge: Ladenhüter runter, Renner rauf, nie unter Mindest- oder über Höchstpreis', () => {
    const prod = (id: number, sold90: number, extra: Partial<SuggestionInput['products'][number]> = {}) =>
      ({ id, name: `P${id}`, price: 100, minPrice: null, maxPrice: null, autoPrice: false, ageDays: 120, sold90, ...extra })
    const out = regulatorSuggestions({ ...base, products: [prod(1, 0), prod(2, 2), prod(3, 2), prod(4, 2), prod(5, 12, { maxPrice: 105 }), prod(6, 0, { minPrice: 100 }), prod(7, 0, { ageDays: 10 }), prod(8, 0, { changedDays: 5 }), prod(9, 0)] })
    expect(out.map(s => [s.productId, s.price])).toEqual([[1, 80], [5, 105]])
  })
})

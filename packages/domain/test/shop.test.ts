import { describe, expect, it } from 'vitest'
import {
  type CheckoutContext, type CheckoutProduct, type ProductDraft, checkCheckout, normalizeShopSettings, priceText, productError, productVisible,
  removalRefundPct, returnRefund, scopeText, seasonState, seasonText, trialApplies,
} from '../src/shop.ts'

const draft = (over: Partial<ProductDraft> = {}): ProductDraft => ({
  name: 'Testgewehr', description: '', type: 'permanent', tagIds: [], classNames: ['test_rifle_01'], scope: 'alle', scopeClasses: [],
  alwaysAllowed: false, price: 100, minPrice: null, maxPrice: null, limitPerMember: null, stock: null, requiresProductId: null,
  requiresMode: 'own', confirm: false, confirmDays: 3, returnable: false, returnDays: 7, refundMode: 'pct', refundValue: 100, periodDays: null,
  trialDays: 0, trialOnce: true, resumeMode: 'auto', availableFrom: null, availableTo: null, hiddenOutside: true, ...over,
})

const product = (over: Partial<CheckoutProduct> = {}): CheckoutProduct => ({
  id: 1, name: 'Testgewehr', type: 'permanent', status: 'active', price: 100, limitPerMember: null, stock: null, sold: 0, requiresProductId: null,
  requiresMode: 'own', availableFrom: null, availableTo: null, periodDays: null, trialDays: 0, trialOnce: true, ...over,
})

const ctx = (over: Partial<CheckoutContext> = {}): CheckoutContext => ({
  today: '2026-12-10', rankOk: true, steamOk: true, account: true, balance: 500, available: 500, items: [], productName: id => `Produkt ${id}`, ...over,
})

describe('Produkt prüfen', () => {
  it('nimmt ein gültiges Produkt an', () => {
    expect(productError(draft())).toBeNull()
  })

  it('verlangt Klassennamen außer bei Individuell und Dienstleistung', () => {
    expect(productError(draft({ classNames: [] }))).toMatch(/Klassennamen/)
    expect(productError(draft({ type: 'custom', classNames: [] }))).toBeNull()
    expect(productError(draft({ type: 'service', classNames: [] }))).toBeNull()
  })

  it('lehnt ungültige und doppelte Klassennamen ab (ohne Groß/Klein)', () => {
    expect(productError(draft({ classNames: ['a b'] }))).toMatch(/kein gültiger/)
    expect(productError(draft({ classNames: ['Test_A', 'test_a'] }))).toMatch(/doppelt/)
  })

  it('prüft Preisgrenzen', () => {
    expect(productError(draft({ price: 50, minPrice: 80 }))).toMatch(/unter dem Mindestpreis/)
    expect(productError(draft({ price: 50, maxPrice: 40 }))).toMatch(/über dem Höchstpreis/)
    expect(productError(draft({ price: -1 }))).toMatch(/ganze Zahl/)
  })

  it('verlangt Laufzeit bei Abos und Zeitfenster bei Saisonalem', () => {
    expect(productError(draft({ type: 'subscription' }))).toMatch(/Laufzeit/)
    expect(productError(draft({ type: 'subscription', periodDays: 30 }))).toBeNull()
    expect(productError(draft({ type: 'seasonal' }))).toMatch(/Zeitfenster/)
    expect(productError(draft({ type: 'seasonal', availableFrom: '2026-12-24', availableTo: '2026-12-01' }))).toMatch(/endet vor/)
  })

  it('braucht Waffenklassen, wenn die Beschränkung nicht „alle“ ist', () => {
    expect(productError(draft({ scope: 'nur' }))).toMatch(/Waffenklasse/)
    expect(productError(draft({ scope: 'nur', scopeClasses: ['DMR'] }))).toBeNull()
    expect(productError(draft({ scope: 'ausser', scopeClasses: ['Gibtsnicht'] }))).toMatch(/Unbekannte/)
  })
})

describe('Saison', () => {
  const p = { type: 'seasonal', availableFrom: '2026-12-01', availableTo: '2027-01-06' }
  it('kennt vor, in und nach dem Fenster (Grenzen eingeschlossen)', () => {
    expect(seasonState(p, '2026-11-30')).toBe('before')
    expect(seasonState(p, '2026-12-01')).toBe('open')
    expect(seasonState(p, '2027-01-06')).toBe('open')
    expect(seasonState(p, '2027-01-07')).toBe('after')
    expect(seasonState({ ...p, type: 'permanent' }, '2027-01-07')).toBe('always')
  })

  it('zeigt außerhalb nur, wenn nicht ausgeblendet', () => {
    expect(productVisible({ ...p, status: 'active', hiddenOutside: true }, '2026-11-30')).toBe(false)
    expect(productVisible({ ...p, status: 'active', hiddenOutside: false }, '2026-11-30')).toBe(true)
    expect(productVisible({ ...p, status: 'disabled', hiddenOutside: false }, '2026-12-10')).toBe(false)
    expect(seasonText(p, '2026-11-30')).toBe('ab 01.12. erhältlich')
    expect(seasonText(p, '2026-12-10')).toBe('bis 06.01. erhältlich')
  })
})

describe('Warenkorb prüfen', () => {
  it('rechnet die Summe und ist in Ordnung', () => {
    const r = checkCheckout([product(), product({ id: 2, price: 150 })], ctx())
    expect(r.ok).toBe(true)
    expect(r.total).toBe(250)
  })

  it('alles oder nichts: zu wenig verfügbare Credits', () => {
    const r = checkCheckout([product({ price: 400 }), product({ id: 2, price: 200 })], ctx({ available: 500 }))
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toMatch(/Nicht genug verfügbare Credits/)
  })

  it('sperrt im Minus, ohne Rang, ohne Steam und ohne Konto', () => {
    expect(checkCheckout([product()], ctx({ balance: -5 })).errors.join()).toMatch(/im Minus/)
    expect(checkCheckout([product()], ctx({ rankOk: false })).ok).toBe(false)
    expect(checkCheckout([product()], ctx({ steamOk: false })).errors.join()).toMatch(/Steam/)
    expect(checkCheckout([product()], ctx({ account: false })).errors.join()).toMatch(/kein Credits-Konto/)
  })

  it('kennt Besitz, Kaufgrenze, Ausverkauft und Anfrage-Typen', () => {
    expect(checkCheckout([product()], ctx({ items: [{ productId: 1, status: 'active', trial: false }] })).productErrors[1]).toMatch(/besitzt/)
    expect(checkCheckout([product({ limitPerMember: 1 })], ctx({ items: [{ productId: 1, status: 'returned', trial: false }] })).productErrors[1]).toMatch(/Höchstens 1/)
    expect(checkCheckout([product({ limitPerMember: 1 })], ctx({ items: [{ productId: 1, status: 'rejected', trial: false }] })).ok).toBe(true)
    expect(checkCheckout([product({ stock: 3, sold: 3 })], ctx()).productErrors[1]).toBe('Ausverkauft.')
    expect(checkCheckout([product({ type: 'service' })], ctx()).productErrors[1]).toMatch(/Anfrage/)
  })

  it('prüft Voraussetzungen (besitzen oder schon gekauft)', () => {
    const p = product({ requiresProductId: 9 })
    expect(checkCheckout([p], ctx()).productErrors[1]).toMatch(/Produkt 9/)
    expect(checkCheckout([p], ctx({ items: [{ productId: 9, status: 'active', trial: false }] })).ok).toBe(true)
    expect(checkCheckout([p], ctx({ items: [{ productId: 9, status: 'expired', trial: false }] })).ok).toBe(false)
    expect(checkCheckout([{ ...p, requiresMode: 'bought' }], ctx({ items: [{ productId: 9, status: 'expired', trial: false }] })).ok).toBe(true)
  })

  it('gibt die Testphase nur einmal, wenn so eingestellt', () => {
    const abo = product({ type: 'subscription', periodDays: 30, trialDays: 7 })
    expect(trialApplies(abo, [])).toBe(true)
    expect(checkCheckout([abo], ctx()).total).toBe(0)
    expect(trialApplies(abo, [{ productId: 1, status: 'expired', trial: true }])).toBe(false)
    expect(trialApplies({ ...abo, trialOnce: false }, [{ productId: 1, status: 'expired', trial: true }])).toBe(true)
  })
})

describe('Erstattung', () => {
  const now = new Date('2026-12-10T12:00:00Z')
  const bought = new Date('2026-12-05T12:00:00Z')
  it('Rückgabe binnen Frist in Prozent oder fest, höchstens der Preis', () => {
    const product = { returnable: true, returnDays: 7, refundMode: 'pct' as const, refundValue: 50 }
    expect(returnRefund({ status: 'active', price: 101, startedAt: bought }, product, now)).toBe(51)
    expect(returnRefund({ status: 'active', price: 100, startedAt: bought }, { ...product, refundMode: 'fixed', refundValue: 500 }, now)).toBe(100)
    expect(returnRefund({ status: 'active', price: 100, startedAt: bought }, { ...product, returnDays: 3 }, now)).toBeNull()
    expect(returnRefund({ status: 'expired', price: 100, startedAt: bought }, product, now)).toBeNull()
    expect(returnRefund({ status: 'active', price: 100, startedAt: bought }, { ...product, returnable: false }, now)).toBeNull()
  })

  it('Staffel nach Besitzdauer, danach nichts', () => {
    const steps = [{ days: 30, pct: 50 }, { days: 7, pct: 100 }]
    expect(removalRefundPct(steps, 0)).toBe(100)
    expect(removalRefundPct(steps, 7)).toBe(100)
    expect(removalRefundPct(steps, 8)).toBe(50)
    expect(removalRefundPct(steps, 31)).toBe(0)
  })

  it('normalisiert Einstellungen und sortiert die Staffel', () => {
    const s = normalizeShopSettings({ removalRefund: [{ days: 90, pct: 25 }, { days: 7, pct: 300 }], cartReminderHours: -3 })
    expect(s.removalRefund).toEqual([{ days: 7, pct: 100 }, { days: 90, pct: 25 }])
    expect(s.cartReminderHours).toBe(0)
    expect(s.requireSteam).toBe(true)
  })
})

describe('Texte', () => {
  it('Preis mit Abo-Laufzeit und Waffenklassen', () => {
    expect(priceText({ price: 1200, type: 'subscription', periodDays: 30 })).toBe('1.200 Credits / 30 Tage')
    expect(priceText({ price: 5, type: 'permanent', periodDays: null }, 'Taler')).toBe('5 Taler')
    expect(scopeText('nur', ['DMR', 'Sniper'])).toBe('nur in DMR, Sniper')
    expect(scopeText('ausser', ['MG'])).toBe('in allen außer MG')
    expect(scopeText('alle', [])).toBe('in allen Waffenklassen')
  })
})

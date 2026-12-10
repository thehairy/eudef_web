import { describe, expect, it } from 'vitest'
import {
  applyCoupon, bestPrice, type CouponInput, couponError, couponInputError, type CouponRule, discountError, type DiscountInput, type DiscountRule,
  discountState, discountText, matchesTargets, normalizeCode, type PriceTarget, priceFloor,
} from '../src/shop-discounts.ts'
import { berlinMonth, creditGiftError, giftActions, giftFee, giftStatusLabel } from '../src/shop-gifts.ts'

const now = new Date('2026-12-20T12:00:00Z')
const before = new Date('2026-12-01T00:00:00Z')
const after = new Date('2026-12-31T00:00:00Z')
const prod = (over: Partial<PriceTarget> = {}): PriceTarget => ({ id: 1, type: 'permanent', price: 100, minPrice: null, tagIds: [], ...over })
const rule = (over: Partial<DiscountRule> = {}): DiscountRule => ({
  id: 1, kind: 'event', title: 'Weihnachten', mode: 'pct', value: 20, productIds: [], tagIds: [], types: [], startsAt: before, endsAt: after,
  stock: null, sold: 0, active: true, ...over,
})
const coupon = (over: Partial<CouponRule> = {}): CouponRule => ({
  id: 1, code: 'XMAS', title: '', mode: 'pct', value: 10, productIds: [], tagIds: [], types: [], memberIds: [], startsAt: null, endsAt: null,
  maxTotal: null, maxPerMember: 1, used: 0, active: true, ...over,
})

describe('Rabatte: Zielgruppe', () => {
  it('leere Auswahl trifft alles, mehrere Felder müssen alle passen', () => {
    expect(matchesTargets({ productIds: [], tagIds: [], types: [] }, prod())).toBe(true)
    expect(matchesTargets({ productIds: [], tagIds: [7], types: ['subscription'] }, prod({ type: 'subscription', tagIds: [7] }))).toBe(true)
    expect(matchesTargets({ productIds: [], tagIds: [7], types: ['subscription'] }, prod({ type: 'permanent', tagIds: [7] }))).toBe(false)
    expect(matchesTargets({ productIds: [], tagIds: [7, 8], types: [] }, prod({ tagIds: [8] }))).toBe(true)
    expect(matchesTargets({ productIds: [2], tagIds: [], types: [] }, prod())).toBe(false)
  })
})

describe('Rabatte: bester Preis', () => {
  it('bestes Event gewinnt, nie unter dem Mindestpreis', () => {
    const r = bestPrice(prod({ minPrice: 85 }), [rule({ id: 1, value: 10 }), rule({ id: 2, value: 30, title: 'Groß' })], now)
    expect(r).toEqual({ price: 85, listPrice: 100, rule: { id: 2, kind: 'event', title: 'Groß' } })
  })
  it('Aktion mit Sonderpreis gegen Event: der niedrigere Preis gilt', () => {
    const offer = rule({ id: 5, kind: 'offer', mode: 'price', value: 70, productIds: [1], title: 'Angebot' })
    expect(bestPrice(prod(), [rule({ value: 20 }), offer], now).rule?.id).toBe(5)
    expect(bestPrice(prod(), [rule({ value: 40 }), offer], now).price).toBe(60)
    // ohne Aktionen (Abo-Verlängerung)
    expect(bestPrice(prod(), [offer], now, { offers: false }).price).toBe(100)
  })
  it('zählt nur laufende Rabatte, Aktion nicht ausverkauft, Dienstleistung nie', () => {
    expect(bestPrice(prod(), [rule({ active: false })], now).rule).toBeNull()
    expect(bestPrice(prod(), [rule({ startsAt: after, endsAt: null })], now).rule).toBeNull()
    expect(bestPrice(prod(), [rule({ endsAt: now })], now).rule).toBeNull()
    expect(bestPrice(prod(), [rule({ kind: 'offer', productIds: [1], stock: 3, sold: 3 })], now).rule).toBeNull()
    expect(bestPrice(prod({ type: 'service' }), [rule()], now).price).toBe(100)
  })
  it('Sonderpreis über dem Listenpreis ändert nichts', () => {
    expect(bestPrice(prod(), [rule({ kind: 'offer', mode: 'price', value: 150, productIds: [1] })], now).rule).toBeNull()
  })
  it('Untergrenze und Text', () => {
    expect(priceFloor({ price: 50, minPrice: 80 })).toBe(50)
    expect(priceFloor({ price: 50, minPrice: null })).toBe(0)
    expect(discountText({ kind: 'event', mode: 'pct', value: 20 })).toBe('−20 %')
    expect(discountText({ kind: 'offer', mode: 'price', value: 1500 }, 'Credits')).toBe('Sonderpreis 1.500 Credits')
  })
})

describe('Gutscheine', () => {
  it('prüft Zeitraum, Zielgruppe und Einlösungen', () => {
    expect(couponError(coupon(), 1, 0, now)).toBeNull()
    expect(couponError(coupon({ active: false }), 1, 0, now)).toMatch(/nicht/)
    expect(couponError(coupon({ startsAt: after }), 1, 0, now)).toMatch(/noch nicht/)
    expect(couponError(coupon({ endsAt: before }), 1, 0, now)).toMatch(/abgelaufen/)
    expect(couponError(coupon({ memberIds: [2] }), 1, 0, now)).toMatch(/nicht für dich/)
    expect(couponError(coupon({ maxTotal: 5, used: 5 }), 1, 0, now)).toMatch(/aufgebraucht/)
    expect(couponError(coupon({ maxPerMember: 1 }), 1, 1, now)).toMatch(/einmal/)
    expect(couponError(coupon({ maxPerMember: null }), 1, 9, now)).toBeNull()
  })
  it('Prozent je passender Zeile, Testphase bleibt außen vor', () => {
    const res = applyCoupon([
      { target: prod({ id: 1 }), price: 80 },
      { target: prod({ id: 2, type: 'subscription' }), price: 0 },
      { target: prod({ id: 3, minPrice: 95 }), price: 100 },
    ], coupon({ value: 10 }))
    expect(res.prices).toEqual({ 1: 72, 2: 0, 3: 95 })
    expect(res.off).toBe(13)
    expect(res.eligible).toEqual([1, 3])
  })
  it('fester Betrag: teuerste Zeile zuerst, Rest auf die nächste', () => {
    const res = applyCoupon([
      { target: prod({ id: 1, price: 50 }), price: 50 },
      { target: prod({ id: 2, price: 120, minPrice: 100 }), price: 120 },
    ], coupon({ mode: 'fixed', value: 40 }))
    expect(res.prices).toEqual({ 1: 30, 2: 100 })
    expect(res.off).toBe(40)
  })
  it('ein Gutschein ohne passende Zeile spart nichts', () => {
    expect(applyCoupon([{ target: prod(), price: 100 }], coupon({ types: ['subscription'] })).off).toBe(0)
  })
  it('Code normalisieren', () => {
    expect(normalizeCode('  x mas-26 ')).toBe('XMAS-26')
  })
})

describe('Eingaben', () => {
  const ev = (over: Partial<DiscountInput> = {}): DiscountInput => ({
    kind: 'event', title: 'Weihnachten', mode: 'pct', value: 20, productIds: [], tagIds: [], types: [], startsAt: before, endsAt: after, stock: null, active: true, ...over,
  })
  it('Event braucht Zeitraum und Prozent', () => {
    expect(discountError(ev())).toBeNull()
    expect(discountError(ev({ endsAt: null }))).toMatch(/Beginn und Ende/)
    expect(discountError(ev({ mode: 'price' }))).toMatch(/Prozent/)
    expect(discountError(ev({ stock: 5 }))).toMatch(/Stückzahl/)
    expect(discountError(ev({ value: 0 }))).toMatch(/1 und 100/)
    expect(discountError(ev({ endsAt: before, startsAt: after }))).toMatch(/nach dem Beginn/)
    expect(discountError(ev({ types: ['service'] }))).toMatch(/nur für/)
  })
  it('Aktion braucht Produkte, Stückzahl ab 1', () => {
    expect(discountError(ev({ kind: 'offer', mode: 'price', value: 50, productIds: [1], startsAt: null, endsAt: null }))).toBeNull()
    expect(discountError(ev({ kind: 'offer', productIds: [] }))).toMatch(/mindestens ein Produkt/)
    expect(discountError(ev({ kind: 'offer', productIds: [1], stock: 0 }))).toMatch(/Stückzahl/)
  })
  it('Gutschein: Code, Betrag, Einlösungen', () => {
    const c = (over: Partial<CouponInput> = {}): CouponInput => ({
      code: 'XMAS', title: '', mode: 'fixed', value: 50, productIds: [], tagIds: [], types: [], memberIds: [], startsAt: null, endsAt: null,
      maxTotal: null, maxPerMember: 1, active: true, ...over,
    })
    expect(couponInputError(c())).toBeNull()
    expect(couponInputError(c({ code: 'x' }))).toMatch(/3 bis 32/)
    expect(couponInputError(c({ code: 'ä-code' }))).toMatch(/3 bis 32/)
    expect(couponInputError(c({ value: 0 }))).toMatch(/mindestens 1/)
    expect(couponInputError(c({ maxTotal: 0 }))).toMatch(/gesamt/)
  })
  it('Zustand', () => {
    expect(discountState({ active: false, startsAt: null, endsAt: null }, now)).toBe('off')
    expect(discountState({ active: true, startsAt: after, endsAt: null }, now)).toBe('planned')
    expect(discountState({ active: true, startsAt: null, endsAt: before }, now)).toBe('ended')
    expect(discountState({ active: true, startsAt: null, endsAt: null }, now, true)).toBe('soldout')
    expect(discountState({ active: true, startsAt: before, endsAt: after }, now)).toBe('live')
  })
})

describe('Geschenke', () => {
  const check = { amount: 100, fromId: 1, toId: 2, monthUsed: 0, monthly: 500, feePct: 0, balance: 1000, available: 1000 }
  it('Gebühr rundet auf', () => {
    expect(giftFee(100, 0)).toBe(0)
    expect(giftFee(101, 5)).toBe(6)
    expect(giftFee(1, 1)).toBe(1)
  })
  it('prüft Credits-Geschenke', () => {
    expect(creditGiftError(check)).toBeNull()
    expect(creditGiftError({ ...check, toId: 1 })).toMatch(/selbst/)
    expect(creditGiftError({ ...check, amount: 0 })).toMatch(/ab 1/)
    expect(creditGiftError({ ...check, balance: -5 })).toMatch(/Minus/)
    expect(creditGiftError({ ...check, monthUsed: 450 })).toMatch(/noch 50/)
    expect(creditGiftError({ ...check, monthly: 0, monthUsed: 9999 })).toBeNull()
    expect(creditGiftError({ ...check, feePct: 10, available: 105 })).toMatch(/110 nötig/)
  })
  it('wer was darf', () => {
    expect(giftActions({ status: 'open', fromId: 1, toId: 2 }, 2)).toEqual(['accept', 'decline'])
    expect(giftActions({ status: 'open', fromId: 1, toId: 2 }, 1)).toEqual(['withdraw'])
    expect(giftActions({ status: 'open', fromId: 1, toId: 2 }, 3)).toEqual([])
    expect(giftActions({ status: 'accepted', fromId: 1, toId: 2 }, 2)).toEqual([])
    expect(giftStatusLabel('expired')).toBe('Abgelaufen')
  })
  it('Monat in Berliner Zeit', () => {
    expect(berlinMonth(new Date('2026-11-30T23:30:00Z'))).toBe('2026-12')
    expect(berlinMonth(new Date('2026-12-31T22:59:00Z'))).toBe('2026-12')
  })
})

import { describe, expect, it } from 'vitest'
import {
  cancelSplit, completeSplit, escrowOf, marketFee, marketOfferError, normalizeShopSettings, offerNeedsReview, productVisible, requestActions,
  requestStatusLabel, type RequestState, splitEscrow,
} from '../src/index.ts'

const market = (patch: Partial<RequestState> = {}): RequestState => ({ kind: 'service', status: 'planning', turn: 'buyer', infoRequested: false, hasOffer: true, market: true, dispute: null, ...patch })

describe('Marktplatz: Geld', () => {
  it('rechnet die Gebühr kaufmännisch gerundet und nie über dem Betrag', () => {
    expect(marketFee(100, 10)).toBe(10)
    expect(marketFee(55, 10)).toBe(6)
    expect(marketFee(54, 10)).toBe(5)
    expect(marketFee(7, 100)).toBe(7)
    expect(marketFee(0, 50)).toBe(0)
  })

  it('teilt den gehaltenen Betrag: Käufer zuerst, Gebühr nur auf den Teil des Anbieters', () => {
    expect(splitEscrow(120, 60, 10)).toEqual({ buyer: 60, seller: 54, fee: 6 })
    expect(splitEscrow(120, 0, 10)).toEqual({ buyer: 0, seller: 108, fee: 12 })
    expect(splitEscrow(120, 500, 10)).toEqual({ buyer: 120, seller: 0, fee: 0 })
    expect(splitEscrow(120, -5, 0)).toEqual({ buyer: 0, seller: 120, fee: 0 })
  })

  it('Abschluss zahlt alles an den Anbieter, abzüglich Gebühr', () => {
    expect(completeSplit(200, 10)).toEqual({ buyer: 0, seller: 180, fee: 20 })
  })

  it('Storno: Anbieter = alles zurück, Käufer in Planung = Erstattungsanteil, danach nichts', () => {
    expect(cancelSplit({ status: 'planning', escrow: 200, refundPct: 50, feePct: 10 }, 'provider')).toEqual({ buyer: 200, seller: 0, fee: 0 })
    expect(cancelSplit({ status: 'planning', escrow: 200, refundPct: 50, feePct: 10 }, 'buyer')).toEqual({ buyer: 100, seller: 90, fee: 10 })
    expect(cancelSplit({ status: 'working', escrow: 200, refundPct: 50, feePct: 10 }, 'buyer')).toEqual({ buyer: 0, seller: 180, fee: 20 })
    expect(cancelSplit({ status: 'prerelease', escrow: 200, refundPct: 100, feePct: 0 }, 'buyer')).toEqual({ buyer: 0, seller: 200, fee: 0 })
    expect(cancelSplit({ status: 'open', escrow: 0, refundPct: 50, feePct: 10 }, 'buyer')).toEqual({ buyer: 0, seller: 0, fee: 0 })
  })

  it('gehalten ist, was bezahlt und noch nicht erstattet oder ausgezahlt ist', () => {
    expect(escrowOf({ paid: 200, refunded: 0, payout: 0, marketFee: 0 })).toBe(200)
    expect(escrowOf({ paid: 200, refunded: 100, payout: 90, marketFee: 10 })).toBe(0)
    expect(escrowOf({ paid: 0, refunded: 5, payout: 0, marketFee: 0 })).toBe(0)
  })
})

describe('Marktplatz: Schritte und Streit', () => {
  it('nach der Zahlung kann jede Seite Streit melden; offen (vor der Einigung) nicht', () => {
    expect(requestActions(market(), 'buyer')).toEqual(['comment', 'dispute', 'cancel'])
    expect(requestActions(market(), 'provider')).toEqual(['steps', 'start', 'comment', 'dispute', 'cancel'])
    expect(requestActions(market({ status: 'working' }), 'provider')).toContain('complete')
    expect(requestActions(market({ status: 'open', turn: 'buyer' }), 'buyer')).not.toContain('dispute')
    // der Anbieter ist immer zugeteilt: kein Übernehmen
    expect(requestActions(market({ status: 'open', turn: 'provider', hasOffer: false }), 'provider')).not.toContain('take')
  })

  it('während eines Streits nur Kommentieren; wer gemeldet hat, kann zurückziehen, der Anbieter weiter stornieren', () => {
    expect(requestActions(market({ dispute: 'buyer' }), 'buyer')).toEqual(['undispute', 'comment'])
    expect(requestActions(market({ dispute: 'buyer' }), 'provider')).toEqual(['cancel', 'comment'])
    expect(requestActions(market({ dispute: 'provider', status: 'working' }), 'provider')).toEqual(['undispute', 'cancel', 'comment'])
    expect(requestActions(market({ dispute: 'buyer', status: 'done' }), 'buyer')).toEqual([])
  })

  it('zeigt „Streitfall“, solange der Auftrag läuft', () => {
    expect(requestStatusLabel(market({ dispute: 'buyer' }))).toBe('Streitfall')
    expect(requestStatusLabel(market({ dispute: 'buyer', status: 'done' }))).toBe('Abgeschlossen')
    expect(requestStatusLabel(market())).toBe('In Planung')
  })
})

describe('Marktplatz: Angebote', () => {
  const ok = { name: 'Reskin', description: 'Ich passe eine Uniform nach euren Wünschen an.', price: 200, refundPct: 50 }

  it('prüft Name, Beschreibung, Höchstpreis und Erstattung', () => {
    expect(marketOfferError(ok, 1000)).toBeNull()
    expect(marketOfferError({ ...ok, name: ' ' }, 1000)).toContain('Namen')
    expect(marketOfferError({ ...ok, description: 'zu kurz' }, 1000)).toContain('20 Zeichen')
    expect(marketOfferError({ ...ok, price: 1001 }, 1000)).toContain('Höchstens')
    expect(marketOfferError({ ...ok, price: 1.5 }, 1000)).toContain('ganze Zahl')
    expect(marketOfferError({ ...ok, refundPct: 101 }, 1000)).toContain('100 %')
  })

  it('braucht nach inhaltlichen Änderungen eine neue Freigabe', () => {
    expect(offerNeedsReview(ok, { ...ok })).toBe(false)
    expect(offerNeedsReview(ok, { ...ok, name: ' Reskin ' })).toBe(false)
    expect(offerNeedsReview(ok, { ...ok, price: 210 })).toBe(true)
    expect(offerNeedsReview(ok, { ...ok, refundPct: 0 })).toBe(true)
  })

  it('zeigt Angebote nur freigegeben und mit Anbieter', () => {
    const p = { status: 'active', type: 'service', availableFrom: null, availableTo: null, hiddenOutside: true }
    expect(productVisible(p, '2026-12-10')).toBe(true)
    expect(productVisible({ ...p, marketStatus: 'pending', sellerId: 1 }, '2026-12-10')).toBe(false)
    expect(productVisible({ ...p, marketStatus: 'approved', sellerId: 1 }, '2026-12-10')).toBe(true)
    expect(productVisible({ ...p, marketStatus: 'approved', sellerId: null }, '2026-12-10')).toBe(false)
    expect(productVisible({ ...p, marketStatus: 'rejected', sellerId: 1 }, '2026-12-10')).toBe(false)
  })

  it('Einstellungen haben Standardwerte und Grenzen', () => {
    const d = normalizeShopSettings({})
    expect(d.marketFeePct).toBe(10)
    expect(d.marketMaxPrice).toBe(1000)
    expect(d.marketMediator).toBe('shop.purchases')
    expect(d.marketRules).toContain('Arma 3')
    const n = normalizeShopSettings({ marketFeePct: 140, marketMaxPrice: 0, marketMediator: 'jeder', marketRules: '  Nur Reskins.  ' })
    expect(n.marketFeePct).toBe(100)
    expect(n.marketMaxPrice).toBe(1)
    expect(n.marketMediator).toBe('shop.purchases')
    expect(n.marketRules).toBe('Nur Reskins.')
  })
})

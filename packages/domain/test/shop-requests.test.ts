import { describe, expect, it } from 'vitest'
import {
  DEFAULT_REQUEST_TERMS, itemChangeError, limitError, newRequestError, normalizeRequestTerms, priorityLabel, priorityOptions, priorityPrice, priorityRank, priorityText,
  REQUEST_ACTIONS, REQUEST_ENTRY_LABELS, requestActionLabel, requestActions, type RequestState, requestStatusLabel, roundsExhausted, serviceCancelRefund,
  serviceKeepOnCancel, stepsError,
} from '../src/shop-requests.ts'

const st = (over: Partial<RequestState> = {}): RequestState => ({ kind: 'custom', status: 'open', turn: 'provider', infoRequested: false, hasOffer: false, ...over })

describe('Anfragen: Stand und Schritte', () => {
  it('benennt den Stand je Art und Zug', () => {
    expect(requestStatusLabel(st())).toBe('In Prüfung')
    expect(requestStatusLabel(st({ turn: 'buyer' }))).toBe('Limitierung vorgeschlagen')
    expect(requestStatusLabel(st({ status: 'done' }))).toBe('Freigeschaltet')
    expect(requestStatusLabel(st({ kind: 'service' }))).toBe('Angefragt')
    expect(requestStatusLabel(st({ kind: 'service', turn: 'buyer', infoRequested: true }))).toBe('Weitere Infos benötigt')
    expect(requestStatusLabel(st({ kind: 'service', turn: 'buyer', hasOffer: true }))).toBe('Angebot liegt vor')
    expect(requestStatusLabel(st({ kind: 'service', hasOffer: true }))).toBe('Gegenvorschlag')
    expect(requestStatusLabel(st({ kind: 'service', status: 'done' }))).toBe('Abgeschlossen')
    expect(requestStatusLabel(st({ kind: 'service', status: 'prerelease' }))).toBe('Prerelease')
  })

  it('individuelles Item: Prüfer am Zug schaltet frei, limitiert oder lehnt ab; Käufer nimmt an oder lehnt ab', () => {
    expect(requestActions(st(), 'provider')).toEqual(['unlock', 'limit', 'reject', 'comment'])
    expect(requestActions(st({ turn: 'buyer' }), 'provider')).toEqual(['reject', 'comment'])
    expect(requestActions(st({ turn: 'buyer' }), 'buyer')).toEqual(['accept', 'decline', 'comment', 'cancel'])
    expect(requestActions(st(), 'buyer')).toEqual(['comment', 'cancel'])
    expect(requestActions(st({ status: 'rejected' }), 'buyer')).toEqual([])
  })

  it('Dienstleistung: Anbieter macht das erste Angebot, Rückfrage sperrt Zustimmen, Übernehmen nur ohne Zuständigen', () => {
    const svc = (over: Partial<RequestState> = {}) => st({ kind: 'service', ...over })
    expect(requestActions(svc(), 'provider', false)).toEqual(['take', 'offer', 'info', 'comment', 'cancel'])
    expect(requestActions(svc(), 'provider')).toEqual(['offer', 'info', 'comment', 'cancel'])
    expect(requestActions(svc(), 'buyer')).toEqual(['comment', 'cancel'])
    expect(requestActions(svc({ turn: 'buyer', infoRequested: true, hasOffer: true }), 'buyer')).toEqual(['answer', 'comment', 'cancel'])
    expect(requestActions(svc({ turn: 'buyer', hasOffer: true }), 'buyer')).toEqual(['agree', 'counter', 'comment', 'cancel'])
    expect(requestActions(svc({ turn: 'buyer' }), 'provider')).toEqual(['comment', 'cancel'])
    expect(requestActions(svc({ status: 'planning' }), 'provider')).toEqual(['steps', 'start', 'comment', 'cancel'])
    expect(requestActions(svc({ status: 'working' }), 'provider')).toEqual(['steps', 'prerelease', 'complete', 'comment', 'cancel'])
    expect(requestActions(svc({ status: 'prerelease' }), 'buyer')).toEqual(['comment', 'cancel'])
  })

  it('hat für jeden Schritt einen Knopftext und für jede Verlaufsart einen Text', () => {
    for (const a of REQUEST_ACTIONS) expect(requestActionLabel(a, 'service')).not.toBe('')
    expect(requestActionLabel('complete', 'custom')).toBe('Freischalten')
    for (const k of ['request', 'offer', 'counter', 'agree', 'status', 'complete']) expect(REQUEST_ENTRY_LABELS[k]).toBeTruthy()
  })

  it('zählt Runden', () => {
    expect(roundsExhausted(1, 3)).toBe(false)
    expect(roundsExhausted(3, 3)).toBe(true)
  })
})

describe('Anfragen: Preise und Erstattung', () => {
  it('rechnet die Priorität auf den Preis (nie unter 0)', () => {
    const high = { mode: 'pct' as const, value: 50 }
    const low = { mode: 'fixed' as const, value: 30 }
    expect(priorityPrice(100, 'normal', high, low)).toBe(100)
    expect(priorityPrice(100, 'high', high, low)).toBe(150)
    expect(priorityPrice(100, 'low', high, low)).toBe(70)
    expect(priorityPrice(20, 'low', high, low)).toBe(0)
    expect(priorityText(high, 'high')).toBe('+50 %')
    expect(priorityText({ mode: 'fixed', value: 1500 }, 'low', 'Taler')).toBe('−1.500 Taler')
    expect(priorityLabel('high')).toBe('Hoch')
    expect([priorityRank('low'), priorityRank('normal'), priorityRank('high')]).toEqual([2, 1, 0])
  })

  it('bietet nur Prioritäten mit Wert über 0 an', () => {
    expect(priorityOptions(DEFAULT_REQUEST_TERMS)).toEqual(['normal'])
    expect(priorityOptions({ prioHigh: { mode: 'pct', value: 20 }, prioLow: { mode: 'fixed', value: 5 } })).toEqual(['normal', 'high', 'low'])
  })

  it('Storno: Anbieter gibt alles zurück, Käufer in Planung anteilig, in Arbeit nichts', () => {
    const r = { status: 'planning' as const, fee: 10, paid: 200, refundPct: 50 }
    expect(serviceCancelRefund(r, 'provider')).toBe(210)
    expect(serviceCancelRefund(r, 'buyer')).toBe(100)
    expect(serviceCancelRefund({ ...r, status: 'working' }, 'buyer')).toBe(0)
    expect(serviceCancelRefund({ ...r, status: 'open', paid: 0 }, 'buyer')).toBe(0)
    expect(serviceKeepOnCancel(r)).toBe(100)
  })
})

describe('Anfragen: Eingaben', () => {
  it('normalisiert die Bedingungen eines Produkts', () => {
    expect(normalizeRequestTerms(null)).toEqual(DEFAULT_REQUEST_TERMS)
    const t = normalizeRequestTerms({ rejectionFee: -5, requestFee: 12.6, planningRefundPct: 150, maxRounds: 0, deadlineDays: 400, providerId: 0, prioLow: { mode: 'pct', value: 300 }, linkItem: false })
    expect(t).toMatchObject({ rejectionFee: 0, requestFee: 13, planningRefundPct: 100, maxRounds: 1, deadlineDays: 90, providerId: null, linkItem: false })
    expect(t.prioLow).toEqual({ mode: 'pct', value: 100 })
  })

  it('prüft neue Anfragen', () => {
    expect(newRequestError('custom', { title: '', description: '', className: 'x' })).toContain('Namen')
    expect(newRequestError('custom', { title: 'Gewehr', description: '', className: '' })).toContain('Klassennamen')
    expect(newRequestError('custom', { title: 'Gewehr', description: '', className: 'mit leerzeichen' })).toContain('kein gültiger')
    expect(newRequestError('custom', { title: 'Gewehr', description: '', className: 'test_rifle.01-a' })).toBeNull()
    expect(newRequestError('service', { title: 'Mission', description: 'kurz' })).toContain('20 Zeichen')
    expect(newRequestError('service', { title: 'Mission', description: 'Eine erfundene Mission mit Funkplan.' })).toBeNull()
  })

  it('prüft Limitierung und Zeitplan', () => {
    expect(limitError('alle', [])).toContain('freischalten')
    expect(limitError('nur', [])).toContain('mindestens eine')
    expect(limitError('nur', ['Gibtsnicht'])).toContain('Unbekannte')
    expect(limitError('ausser', ['DMR'])).toBeNull()
    // neue Arsenal-Struktur: erlaubte Waffenklassen kommen vom Server
    expect(limitError('nur', ['Sturm'], ['Sturm', 'Sani'])).toBeNull()
    expect(limitError('nur', ['DMR'], ['Sturm'])).toBe('Unbekannte Waffenklasse „DMR“.')
    expect(itemChangeError({ className: 'muster_x', scope: 'nur', scopeClasses: ['Sani'] }, ['Sani'])).toBeNull()
    expect(stepsError([{ title: ' ', dueOn: null, status: 'open' }])).toContain('Titel')
    expect(stepsError([{ title: 'Skizze', dueOn: '10.12.2026', status: 'open' }])).toContain('Datum')
    expect(stepsError([{ title: 'Skizze', dueOn: '2026-12-10', status: 'done' }])).toBeNull()
    expect(stepsError(Array.from({ length: 31 }, () => ({ title: 'x', dueOn: null, status: 'open' as const })))).toContain('30')
  })

  it('Änderung eines freigeschalteten Items: gültiger Klassenname, Limitierung aufheben erlaubt', () => {
    expect(itemChangeError({ className: 'rhs_weap_m4', scope: 'alle', scopeClasses: [] })).toBeNull()
    expect(itemChangeError({ className: 'mit leerzeichen', scope: 'alle', scopeClasses: [] })).toContain('kein gültiger')
    expect(itemChangeError({ className: 'x', scope: 'nur', scopeClasses: [] })).toContain('mindestens eine')
    expect(itemChangeError({ className: 'x', scope: 'ausser', scopeClasses: ['DMR'] })).toBeNull()
  })
})

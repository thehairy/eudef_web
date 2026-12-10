import { describe, expect, it } from 'vitest'
import type { GlobalEvent } from '../src/credits.ts'
import {
  countedAmount, DEFAULT_DONATION_SETTINGS, donationBonusEvent, donationInputError, donationSettingsError, formatEuro, goalProgress, nextPeriod,
  normalizeDonationSettings, parseEuro, periodKey, periodLabel, periodRange, suggestedFee, syncDonationEvents,
} from '../src/donations.ts'

const st = (over: Record<string, unknown> = {}) => normalizeDonationSettings({ ...DEFAULT_DONATION_SETTINGS, ...over })

describe('Spenden: Zeiträume', () => {
  it('Schlüssel, Bereich, Folgezeitraum und Name', () => {
    expect(periodKey('2026-12-10', 'month')).toBe('2026-12')
    expect(periodKey('2026-11-30', 'quarter')).toBe('2026-Q4')
    expect(periodKey('2026-02-01', 'year')).toBe('2026')
    expect(periodRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
    expect(periodRange('2026-Q4')).toEqual({ from: '2026-10-01', to: '2026-12-31' })
    expect(periodRange('2027')).toEqual({ from: '2027-01-01', to: '2027-12-31' })
    expect(nextPeriod('2026-12')).toBe('2027-01')
    expect(nextPeriod('2026-Q4')).toBe('2027-Q1')
    expect(nextPeriod('2026-Q2')).toBe('2026-Q3')
    expect(nextPeriod('2026')).toBe('2027')
    expect(periodLabel('2026-12')).toBe('Dezember 2026')
    expect(periodLabel('2026-Q4')).toBe('Q4 2026')
  })
})

describe('Spenden: Beträge', () => {
  it('Euro lesen und schreiben', () => {
    expect(parseEuro('12,50')).toBe(1250)
    expect(parseEuro('12.5 €')).toBe(1250)
    expect(parseEuro('5')).toBe(500)
    expect(parseEuro('1,234')).toBeNull()
    expect(parseEuro('-3')).toBeNull()
    expect(formatEuro(1250)).toBe('12,50 €')
    expect(formatEuro(500)).toBe('5 €')
    expect(formatEuro(123456)).toBe('1.234,56 €')
  })
  it('ab dem Mindestbetrag voll, darunter nach Gebühren', () => {
    expect(countedAmount(500, 47, 500)).toBe(500)
    expect(countedAmount(499, 47, 500)).toBe(452)
    expect(countedAmount(30, 40, 500)).toBe(0)
    expect(suggestedFee(1000, { pct: 2.49, fixed: 35 })).toBe(60)
    expect(suggestedFee(10, { pct: 2.49, fixed: 35 })).toBe(10)
  })
  it('Fortschritt und Ausnahmen je Zeitraum', () => {
    const s = st({ goal: { period: 'month', amount: 10000, overrides: { '2026-12': 20000, '2026-Q4': 1, 'quatsch': 5 } } })
    expect(s.goal.overrides).toEqual({ '2026-12': 20000 })
    expect(goalProgress(s, '2026-12', 15000)).toMatchObject({ goal: 20000, pct: 75, reached: false, label: 'Dezember 2026' })
    expect(goalProgress(s, '2027-01', 10000).reached).toBe(true)
    expect(goalProgress(st(), '2027-01', 10000)).toMatchObject({ goal: 0, pct: 0, reached: false })
  })
})

describe('Spenden: Einstellungen und Eingaben', () => {
  it('prüft Knöpfe und Empfänger', () => {
    expect(donationSettingsError(st())).toBeNull()
    expect(donationSettingsError(st({ enabled: true, buttons: [{ label: '5 €', url: 'https://www.paypal.me/x/5' }] }))).toMatch(/Geld bekommt/)
    expect(donationSettingsError(st({ enabled: true, recipient: 'Erfundene Person' }))).toMatch(/mindestens einen Knopf/)
    expect(donationSettingsError(st({ buttons: [{ label: '5 €', url: 'http://unsicher.example' }] }))).toMatch(/https/)
    expect(donationSettingsError(st({ buttons: [{ label: '5 €', url: 'https://localhost/x' }] }))).toMatch(/https/)
    expect(donationSettingsError(st({ buttons: [{ label: '5 €', url: 'https://www.paypal.me/x y' }] }))).toMatch(/https/)
    expect(donationSettingsError(st({ buttons: [{ label: '5 €', url: `https://${'!.'.repeat(20_000)} ` }] }))).toMatch(/https/)
    expect(donationSettingsError(st({ buttons: [{ label: '5 €', url: 'https://ko-fi.com/beispiel' }] }))).toBeNull()
    expect(donationSettingsError(st({ enabled: true, recipient: 'Erfundene Person', buttons: [{ label: '5 €', url: 'https://www.paypal.me/x/5' }] }))).toBeNull()
  })
  it('bereinigt Werte', () => {
    const s = normalizeDonationSettings({ fee: { pct: 2.4999, fixed: -3 }, bonus: { enabled: true, factor: 50, types: ['drill', 'kaputt'] }, goal: { period: 'woche' } })
    expect(s.fee).toEqual({ pct: 2.5, fixed: 0 })
    expect(s.bonus).toEqual({ enabled: true, factor: 100, types: ['drill'] })
    expect(s.goal.period).toBe('month')
  })
  it('prüft einen Eingang', () => {
    const d = { memberId: 1, amount: 1000, fee: 60, receivedOn: '2026-12-09', method: 'paypal' as const, reference: '', named: true, note: '' }
    expect(donationInputError(d, '2026-12-10')).toBeNull()
    expect(donationInputError({ ...d, amount: 0 }, '2026-12-10')).toMatch(/Betrag/)
    expect(donationInputError({ ...d, fee: 2000 }, '2026-12-10')).toMatch(/höher/)
    expect(donationInputError({ ...d, receivedOn: '2026-12-11' }, '2026-12-10')).toMatch(/Zukunft/)
    expect(donationInputError({ ...d, memberId: null }, '2026-12-10')).toMatch(/nur mit Mitglied/)
  })
})

describe('Spenden: Credits-Bonus', () => {
  const s = st({ bonus: { enabled: true, factor: 200, types: [] } })
  const other: GlobalEvent = { id: 'x1', title: 'Weihnachten', from: '2026-12-24', to: '2026-12-26', factor: 150, types: [] }
  it('Event im Folgezeitraum', () => {
    expect(donationBonusEvent(s, '2026-12')).toEqual({ id: 'spende-2026-12', title: 'Spendenziel Dezember 2026', from: '2027-01-01', to: '2027-01-31', factor: 200, types: [] })
  })
  it('legt künftige an, behält angefangene, lässt andere Events stehen', () => {
    const today = '2026-12-10'
    expect(syncDonationEvents([other], s, ['2026-12'], today).map(e => e.id)).toEqual(['x1', 'spende-2026-12'])
    // Ziel nicht mehr erreicht: künftiger Bonus fällt weg
    expect(syncDonationEvents([other, donationBonusEvent(s, '2026-12')], s, [], today).map(e => e.id)).toEqual(['x1'])
    // Laufender Bonus bleibt, auch ohne erreichtes Ziel
    expect(syncDonationEvents([donationBonusEvent(s, '2026-11')], s, [], today).map(e => e.id)).toEqual(['spende-2026-11'])
    // Ziel nachträglich erreicht, Folgezeitraum läuft noch: kommt dazu; schon vorbei: nicht
    expect(syncDonationEvents([], s, ['2026-11', '2026-10'], today).map(e => e.id)).toEqual(['spende-2026-11'])
    // Kopplung aus: künftige fallen weg
    expect(syncDonationEvents([donationBonusEvent(s, '2026-12')], { ...s, bonus: { ...s.bonus, enabled: false } }, ['2026-12'], today)).toEqual([])
  })
})

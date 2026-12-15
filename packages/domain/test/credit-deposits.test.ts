import { describe, expect, it } from 'vitest'
import {
  addCalendarDays, DEFAULT_DEPOSIT_SETTINGS, depositEarlyFee, depositFactor, depositInterest, depositMaxAmount, depositMonthly, depositRate,
  depositRequestError, depositSettingsError, normalizeDepositSettings,
} from '../src/credit-deposits.ts'

const link = DEFAULT_DEPOSIT_SETTINGS.link
const on = { ...DEFAULT_DEPOSIT_SETTINGS, enabled: true }

describe('Festgeld (FED-13)', () => {
  it('Standard: aus, Gebühr beim vorzeitigen Auflösen, 5 Laufzeiten, Index steigt mit', () => {
    const st = normalizeDepositSettings(undefined)
    expect(st).toMatchObject({ enabled: false, early: 'fee', earlyFeePct: 10, minAmount: 100, maxTotal: 2000, maxCount: 3 })
    expect(st.tiers.map(t => t.days)).toEqual([7, 14, 30, 60, 90])
    expect(st.link).toMatchObject({ source: 'index', direction: 'up', strength: 100, min: 0.5, max: 1.5, excludeFromIndex: true })
  })

  it('normalisiert: sortiert Laufzeiten, wirft leere raus, Obergrenze nie unter Untergrenze', () => {
    const st = normalizeDepositSettings({ tiers: [{ days: 30, pct: '3,04' }, { days: 0, pct: 1 }, { days: 7, pct: 0.5 }], link: { min: 2, max: 1, source: 'quatsch' } })
    expect(st.tiers).toEqual([{ days: 7, pct: 0.5 }, { days: 30, pct: 3 }])
    expect(st.link).toMatchObject({ min: 2, max: 2, source: 'index' })
  })

  it('Prüfung der Einstellungen', () => {
    expect(depositSettingsError(on)).toBeNull()
    expect(depositSettingsError({ ...on, tiers: [{ days: 7, pct: 1 }, { days: 7, pct: 2 }] })).toContain('nur einmal')
    expect(depositSettingsError({ ...on, tiers: [] })).toContain('mindestens eine')
    expect(depositSettingsError({ ...on, tiers: [{ days: 7, pct: 0 }] })).toContain('über 0')
    expect(depositSettingsError({ ...on, maxTotal: 50 })).toContain('Höchstbetrag')
  })

  it('Faktor: steigt mit der Inflation, zwischen Unter- und Obergrenze; ohne Wert oder Kopplung 1', () => {
    expect(depositFactor(108, link)).toBeCloseTo(1.08)
    expect(depositFactor(300, link)).toBe(1.5)
    expect(depositFactor(20, link)).toBe(0.5)
    expect(depositFactor(110, { ...link, direction: 'down' })).toBeCloseTo(0.9)
    expect(depositFactor(110, { ...link, strength: 50 })).toBeCloseTo(1.05)
    expect(depositFactor(null, link)).toBe(1)
    expect(depositFactor(140, { ...link, source: 'none' })).toBe(1)
  })

  it('Satz, Zinsen, Monatswert und Gebühr wie im Mockup', () => {
    expect(depositRate(3, 108, link)).toBe(3.2)
    expect(depositRate(10.5, 108, link)).toBe(11.3)
    expect(depositInterest(500, 3.2)).toBe(16)
    expect(depositInterest(300, 1.1)).toBe(3)
    expect(depositMonthly(3.2, 30)).toBe(3.2)
    expect(depositMonthly(0.5, 7)).toBe(2.1)
    expect(depositEarlyFee(500, { early: 'fee', earlyFeePct: 10 })).toBe(50)
    expect(depositEarlyFee(500, { early: 'forfeit', earlyFeePct: 10 })).toBe(0)
  })

  it('Anlegen: Laufzeit, Betrag, verfügbar, Höchstbetrag, Anzahl', () => {
    const r = { amount: 500, days: 30, available: 1840, running: 0, count: 0 }
    expect(depositRequestError(r, on)).toBeNull()
    expect(depositRequestError(r, DEFAULT_DEPOSIT_SETTINGS)).toContain('ausgeschaltet')
    expect(depositRequestError({ ...r, days: 31 }, on)).toContain('Laufzeit')
    expect(depositRequestError({ ...r, amount: 50 }, on)).toContain('Mindestens 100')
    expect(depositRequestError({ ...r, available: 400 }, on)).toContain('nur 400')
    expect(depositRequestError({ ...r, running: 1800 }, on)).toContain('noch 200 möglich')
    expect(depositRequestError({ ...r, count: 3 }, on)).toContain('3 Anlagen')
    expect(depositMaxAmount(1340, 1800, on)).toBe(200)
    expect(depositMaxAmount(1340, 0, { ...on, maxTotal: 0 })).toBe(1340)
  })

  it('Fälligkeit über Monats- und Jahresgrenzen', () => {
    expect(addCalendarDays('2026-12-15', 30)).toBe('2027-01-14')
    expect(addCalendarDays('2026-12-01', 30)).toBe('2026-12-31')
  })
})

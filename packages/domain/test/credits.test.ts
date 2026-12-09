import { describe, expect, it } from 'vitest'
import {
  bestGlobalEvent, creditAccountEligible, creditsConfigError, DEFAULT_CREDITS_CONFIG, formatCredits, normalizeCreditsConfig, normalizeCreditsSettings,
  operationCredits, opOfRef, promotionCredits, roundCredits, streakHits,
} from '../src/credits.ts'

const cfg = normalizeCreditsConfig({
  ...DEFAULT_CREDITS_CONFIG,
  roleBonus: [{ kind: 'role', roleId: 7, mode: 'pct', value: 25 }, { kind: 'builder', roleId: null, mode: 'fixed', value: 20 }, { kind: 'zeus', roleId: null, mode: 'fixed', value: 15 }],
  events: [
    { id: 'a', title: 'Jahrestag', from: '2091-05-01', to: '2091-05-03', factor: 200, types: [] },
    { id: 'b', title: 'Woche', from: '2091-05-01', to: '2091-05-07', factor: 150, types: ['main_event'] },
  ],
})
const base = { type: 'main_event' as const, day: '2091-05-10', participated: true, hours: 3.9, offDutyOff: false, roleId: null, builder: false, zeus: false }

describe('Credits-Einstellungen', () => {
  it('fehlende und kaputte Werte bekommen Standardwerte, Grenzen gelten', () => {
    const s = normalizeCreditsSettings({ enabled: 'ja', currency: '  ', rev: -3, config: { rates: { main_event: 5000, drill: 'x' }, roleBonus: [{ kind: 'role' }, { kind: 'nope' }] } })
    expect(s.enabled).toBe(false)
    expect(s.currency).toBe('Credits')
    expect(s.rev).toBe(0)
    expect(s.config.rates.main_event).toBe(1000)
    expect(s.config.rates.drill).toBe(DEFAULT_CREDITS_CONFIG.rates.drill)
    expect(s.config.roleBonus).toEqual([])
  })

  it('Prüfung: Ende vor Beginn, Faktor ≤ 100 %, doppelte Rolle', () => {
    expect(creditsConfigError(cfg)).toBeNull()
    expect(creditsConfigError({ ...cfg, events: [{ id: 'x', title: 'A', from: '2091-02-02', to: '2091-02-01', factor: 200, types: [] }] })).toMatch(/Ende/)
    expect(creditsConfigError({ ...cfg, events: [{ id: 'x', title: 'A', from: '2091-02-01', to: '2091-02-01', factor: 100, types: [] }] })).toMatch(/Faktor/)
    expect(creditsConfigError({ ...cfg, roleBonus: [cfg.roleBonus[0]!, cfg.roleBonus[0]!] })).toMatch(/einmal/)
  })
})

describe('Abrechnung eines Einsatzes', () => {
  it('Teilnahme: Stunden × Satz, kaufmännisch gerundet', () => {
    expect(operationCredits(cfg, base)).toEqual([{ source: 'participation', amount: 39, note: '3,9 h × 10' }])
    expect(operationCredits(cfg, { ...base, hours: 0.15 })[0]!.amount).toBe(2)
    expect(roundCredits(0.5)).toBe(1)
    expect(roundCredits(38.999999999)).toBe(39)
    expect(roundCredits(-2.5)).toBe(-3)
  })

  it('Offduty ohne Wertung, abgeschalteter Eventtyp und abgeschaltete Quelle bringen nichts', () => {
    expect(operationCredits(cfg, { ...base, type: 'off_duty', offDutyOff: true })).toEqual([])
    expect(operationCredits({ ...cfg, types: { ...cfg.types, main_event: false } }, { ...base, builder: true })).toEqual([])
    expect(operationCredits({ ...cfg, sources: { ...cfg.sources, participation: false } }, base)).toEqual([])
  })

  it('globales Event: höchster Faktor gilt, nur passende Eventtypen', () => {
    expect(bestGlobalEvent(cfg.events, '2091-05-02', 'main_event')?.id).toBe('a')
    expect(bestGlobalEvent(cfg.events, '2091-05-05', 'main_event')?.id).toBe('b')
    expect(bestGlobalEvent(cfg.events, '2091-05-05', 'drill')).toBeNull()
    const parts = operationCredits(cfg, { ...base, day: '2091-05-02' })
    expect(parts.find(p => p.source === 'event')).toEqual({ source: 'event', amount: 39, note: 'Jahrestag (200 %)' })
  })

  it('Rollen-Zusatz: Prozent auf die Teilnahme und feste Beträge, auch ohne Teilnahme (Missionsbauer, Zeus)', () => {
    const parts = operationCredits(cfg, { ...base, roleId: 7, builder: true }, id => `R${id}`)
    expect(parts.find(p => p.source === 'role')).toEqual({ source: 'role', amount: 30, note: 'R7, Missionsbauer' })
    const zeusOnly = operationCredits(cfg, { ...base, participated: false, hours: 0, zeus: true })
    expect(zeusOnly).toEqual([{ source: 'role', amount: 15, note: 'Zeus' }])
  })
})

describe('Serie, Beförderung, Anzeige', () => {
  it('Serie: N in Folge, unentschuldigt setzt zurück, entschuldigt pausiert, danach von vorn', () => {
    const seq = ['present', 'excused', 'present', 'present', 'unexcused', 'present', 'present'].map((mark, i) => ({ i, mark: mark as 'present' | 'excused' | 'unexcused' }))
    expect(streakHits(seq, () => 2).map(x => x.i)).toEqual([2, 6])
    expect(streakHits(seq, () => 0)).toEqual([])
  })

  it('Beförderung: Betrag je Rang überschreibt den Standard, Quelle aus = 0', () => {
    const c = { ...cfg, promotion: { default: 25, ranks: { 9: 100 } } }
    expect(promotionCredits(c, 9)).toBe(100)
    expect(promotionCredits(c, 3)).toBe(25)
    expect(promotionCredits({ ...c, sources: { ...c.sources, promotion: false } }, 9)).toBe(0)
  })

  it('Konto ab Rang; Anzeige mit Tausenderpunkt und Vorzeichen; Bezug op:<id>', () => {
    expect(creditAccountEligible({ kind: 'person', discharged: false, rankKey: 5 }, 5)).toBe(true)
    expect(creditAccountEligible({ kind: 'person', discharged: false, rankKey: 4 }, 5)).toBe(false)
    expect(creditAccountEligible({ kind: 'person', discharged: true, rankKey: 9 }, 5)).toBe(false)
    expect(creditAccountEligible({ kind: 'placeholder', discharged: false, rankKey: 9 }, null)).toBe(false)
    expect(formatCredits(1234)).toBe('1.234')
    expect(formatCredits(-50)).toBe('−50')
    expect(formatCredits(5, { sign: true })).toBe('+5')
    expect(opOfRef('op:42')).toBe(42)
    expect(opOfRef('rank:42')).toBeNull()
  })
})

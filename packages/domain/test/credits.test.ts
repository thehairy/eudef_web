import { describe, expect, it } from 'vitest'
import {
  bestGlobalEvent, creditAccountEligible, creditsConfigError, DEFAULT_CREDITS_CONFIG, formatCredits, normalizeCreditsConfig, normalizeCreditsSettings,
  operationCredits, opOfRef, promotionCredits, rankBonusAmount, rankBonusPct, roundCredits, streakHits,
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
    const c = { ...cfg, promotion: { ...cfg.promotion, default: 25, ranks: { 9: 100 } } }
    expect(promotionCredits(c, 9)).toBe(100)
    expect(promotionCredits(c, 3)).toBe(25)
    expect(promotionCredits({ ...c, sources: { ...c.sources, promotion: false } }, 9)).toBe(0)
  })

  it('Rang-Zuschlag (WUN-70): Stufen ab Rang nach Rangfolge, höchste oder Summe, Quelle aus = 0', () => {
    // Rang-IDs 7 (Schlüssel 70) und 13 (Schlüssel 130); Schlüssel in der Rangfolge der Mitgliederliste
    const keys: Record<number, number> = { 7: 70, 13: 130 }
    const keyOf = (id: number) => keys[id]
    const steps = [{ rankId: 13, pct: 20 }, { rankId: 7, pct: 10 }]
    const c = { ...cfg, promotion: { ...cfg.promotion, bonus: { ...cfg.promotion.bonus, steps } } }
    expect(rankBonusPct(c, 69, keyOf).pct).toBe(0)
    expect(rankBonusPct(c, 70, keyOf)).toEqual({ pct: 10, step: { rankId: 7, pct: 10 } })
    expect(rankBonusPct(c, 200, keyOf).pct).toBe(20)
    expect(rankBonusPct({ ...c, promotion: { ...c.promotion, bonus: { ...c.promotion.bonus, stack: 'sum' } } }, 200, keyOf).pct).toBe(30)
    expect(rankBonusPct({ ...c, sources: { ...c.sources, rankBonus: false } }, 200, keyOf).pct).toBe(0)
    expect(rankBonusPct(c, null, keyOf).pct).toBe(0)
    // Standard: nur auf die Teilnahme; Event nur mit Haken
    expect(rankBonusAmount(c, 10, { participation: 30, event: 30, role: 20 })).toEqual({ base: 30, amount: 3 })
    const all = { ...c, promotion: { ...c.promotion, bonus: { ...c.promotion.bonus, applies: { ...c.promotion.bonus.applies, event: true, amounts: true } } } }
    expect(rankBonusAmount(all, 10, { participation: 30, event: 30, aar: 10, feedback: 5 })).toEqual({ base: 75, amount: 8 })
    expect(rankBonusAmount(c, 0, { participation: 30 }).amount).toBe(0)
  })

  it('Rang-Zuschlag: Einstellungen werden geprüft und begrenzt', () => {
    const n = normalizeCreditsConfig({ promotion: { bonus: { steps: [{ rankId: 7, pct: 5000 }, { rankId: 7, pct: 5 }, { rankId: 'x', pct: 5 }], stack: 'egal', applies: { event: true } } } })
    expect(n.promotion.bonus.steps).toEqual([{ rankId: 7, pct: 1000 }])
    expect(n.promotion.bonus.stack).toBe('max')
    expect(n.promotion.bonus.applies).toEqual({ participation: true, event: true, role: false, streak: false, amounts: false, milestone: false })
    expect(normalizeCreditsConfig({}).promotion.bonus.steps).toEqual([])
    const dup = { ...n, promotion: { ...n.promotion, bonus: { ...n.promotion.bonus, steps: [{ rankId: 7, pct: 5 }, { rankId: 7, pct: 6 }] } } }
    expect(creditsConfigError(dup)).toMatch(/nur einmal/)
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

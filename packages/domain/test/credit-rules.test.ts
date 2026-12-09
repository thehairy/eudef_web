import { describe, expect, it } from 'vitest'
import {
  type CreditRuleStats, creditRuleError, creditRuleText, EMPTY_RULE_STATS, longestCreditStreak, median, monthRange,
  normalizeRuleConditions, ruleLevel, ruleLogicChanged, ruleProgress,
} from '../src/index.ts'

const stats = (x: Partial<CreditRuleStats>): CreditRuleStats => ({ ...EMPTY_RULE_STATS, ...x })
const labels = { area: (id: number) => (id === 3 ? 'Kern-Infanterie' : `Bereich ${id}`), milestone: (id: number) => `M${id}` }

describe('Meilenstein-Regeln', () => {
  it('liest nur bekannte Bedingungen und braucht je Art die Angabe', () => {
    const c = normalizeRuleConditions([
      { kind: 'hours_area', value: 100, areaId: 3 },
      { kind: 'nope', value: 1 },
      { kind: 'ops_type', value: 5, type: 'main_event', areaId: 9 },
      { kind: 'milestone', value: 77, milestoneId: 4 },
      { kind: 'hours_type', value: 10, type: 'quatsch' },
    ])
    expect(c).toEqual([
      { kind: 'hours_area', value: 100, areaId: 3 },
      { kind: 'ops_type', value: 5, type: 'main_event' },
      { kind: 'milestone', value: 1, milestoneId: 4 },
      { kind: 'hours_type', value: 10 },
    ])
    const base = { name: 'Test', amount: 50, repeat: true, active: true }
    expect(creditRuleError({ ...base, conditions: c })).toContain('Eventtyp')
    expect(creditRuleError({ ...base, conditions: [] })).toContain('Bedingung')
    expect(creditRuleError({ ...base, amount: 0, conditions: c.slice(0, 1) })).toContain('Betrag')
    expect(creditRuleError({ ...base, conditions: [{ kind: 'ops_total', value: 2.5 }] })).toContain('ganze Zahl')
    expect(creditRuleError({ ...base, conditions: [{ kind: 'milestone', value: 1, milestoneId: 4 }] })).toContain('wiederholen')
    expect(creditRuleError({ ...base, conditions: c.slice(0, 2) })).toBeNull()
  })

  it('Stufe = Minimum über die Bedingungen, einmalig höchstens 1', () => {
    const rule = { repeat: true, conditions: normalizeRuleConditions([{ kind: 'hours_area', value: 100, areaId: 3 }, { kind: 'ops_total', value: 10 }]) }
    const st = stats({ areaHours: new Map([[3, 350]]), ops: 25 })
    expect(ruleLevel(rule, st)).toBe(2)
    expect(ruleLevel({ ...rule, repeat: false }, st)).toBe(1)
    expect(ruleLevel(rule, stats({ areaHours: new Map([[3, 99.999999999]]), ops: 10 }))).toBe(1)
    expect(ruleLevel(rule, stats({ areaHours: new Map([[3, 99.5]]), ops: 10 }))).toBe(0)
  })

  it('Meilenstein begrenzt nur; nur Meilensteine = 1 wenn erreicht', () => {
    const conditions = normalizeRuleConditions([{ kind: 'milestone', milestoneId: 4 }, { kind: 'hours_total', value: 50 }])
    expect(ruleLevel({ repeat: true, conditions }, stats({ hours: 120, milestones: new Set([4]) }))).toBe(2)
    expect(ruleLevel({ repeat: true, conditions }, stats({ hours: 120 }))).toBe(0)
    expect(ruleLevel({ repeat: false, conditions: conditions.slice(0, 1) }, stats({ milestones: new Set([4]) }))).toBe(1)
  })

  it('Fortschritt zur nächsten Stufe', () => {
    const rule = { repeat: true, conditions: normalizeRuleConditions([{ kind: 'hours_total', value: 100 }, { kind: 'ops_total', value: 10 }]) }
    const p = ruleProgress(rule, stats({ hours: 150, ops: 30 }), 1)
    expect(p.next).toBe(2)
    expect(p.pct).toBeCloseTo(0.75)
    expect(p.parts.map(x => x.target)).toEqual([200, 20])
    expect(ruleProgress({ ...rule, repeat: false }, stats({ hours: 150 }), 1).pct).toBe(1)
  })

  it('längste Serie: entschuldigt pausiert, unentschuldigt unterbricht', () => {
    expect(longestCreditStreak(['present', 'present', 'excused', 'present', 'unexcused', 'present'])).toBe(3)
    expect(longestCreditStreak([])).toBe(0)
  })

  it('Regel als Satz und Erkennen geänderter Logik', () => {
    const rule = { repeat: true, amount: 50, conditions: normalizeRuleConditions([{ kind: 'hours_area', value: 100, areaId: 3 }, { kind: 'ops_type', value: 4, type: 'main_event' }]) }
    expect(creditRuleText(rule, labels)).toBe('Alle 100 h im Bereich Kern-Infanterie und 4 × Hauptevent: 50 Credits')
    expect(creditRuleText({ ...rule, repeat: false }, labels, 'Taler')).toMatch(/^Einmal bei .*: 50 Taler$/)
    expect(ruleLogicChanged(rule, { ...rule })).toBe(false)
    expect(ruleLogicChanged(rule, { ...rule, repeat: false })).toBe(true)
    expect(ruleLogicChanged(rule, { ...rule, conditions: rule.conditions.slice(1) })).toBe(true)
  })

  it('Median und Monatsliste', () => {
    expect(median([])).toBe(0)
    expect(median([5, 1, 3])).toBe(3)
    expect(median([4, 1, 3, 2])).toBe(2.5)
    expect(monthRange('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
  })
})

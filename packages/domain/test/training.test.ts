import { describe, expect, it } from 'vitest'
import { conditionProgress, deriveUnlock, lmsKey, pendingGrants, ruleConditionText, type TrainingProgress, type UnlockCode, type UnlockContext, type UnlockRule, unlockRuleText } from '../src/index.ts'

/* Ausbildungscenter: Regeln mit Stunden-/Meilenstein-Bedingungen werden einmalig vergeben, nicht live berechnet */
const ctx = (own: [number, UnlockCode][] = [], rules: UnlockRule[] = [], extra: Partial<UnlockContext> = {}): UnlockContext => ({
  own: new Map(own), baseRoleIds: new Set(), rules, ...extra,
})
const progress = (p: Partial<{ role: [number, number][], area: [number, number, number][], ms: number[] }> = {}): TrainingProgress => ({
  roleHours: new Map(p.role ?? []),
  areas: new Map((p.area ?? []).map(([id, operation, training]) => [id, { operation, training }])),
  milestones: new Set(p.ms ?? []),
})
const rule = (x: Partial<UnlockRule>): UnlockRule => ({ id: 1, ifRoleId: null, ifLevels: [], thenRoleIds: [2], thenLevel: 'X', ...x })

describe('Ausbildungscenter-Regeln', () => {
  const grenadier = rule({ conditions: [{ kind: 'roleHours', roleId: 1, hours: 20 }, { kind: 'milestone', milestoneId: 9 }] })

  it('alle Bedingungen müssen erfüllt sein (UND)', () => {
    expect(pendingGrants(ctx([], [grenadier]), progress({ role: [[1, 25]] }), new Map())).toEqual([])
    expect(pendingGrants(ctx([], [grenadier]), progress({ ms: [9], role: [[1, 19.99]] }), new Map())).toEqual([])
    const got = pendingGrants(ctx([], [grenadier]), progress({ ms: [9], role: [[1, 20]] }), new Map())
    expect(got.map(g => [g.roleId, g.level])).toEqual([[2, 'X']])
  })

  it('wirkt nicht live (deriveUnlock ignoriert sie)', () => {
    expect(deriveUnlock(ctx([], [grenadier]), 2).code).toBe('-')
  })

  it('Einsätze in einer Rolle (Anzahl)', () => {
    const c = { kind: 'roleEvents', roleId: 3, count: 2 } as const
    expect(conditionProgress(c, progress())).toEqual({ have: 0, need: 2, met: false })
    expect(conditionProgress(c, { ...progress(), roleEvents: new Map([[3, 2]]) })).toEqual({ have: 2, need: 2, met: true })
    expect(ruleConditionText(c, { role: () => 'Grenadier' })).toBe('mind. 2 Einsätze als Grenadier')
    expect(ruleConditionText({ ...c, count: 1 }, { role: () => 'Grenadier' })).toBe('mind. 1 Einsatz als Grenadier')
  })

  it('Einsätze im Bereich (Anzahl)', () => {
    const c = { kind: 'areaEvents', areaId: 5, count: 3 } as const
    expect(conditionProgress(c, progress())).toEqual({ have: 0, need: 3, met: false })
    expect(conditionProgress(c, { ...progress(), areaEvents: new Map([[5, 2]]) })).toEqual({ have: 2, need: 3, met: false })
    expect(conditionProgress(c, { ...progress(), areaEvents: new Map([[5, 4]]) })).toEqual({ have: 4, need: 3, met: true })
    expect(ruleConditionText(c, { role: () => '', area: () => 'Infanterie' })).toBe('mind. 3 Einsätze in Infanterie')
    expect(ruleConditionText({ ...c, count: 1 }, { role: () => '', area: () => 'Infanterie' })).toBe('mind. 1 Einsatz in Infanterie')
  })

  it('Einsatz- und Ausbildungszeit im Bereich', () => {
    const r = rule({ thenLevel: '1', conditions: [{ kind: 'areaHours', areaId: 5, type: 'operation', hours: 30 }, { kind: 'areaHours', areaId: 5, type: 'training', hours: 6 }] })
    expect(pendingGrants(ctx([], [r]), progress({ area: [[5, 30, 5]] }), new Map())).toEqual([])
    expect(pendingGrants(ctx([], [r]), progress({ area: [[5, 30, 6]] }), new Map()).map(g => g.level)).toEqual(['1'])
  })

  it('nichts vergeben bei Verboten, gesperrter Rolle, gleich hoher eigener Freigabe oder schon einmal vergebener Stufe', () => {
    const p = progress({ ms: [9], role: [[1, 50]] })
    expect(pendingGrants(ctx([[2, 'N']], [grenadier]), p, new Map())).toEqual([])
    expect(pendingGrants(ctx([], [grenadier], { lockedRoleIds: new Set([2]) }), p, new Map())).toEqual([])
    expect(pendingGrants(ctx([[2, 'X']], [grenadier]), p, new Map())).toEqual([])
    // von Hand gesenkt nach der Vergabe → nicht erneut vergeben
    expect(pendingGrants(ctx([[2, '2']], [grenadier]), p, new Map([[2, 'X']]))).toEqual([])
    // eigene Ausnahme bei gesperrter Rolle → darf angehoben werden
    expect(pendingGrants(ctx([[2, '2']], [grenadier], { lockedRoleIds: new Set([2]) }), p, new Map()).map(g => g.level)).toEqual(['X'])
  })

  it('mit Rollen-/Rang-Teil: der muss zusätzlich passen', () => {
    const r = rule({ rankIds: [7], conditions: [{ kind: 'milestone', milestoneId: 9 }] })
    expect(pendingGrants(ctx([], [r], { rankId: 6 }), progress({ ms: [9] }), new Map())).toEqual([])
    expect(pendingGrants(ctx([], [r], { rankId: 7 }), progress({ ms: [9] }), new Map())).toHaveLength(1)
  })

  it('höchste Stufe je Rolle gewinnt', () => {
    const a = rule({ id: 1, thenLevel: '2', conditions: [{ kind: 'milestone', milestoneId: 9 }] })
    const b = rule({ id: 2, thenLevel: 'X', conditions: [{ kind: 'milestone', milestoneId: 9 }] })
    expect(pendingGrants(ctx([], [a, b]), progress({ ms: [9] }), new Map()).map(g => [g.level, g.rule.id])).toEqual([['X', 2]])
  })

  it('ODER: UND bindet stärker – (A und B) oder C', () => {
    const r = rule({ conditions: [
      { kind: 'roleHours', roleId: 1, hours: 20 },
      { kind: 'milestone', milestoneId: 9 },
      { kind: 'milestone', milestoneId: 8, or: true },
    ] })
    expect(pendingGrants(ctx([], [r]), progress({ role: [[1, 25]] }), new Map())).toEqual([])
    expect(pendingGrants(ctx([], [r]), progress({ role: [[1, 25]], ms: [9] }), new Map())).toHaveLength(1)
    expect(pendingGrants(ctx([], [r]), progress({ ms: [8] }), new Map())).toHaveLength(1)
    // „oder“ an der ersten Bedingung zählt nicht
    const first = rule({ conditions: [{ kind: 'milestone', milestoneId: 9, or: true }, { kind: 'milestone', milestoneId: 8 }] })
    expect(pendingGrants(ctx([], [first]), progress({ ms: [8] }), new Map())).toEqual([])
    const labels = { role: (id: number) => `R${id}`, milestone: (id: number) => `M${id}` }
    expect(unlockRuleText(r, labels)).toBe('Wenn (mind. 20 h als R1 und Meilenstein „M9“) oder Meilenstein „M8“, dann R2 mindestens Freigeschaltet')
    expect(unlockRuleText({ ...r, rankIds: [7] }, { ...labels, rank: (id: number) => `Rang${id}` }))
      .toBe('Wenn Rang Rang7 und ((mind. 20 h als R1 und Meilenstein „M9“) oder Meilenstein „M8“), dann R2 mindestens Freigeschaltet')
  })

  it('Texte', () => {
    const labels = { role: (id: number) => `R${id}`, area: (id: number) => `B${id}`, milestone: (id: number) => `M${id}`, rank: (id: number) => `Rang${id}` }
    expect(ruleConditionText({ kind: 'areaHours', areaId: 3, type: 'training', hours: 6.5 }, labels)).toBe('mind. 6,5 h Ausbildungszeit in B3')
    expect(unlockRuleText(grenadier, labels)).toBe('Wenn mind. 20 h als R1 und Meilenstein „M9“, dann R2 mindestens Freigeschaltet')
    expect(unlockRuleText(rule({ ifRoleId: 1, ifLevels: ['X'], rankIds: [7], rankMode: 'or', conditions: [{ kind: 'milestone', milestoneId: 9 }] }), labels))
      .toBe('Wenn (R1 mindestens Freigeschaltet oder Rang Rang7) und Meilenstein „M9“, dann R2 mindestens Freigeschaltet')
  })
})

describe('Skilltree-Skill als Bedingung (WUN-52)', () => {
  const c = { kind: 'lms', projectId: 'grund', item: 'skill', ref: 'prc152', name: 'PRC-152' } as const
  it('erfüllt nur mit erreichtem Skill im selben Projekt', () => {
    const p = { roleHours: new Map(), areas: new Map(), milestones: new Set<number>() }
    expect(conditionProgress(c, p)).toEqual({ have: 0, need: 1, met: false })
    expect(conditionProgress(c, { ...p, lms: new Set([lmsKey('anders', 'skill', 'prc152')]) }).met).toBe(false)
    expect(conditionProgress(c, { ...p, lms: new Set([lmsKey('grund', 'skill', 'prc152')]) })).toEqual({ have: 1, need: 1, met: true })
  })
  it('Text nennt Skill bzw. Abzeichen', () => {
    expect(ruleConditionText(c, { role: () => '' })).toBe('Skilltree-Skill „PRC-152“')
    expect(ruleConditionText({ ...c, item: 'badge', name: '' }, { role: () => '' })).toBe('Skilltree-Abzeichen „prc152“')
  })
})

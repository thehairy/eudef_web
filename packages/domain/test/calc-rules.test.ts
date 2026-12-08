import { describe, expect, it } from 'vitest'
import {
  accountDiffs, activeVersions, CALC_RULE_CLEANUP_DAYS, CALC_RULES, type CalcRuleRegistry, calcRuleProblems, calcRulesFor, calcRuleState, calcRuleStates, HOURS_V1,
  type HoursRule, hoursTotalsV1, isCalcRuleKey, listDiff, normalizeCalcRulesStored, PROMOTION_V1, promotionDiff, promotionStepV1,
} from '../src/calc-rules/index.ts'
import { type AccountInput, type AreaInfo, distributeHours, hoursAccount } from '../src/missions/hours.ts'
import { type PromotionInfo, promotionInfo } from '../src/promotion.ts'

/* KI (1), Fhr (3) gibt KI × 1 und ZgF × 0,25 weiter, ZgF (4) */
const AREAS: AreaInfo[] = [
  { id: 1, code: 'KI', transfers: [] },
  { id: 3, code: 'Fhr', transfers: [{ toAreaId: 1, factor: 1 }, { toAreaId: 4, factor: 0.25 }] },
  { id: 4, code: 'ZgF', transfers: [{ toAreaId: 3, factor: 0.2 }] },
]
const DAY = 24 * 3600 * 1000
const now = new Date('2027-03-01T12:00:00Z')

/** Erfundene zweite Version: Weitergabe verkettet (Fhr → KI und über ZgF zurück), nur für die Tests */
const chained: HoursRule['distribute'] = (areas, areaId, hours) => {
  const out = distributeHours(areas, areaId, hours)
  for (const [id, h] of [...out]) {
    if (id === areaId) continue
    for (const t of areas.find(a => a.id === id)?.transfers ?? []) if (t.toAreaId !== areaId) out.set(t.toAreaId, (out.get(t.toAreaId) ?? 0) + h * t.factor)
  }
  return out
}
const HOURS_V2: HoursRule = { ...HOURS_V1, distribute: chained }
const registry: CalcRuleRegistry = {
  hours: {
    ...CALC_RULES.hours,
    versions: [...CALC_RULES.hours.versions, { version: '2', title: 'Verkettet', description: 'Weitergabe verkettet', rule: HOURS_V2 }],
  },
  promotion: CALC_RULES.promotion,
}

describe('Rechenregeln: Verzeichnis und Zustand', () => {
  it('Verzeichnis im Code ist in Ordnung', () => {
    expect(calcRuleProblems()).toEqual([])
    expect(isCalcRuleKey('hours')).toBe(true)
    expect(isCalcRuleKey('toString')).toBe(false)
    expect(calcRuleProblems(registry)).toEqual([])
  })

  it('findet Fehler im Verzeichnis', () => {
    const bad: CalcRuleRegistry = {
      hours: { ...registry.hours, stable: '9', versions: [...registry.hours.versions, { version: '2', title: '', description: 'x', rule: HOURS_V1 }] },
      promotion: { ...CALC_RULES.promotion, versions: [{ version: 'zu lang für eine Version', title: 'x', description: 'x', rule: PROMOTION_V1 }] },
    }
    const p = calcRuleProblems(bad)
    expect(p).toContain('hours: Version 2 doppelt')
    expect(p).toContain('hours 2: Titel oder Beschreibung fehlt')
    expect(p).toContain('hours: stable 9 gibt es nicht')
    expect(p.some(x => x.startsWith('promotion: Version „zu lang'))).toBe(true)
  })

  it('gespeicherten Stand säubern', () => {
    expect(normalizeCalcRulesStored(null)).toEqual({})
    expect(normalizeCalcRulesStored({ hours: { version: ' 2 ', at: 'kein Datum', by: 'x' }, fremd: { version: '1' }, promotion: { version: '' } }))
      .toEqual({ hours: { version: '2', at: null, by: null } })
  })

  it('nur eine Version: kein Vergleich, kein Hinweis', () => {
    const st = calcRuleState('hours', CALC_RULES.hours, undefined, now)
    expect(st).toMatchObject({ active: '1', compare: null, mode: 'single', since: null, missing: null, cleanup: false })
  })

  it('neue Version im Code: Schatten, es zählt weiter stable', () => {
    const st = calcRuleState('hours', registry.hours, undefined, now)
    expect(st).toMatchObject({ active: '1', compare: '2', mode: 'shadow', cleanup: false })
  })

  it('umgeschaltet: neue zählt, alte rechnet als Rückfall mit; Hinweis zum Ausbauen nach 14 Tagen', () => {
    const at = (days: number) => new Date(now.getTime() - days * DAY).toISOString()
    const fresh = calcRuleState('hours', registry.hours, { version: '2', at: at(3), by: 7 }, now)
    expect(fresh).toMatchObject({ active: '2', compare: '1', mode: 'switched', by: 7, cleanup: false })
    expect(calcRuleState('hours', registry.hours, { version: '2', at: at(CALC_RULE_CLEANUP_DAYS), by: 7 }, now).cleanup).toBe(true)
    // ohne Zeitpunkt kein Hinweis
    expect(calcRuleState('hours', registry.hours, { version: '2', at: null, by: null }, now).cleanup).toBe(false)
  })

  it('zurückgeschaltet: wieder Schatten', () => {
    expect(calcRuleState('hours', registry.hours, { version: '1', at: now.toISOString(), by: 1 }, now)).toMatchObject({ active: '1', compare: '2', mode: 'shadow' })
  })

  it('gespeicherte Version gibt es im Code nicht mehr: stable zählt, Hinweis', () => {
    const st = calcRuleState('hours', registry.hours, { version: '7', at: now.toISOString(), by: 1 }, now)
    expect(st).toMatchObject({ active: '1', missing: '7', since: null, mode: 'shadow' })
  })

  it('Funktionen je Version; unbekannte Version = stable', () => {
    const states = calcRuleStates({ hours: { version: '2', at: null, by: null } }, now, registry)
    expect(activeVersions(states)).toEqual({ hours: '2', promotion: '1' })
    const c = calcRulesFor(activeVersions(states), registry)
    expect(c.hours).toBe(HOURS_V2)
    expect(c.promotion).toBe(PROMOTION_V1)
    expect(calcRulesFor({ hours: 'x' }, registry).versions).toEqual({ hours: '1', promotion: '1' })
    expect(calcRulesFor({}).hours).toBe(HOURS_V1)
  })
})

describe('Rechenregeln: Version 1 rechnet wie bisher', () => {
  const input: AccountInput = {
    areas: AREAS,
    legacy: [{ areaId: 1, hours: 100 }],
    participations: [{ areaId: 3, credit: 4, held: false }, { areaId: 1, credit: 2, held: true }],
    specials: [{ kind: 'operation', areaId: 1, hours: -1 }, { kind: 'training', areaId: 3, hours: 2 }],
    trainings: [{ areaId: 4, hours: 1.5 }],
  }

  it('Stundenkonto = hoursAccount, Summen wie im Stundennachweis', () => {
    const acc = HOURS_V1.account(input, HOURS_V1.distribute)
    expect(acc).toEqual(hoursAccount(input))
    expect(hoursTotalsV1(input, acc)).toEqual({ operation: 103, training: 3.5, held: 2 })
  })

  it('Gutschrift je Teilnahme = gespeicherter Wert', () => {
    expect(HOURS_V1.participationCredit({
      type: 'main_event', stored: 3.5, durationHours: 4, startsAt: null, endsAt: null, factor: 1, abort: null, arrivedAt: null, leftAt: null, partial: true,
    })).toBe(3.5)
  })

  it('+KI: nur Teilnahmen nach dem Stichtag, ohne zurückgehaltene, KI-Anteil nach Weitergabe', () => {
    const parts = [
      { date: '2027-01-01', areaId: 1, credit: 5, held: false }, // am Stichtag: zählt nicht
      { date: '2027-01-02', areaId: 3, credit: 4, held: false }, // Fhr → 4 h KI
      { date: '2027-01-03', areaId: 4, credit: 4, held: false }, // ZgF gibt nichts an KI
      { date: '2027-01-04', areaId: 1, credit: 3, held: true },
    ]
    const base = { participations: parts, areas: AREAS, kiAreaId: 1, distribute: HOURS_V1.distribute }
    expect(promotionStepV1({ ...base, lastPromotionOn: '2027-01-01' })).toBe(4)
    expect(promotionStepV1({ ...base, lastPromotionOn: null })).toBeNull()
    expect(promotionStepV1({ ...base, lastPromotionOn: '2027-01-01', kiAreaId: null })).toBe(0)
    // mit der verketteten Weitergabe der erfundenen Version 2: ZgF → Fhr → KI
    expect(promotionStepV1({ ...base, lastPromotionOn: '2027-01-01', distribute: chained })).toBe(4.8)
  })
})

describe('Rechenregeln: Vergleich', () => {
  it('Abweichungen je Bereich und Art', () => {
    const input: AccountInput = { areas: AREAS, legacy: [], participations: [{ areaId: 4, credit: 10, held: false }], specials: [], trainings: [] }
    const a = HOURS_V1.account(input, HOURS_V1.distribute)
    const b = HOURS_V2.account(input, HOURS_V2.distribute)
    expect(accountDiffs(a, a)).toEqual([])
    expect(accountDiffs(a, b)).toEqual([{ areaId: 1, field: 'operation', a: 0, b: 2 }])
    expect(accountDiffs(undefined, b)).toEqual([{ areaId: 1, field: 'operation', a: 0, b: 2 }, { areaId: 3, field: 'operation', a: 0, b: 2 }, { areaId: 4, field: 'operation', a: 0, b: 10 }])
  })

  it('Beförderungsstand: Status, Daten und Voraussetzungen', () => {
    const row = { name: 'Gefreiter', kiHours: 40, kiTotalHours: 0, leadHours: 0, platoonLeadHours: 0, missionSupportHours: 0, minTimeFactor: 0.5, fixedMinDays: null, fixedRegularDays: null, appointment: false, extraRequirement: '', func: '' }
    const info = (step: number): PromotionInfo => promotionInfo({
      next: row, hours: { step, ki: step, lead: 0, platoonLead: 0, missionSupport: 0 }, lastPromotionOn: '2027-01-01', today: '2027-03-01',
      avgMissionHours: 4, lock: { until: 0, noEarly: false }, dayOf: ms => new Date(ms).toISOString().slice(0, 10),
    })
    expect(promotionDiff(info(10), info(10))).toBeNull()
    const d = promotionDiff(info(10), info(41))!
    expect(d.status).toBe(true)
    expect(d.reqs).toEqual([{ tag: '+KI', a: '+KI 10/40', b: '+KI 41/40', metA: false, metB: true }])
    expect(promotionDiff(info(10), null)).toEqual({ status: true, dates: true, reqs: [] })
    expect(promotionDiff(null, null)).toBeNull()
  })

  it('Listen: nur alt, nur neu', () => {
    expect(listDiff([1, 2], [2, 3])).toEqual({ onlyA: [1], onlyB: [3] })
  })
})

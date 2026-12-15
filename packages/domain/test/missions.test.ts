import { describe, expect, it } from 'vitest'
import {
  approvalIssues, LIMITS_FREE_KEY, limitsAdvisory, briefingVars, checkLimits, conditionLabel, conditionProblems, mapConditionRefs, rekeyGroup, removeGroupRefs, removeSlotRefs, withoutOffGroups, swapSlotRefs, deriveUnlock, distributeHours, dlcWarning, drillLiable, editReview,
  evaluateMission, firmness, formatLevels, freeSlotsFor, levelsAtLeast, parseLevels, unlockRuleText, type GroupDef, hoursText, mapArtUrl, maxBlocked, missionDates, missionRequiredErrors,
  nextEventNo, openPlaceholders, pendingState, pickRandom, resolvePlaceholders, reviewLogItems, slotGate, type SlotDef, type SlotLimit,
  Slotting, type SlottingInput, type UnlockCode, type UnlockContext, varMap,
} from '../src/index.ts'

/* Erfundene Rollen: 1 Schütze (Grundfreigabe), 2 Sanitäter, 3 GrpFhr., 4 MG-Schütze, 5 Schütze-EH, 9 Hauptzeus */
const ROLE: Record<number, string> = { 1: 'Schütze', 2: 'Sanitäter', 3: 'GrpFhr.', 4: 'MG-Schütze', 5: 'Schütze-EH', 9: 'Hauptzeus' }
const roleName = (id: number) => ROLE[id] ?? `Rolle ${id}`
const AREA: Record<number, string> = { 10: 'Kern-Infanterie', 11: 'Medizin', 12: 'Führung allgemein', 13: 'Zeus' }
const areaName = (id: number) => AREA[id] ?? ''
const STD_AREA: Record<number, number> = { 1: 10, 2: 11, 3: 12, 4: 10, 5: 11, 9: 13 }

function slot(roleId: number, extra: Partial<SlotDef> = {}): SlotDef {
  return { roleId, areaId: STD_AREA[roleId] ?? 10, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [], ...extra }
}
function group(key: string, slots: SlotDef[], extra: Partial<GroupDef> = {}): GroupDef {
  return { key, name: key[0]!.toUpperCase() + key.slice(1), kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots, ...extra }
}

function input(groups: GroupDef[], partial: Partial<SlottingInput> & { codes?: Record<number, Record<number, UnlockCode>> } = {}): SlottingInput {
  const codes = partial.codes ?? {}
  return {
    groups,
    assignment: {},
    zeusConfirmed: new Set(),
    upsPassed: 0,
    codeOf: (m, r) => codes[m]?.[r] ?? (r === 1 ? 'X' : '-'),
    signupOf: () => null,
    isBaseRole: r => r === 1,
    ...partial,
  }
}

describe('Slotfreigaben (SR-01 bis SR-06, SR-09, SR-10)', () => {
  const ctx = (own: [number, UnlockCode][]): UnlockContext => ({
    own: new Map(own),
    baseRoleIds: new Set([1]),
    rules: [{ id: 1, ifRoleId: 5, ifLevels: levelsAtLeast('1'), thenRoleIds: [2], thenLevel: '2' }],
  })

  it('je Rolle genau eine Stufe; ohne Eintrag keine Freigabe, Grundfreigabe wie frei', () => {
    expect(deriveUnlock(ctx([]), 2).code).toBe('-')
    expect(deriveUnlock(ctx([]), 1).code).toBe('X')
    expect(deriveUnlock(ctx([[1, 'N']]), 1).code).toBe('N')
  })

  it('bedingte Freigabe hebt die Stufe an und nennt die Regel (SR-10)', () => {
    const r = deriveUnlock(ctx([[5, 'X']]), 2)
    expect(r.code).toBe('2')
    expect(r.rule?.id).toBe(1)
    // Bedingung nicht erfüllt (2nd UP < 1st UP) → keine Anhebung
    expect(deriveUnlock(ctx([[5, '2']]), 2).code).toBe('-')
    // eigene höhere Stufe bleibt, verboten bleibt verboten
    expect(deriveUnlock(ctx([[5, 'X'], [2, 'X']]), 2).code).toBe('X')
    expect(deriveUnlock(ctx([[5, 'X'], [2, 'N']]), 2).code).toBe('N')
  })

  it('Bedingung als Stufenliste: genau diese Stufen, auch „Verboten“; Ketten über abgeleitete Stufen', () => {
    const c = (own: [number, UnlockCode][]): UnlockContext => ({
      own: new Map(own),
      baseRoleIds: new Set(),
      rules: [
        { id: 1, ifRoleId: 10, ifLevels: ['X', '1', '2', 'N'], thenRoleIds: [11], thenLevel: '1' },
        { id: 2, ifRoleId: 11, ifLevels: ['2', 'X'], thenRoleIds: [12], thenLevel: '1' },
      ],
    })
    expect(deriveUnlock(c([[10, 'N']]), 11).code).toBe('1')
    expect(deriveUnlock(c([]), 11).code).toBe('-')
    // 11 ist per Regel 1st UP – das steht nicht in der Liste (2nd UP, X), also nichts für 12
    expect(deriveUnlock(c([[10, '2']]), 12).code).toBe('-')
    expect(deriveUnlock(c([[11, '2']]), 12)).toMatchObject({ code: '1', rule: { id: 2 } })
  })

  it('für alle gesperrte Rolle: ohne eigene Freigabe verboten, eigene Freigabe ist die Ausnahme', () => {
    const c = (own: [number, UnlockCode][]): UnlockContext => ({
      own: new Map(own),
      baseRoleIds: new Set([1]),
      lockedRoleIds: new Set([1, 2]),
      rules: [{ id: 1, ifRoleId: 5, ifLevels: ['X'], thenRoleIds: [2], thenLevel: 'X' }],
    })
    // Grundfreigabe und Regel öffnen eine gesperrte Rolle nicht
    expect(deriveUnlock(c([]), 1).code).toBe('N')
    expect(deriveUnlock(c([[5, 'X']]), 2)).toEqual({ code: 'N', rule: null })
    // eigene Stufe zählt, und Regeln heben sie dann normal an
    expect(deriveUnlock(c([[2, '2']]), 2).code).toBe('2')
    expect(deriveUnlock(c([[2, '2'], [5, 'X']]), 2)).toMatchObject({ code: 'X', rule: { id: 1 } })
    // ohne Sperre wieder wie vorher
    expect(deriveUnlock({ ...c([]), lockedRoleIds: new Set() }, 1).code).toBe('X')
  })

  it('Rang-Bedingung: nur Rang, Rolle UND Rang, Rolle ODER Rang; einer der Ränge genügt', () => {
    const c = (own: [number, UnlockCode][], rankId: number | null): UnlockContext => ({
      own: new Map(own),
      baseRoleIds: new Set(),
      rankId,
      rules: [
        { id: 1, ifRoleId: null, ifLevels: [], rankIds: [100, 101], thenRoleIds: [20], thenLevel: 'X' },
        { id: 2, ifRoleId: 5, ifLevels: ['X'], rankIds: [100], rankMode: 'and', thenRoleIds: [21], thenLevel: '1' },
        { id: 3, ifRoleId: 5, ifLevels: ['X'], rankIds: [102], rankMode: 'or', thenRoleIds: [22], thenLevel: '2' },
        // Ohne Rolle und ohne Rang (z. B. alle Ränge gelöscht) greift eine Regel nie
        { id: 4, ifRoleId: null, ifLevels: [], rankIds: [], thenRoleIds: [23], thenLevel: 'X' },
        // Rang allein reicht für Ketten: 20 per Rang frei → 24 per Rolle 20
        { id: 5, ifRoleId: 20, ifLevels: ['X'], thenRoleIds: [24], thenLevel: '1' },
      ],
    })
    expect(deriveUnlock(c([], 101), 20)).toMatchObject({ code: 'X', rule: { id: 1 } })
    expect(deriveUnlock(c([], 102), 20).code).toBe('-')
    expect(deriveUnlock(c([], null), 20).code).toBe('-')
    // UND: beides nötig
    expect(deriveUnlock(c([[5, 'X']], 100), 21).code).toBe('1')
    expect(deriveUnlock(c([[5, 'X']], 101), 21).code).toBe('-')
    expect(deriveUnlock(c([], 100), 21).code).toBe('-')
    // ODER: eins genügt
    expect(deriveUnlock(c([[5, 'X']], null), 22).code).toBe('2')
    expect(deriveUnlock(c([], 102), 22).code).toBe('2')
    expect(deriveUnlock(c([[5, '1']], 101), 22).code).toBe('-')
    expect(deriveUnlock(c([], 100), 23).code).toBe('-')
    expect(deriveUnlock(c([], 100), 24)).toMatchObject({ code: '1', rule: { id: 5 } })
    // Verboten bleibt verboten
    expect(deriveUnlock(c([[20, 'N']], 100), 20).code).toBe('N')
  })

  it('Rang-Bedingung ODER greift auch im Kreis, UND nicht', () => {
    const c = (rankId: number | null, rankMode: 'and' | 'or'): UnlockContext => ({
      own: new Map(),
      baseRoleIds: new Set(),
      rankId,
      rules: [{ id: 1, ifRoleId: 7, ifLevels: ['X'], rankIds: [100], rankMode, thenRoleIds: [7], thenLevel: 'X' }],
    })
    expect(deriveUnlock(c(100, 'or'), 7).code).toBe('X')
    expect(deriveUnlock(c(100, 'and'), 7).code).toBe('-')
  })

  it('Stufenlisten lesen, schreiben und als Text', () => {
    expect(levelsAtLeast('1')).toEqual(['X', '1'])
    expect(parseLevels('2, X,?')).toEqual(['2', 'X'])
    expect(formatLevels(['2', 'X', '2'])).toBe('X,2')
    const name = (id: number) => `R${id}`
    expect(unlockRuleText({ id: 1, ifRoleId: 1, ifLevels: ['X', '1'], thenRoleIds: [2], thenLevel: '2' }, name)).toBe('Wenn R1 mindestens Fest ab 1st UP, dann R2 mindestens Fest ab 2nd UP')
    expect(unlockRuleText({ id: 1, ifRoleId: 1, ifLevels: ['2', 'X'], thenRoleIds: [2], thenLevel: '1' }, name)).toBe('Wenn R1 Fest ab 2nd UP oder Freigeschaltet, dann R2 mindestens Fest ab 1st UP')
    const rank = (id: number) => `Rang${id}`
    expect(unlockRuleText({ id: 1, ifRoleId: null, ifLevels: [], rankIds: [7, 8], thenRoleIds: [2], thenLevel: 'X' }, name, rank)).toBe('Wenn Rang Rang7 oder Rang8, dann R2 mindestens Freigeschaltet')
    expect(unlockRuleText({ id: 1, ifRoleId: 1, ifLevels: ['X'], rankIds: [7], rankMode: 'and', thenRoleIds: [2], thenLevel: 'X' }, name, rank)).toBe('Wenn R1 mindestens Freigeschaltet und Rang Rang7, dann R2 mindestens Freigeschaltet')
    expect(unlockRuleText({ id: 1, ifRoleId: 1, ifLevels: ['X'], rankIds: [7], rankMode: 'or', thenRoleIds: [2], thenLevel: 'X' }, name, rank)).toBe('Wenn R1 mindestens Freigeschaltet oder Rang Rang7, dann R2 mindestens Freigeschaltet')
  })

  it('freigeschaltet sofort fest; 1st/2nd UP vorläufig bis zum UP; ohne Freigabe nie fest', () => {
    expect(firmness('X', 0)).toMatchObject({ fest: true, prio: 2 })
    expect(firmness('1', 0)).toMatchObject({ fest: false, prio: 1, upStage: 1 })
    expect(firmness('1', 1)).toMatchObject({ fest: true, prio: 2 })
    expect(firmness('2', 1)).toMatchObject({ fest: false, prio: 1 })
    expect(firmness('2', 2)).toMatchObject({ fest: true })
    expect(firmness('-', 2)).toMatchObject({ fest: false, prio: 0 })
  })
})

describe('Slotten, Übernehmen, feste Slots (MI-14, MI-15, SR-05, SR-06, SR-08)', () => {
  const groups = [group('alpha', [slot(2), slot(1), slot(4, { fixedMemberId: 7 })])]

  it('verboten sperrt die Rolle, ohne Freigabe geht mit Vermerk', () => {
    const sl = new Slotting(input(groups, { codes: { 1: { 2: 'N' } } }))
    expect(sl.canJoin(1, 'alpha:0')).toMatchObject({ ok: false })
    expect(sl.canJoin(2, 'alpha:0')).toEqual({ ok: true, withoutUnlock: true })
    expect(sl.canJoin(2, 'alpha:1')).toEqual({ ok: true, withoutUnlock: false })
  })

  it('vorläufiger Slot: übernehmen darf nur, wer zu diesem Zeitpunkt fester säße', () => {
    const base = { assignment: { 'alpha:0': 1 }, codes: { 1: { 2: '2' as UnlockCode }, 2: { 2: '1' as UnlockCode }, 3: { 2: '2' as UnlockCode }, 4: { 2: 'X' as UnlockCode } } }
    const sl = new Slotting(input(groups, base))
    expect(sl.canTakeOver(2, 'alpha:0')).toMatchObject({ ok: false }) // vor dem 1st UP beide vorläufig
    expect(sl.canTakeOver(4, 'alpha:0')).toEqual({ ok: true, displaced: 1 }) // freigeschaltet ist sofort fest
    const after1 = new Slotting(input(groups, { ...base, upsPassed: 1 }))
    expect(after1.canTakeOver(2, 'alpha:0')).toEqual({ ok: true, displaced: 1 }) // nach dem 1st UP fest
    expect(after1.canTakeOver(3, 'alpha:0')).toMatchObject({ ok: false }) // gleiche Stufe
    expect(sl.canTakeOver(5, 'alpha:0')).toMatchObject({ ok: false }) // ohne Freigabe nie
    // nach dem 2nd UP ist der Inhaber fest
    const late = new Slotting(input(groups, { ...base, upsPassed: 2 }))
    expect(late.canTakeOver(4, 'alpha:0')).toMatchObject({ ok: false })
  })

  it('ohne Freigabe bleibt übernehmbar, fest erst durch den Zeus (SR-05)', () => {
    const sl = new Slotting(input(groups, { assignment: { 'alpha:0': 5 }, codes: { 6: { 2: '2' } } }))
    expect(sl.canTakeOver(6, 'alpha:0')).toMatchObject({ ok: true })
    const z = new Slotting(input(groups, { assignment: { 'alpha:0': 5 }, codes: { 6: { 2: 'X' } }, zeusConfirmed: new Set(['alpha:0']) }))
    expect(z.holderFirmness('alpha:0')).toMatchObject({ fest: true, kind: 'zeus' })
    expect(z.canTakeOver(6, 'alpha:0')).toMatchObject({ ok: false })
  })

  it('fester Slot ist für den Inhaber reserviert, bis er absagt', () => {
    const sl = new Slotting(input(groups))
    expect(sl.canJoin(2, 'alpha:2')).toMatchObject({ ok: false })
    expect(sl.canJoin(7, 'alpha:2')).toMatchObject({ ok: true, withoutUnlock: false })
    const away = new Slotting(input(groups, { signupOf: m => (m === 7 ? 'no' : null) }))
    expect(away.canJoin(2, 'alpha:2')).toMatchObject({ ok: true })
  })

  it('fester Slot wird bei Nein, Reserve und Urlaub frei, mit Bedingung erst, wenn sie erfüllt ist (SR-29)', () => {
    for (const away of ['no', 'reserve', 'leave'] as const) {
      const sl = new Slotting(input(groups, { signupOf: m => (m === 7 ? away : null) }))
      expect(sl.state('alpha:2')!.reserved).toBe(false)
      expect(sl.canJoin(2, 'alpha:2')).toMatchObject({ ok: true })
    }
    expect(new Slotting(input(groups, { signupOf: m => (m === 7 ? 'later' : null) })).state('alpha:2')!.reserved).toBe(true)
    // fester Slot mit Bedingung „Alpha voll“: nach der Absage erst frei, wenn Alpha voll ist
    const cond = [group('alpha', [slot(1), slot(1)]), group('bravo', [slot(4, { fixedMemberId: 7, condition: { k: 'full', teams: ['alpha'] } })])]
    const away = (assignment: Record<string, number>) => new Slotting(input(cond, { assignment, signupOf: m => (m === 7 ? 'no' : null) }))
    expect(away({}).canJoin(2, 'bravo:0')).toMatchObject({ ok: false })
    expect(away({ 'alpha:0': 3, 'alpha:1': 4 }).canJoin(2, 'bravo:0')).toMatchObject({ ok: true })
    // der Inhaber selbst darf seinen Slot immer nehmen
    expect(new Slotting(input(cond)).canJoin(7, 'bravo:0')).toMatchObject({ ok: true })
  })

  it('Gast (Freitext) belegt den Slot: kein Eintragen, Übernehmen oder Zufall, zählt für Bedingungen', () => {
    const cond = [group('alpha', [slot(1), slot(1)]), group('bravo', [slot(1, { condition: { k: 'full', teams: ['alpha'] } })])]
    const sl = new Slotting(input(cond, { assignment: { 'alpha:0': 3 }, guests: { 'alpha:1': 'Gastspieler' } }))
    expect(sl.state('alpha:1')).toMatchObject({ occupant: null, guest: 'Gastspieler', open: true, reserved: false })
    expect(sl.canJoin(2, 'alpha:1')).toMatchObject({ ok: false, reason: 'Der Slot ist schon besetzt.' })
    expect(sl.canTakeOver(2, 'alpha:1')).toMatchObject({ ok: false })
    expect(freeSlotsFor(sl, 2).map(x => x.key)).toEqual(['bravo:0'])
    // Alpha gilt mit dem Gast als voll → Bravo ist offen
    expect(sl.canJoin(2, 'bravo:0')).toMatchObject({ ok: true })
    expect(new Slotting(input(cond, { assignment: { 'alpha:0': 3 } })).canJoin(2, 'bravo:0')).toMatchObject({ ok: false })
  })

  it('Grundfreigabe: Einsteigerslots darf jeder fest besetzen (SR-09)', () => {
    const sl = new Slotting(input(groups, { assignment: { 'alpha:1': 9 } }))
    expect(sl.holderFirmness('alpha:1')).toMatchObject({ fest: true })
  })

  it('Slotten erst ab „Anmeldung öffnet“ und nicht vor der Genehmigung (SR-20, ME-15)', () => {
    const now = new Date('2026-12-01T18:00:00Z')
    expect(slotGate({ now, opensAt: new Date('2026-12-02T18:00:00Z'), pendingApproval: false })).toMatchObject({ ok: false, why: 'open' })
    expect(slotGate({ now, opensAt: new Date('2026-11-30T18:00:00Z'), pendingApproval: true })).toMatchObject({ ok: false, why: 'pending' })
    expect(slotGate({ now, opensAt: null, pendingApproval: false }).ok).toBe(true)
    expect(slotGate({ now, opensAt: null, pendingApproval: false, running: true })).toMatchObject({ ok: false, why: 'running' })
  })
})

describe('Bedingungen (SR-11 bis SR-19)', () => {
  const alpha = group('alpha', [slot(3), slot(1), slot(1), slot(1, { condition: { k: 'E' } })])
  const bravo = group('bravo', [slot(3, { condition: { k: 'full', teams: ['alpha'] } }), slot(2, { condition: { k: 'total', n: 2 } }), slot(4, { condition: { k: 'count', group: 'alpha', n: 1 } })])
  const sup = group('sierra', [slot(4, { condition: { k: 'wb' } })], { kind: 'unterstuetzung' })
  const demand = group('papa', [slot(4)], { kind: 'unterstuetzung', mode: 'on_demand' })
  const groups = [alpha, bravo, sup, demand]
  const base = (id: number) => id === 1

  it('bei Bedarf öffnet erst, wenn der Zeus freigibt (SR-12)', () => {
    const ev = evaluateMission(groups, {}, base)
    expect(ev.open('sierra', 0)).toBe(false)
    expect(ev.open('papa', 0)).toBe(false)
    const opened = evaluateMission([alpha, bravo, { ...sup, isOpen: true }, { ...demand, isOpen: true }], {}, base)
    expect(opened.open('sierra', 0)).toBe(true)
    expect(opened.open('papa', 0)).toBe(true)
  })

  it('ausgeschaltete Gruppen sind nie offen und zählen weder als frei noch als gesperrt', () => {
    const off = group('quebec', [slot(1), slot(1)], { mode: 'off', isOpen: true })
    const ev = evaluateMission([alpha, off], {}, base)
    expect(ev.open('quebec', 0)).toBe(false)
    expect(ev.free + ev.locked).toBe(alpha.slots.length)
    const sl = new Slotting(input([alpha, off]))
    expect(sl.canJoin(1, 'quebec:0').ok).toBe(false)
    expect(freeSlotsFor(sl, 1).some(x => x.key.startsWith('quebec'))).toBe(false)
  })

  it('Einsteigerslots belegt (SR-13)', () => {
    expect(evaluateMission(groups, { 'alpha:1': 1 }, base).open('alpha', 3)).toBe(false)
    expect(evaluateMission(groups, { 'alpha:1': 1, 'alpha:2': 2 }, base).open('alpha', 3)).toBe(true)
  })

  it('Spielerzahl, Anzahl in Gruppe, Team voll; „voll“ zählt nur Slots ohne eigene Bedingung (SR-14 bis SR-16, SR-30)', () => {
    const ev = evaluateMission(groups, { 'alpha:0': 1, 'alpha:1': 2 }, base)
    expect(ev.open('bravo', 1)).toBe(false) // 2 Spieler, nicht mehr als 2
    expect(ev.open('bravo', 2)).toBe(true) // mehr als 1 in Alpha
    expect(ev.open('bravo', 0)).toBe(false) // Alpha nicht voll
    // „voll“ zählt nur Slots ohne eigene Bedingung
    const full = evaluateMission(groups, { 'alpha:0': 1, 'alpha:1': 2, 'alpha:2': 3 }, base)
    expect(full.open('bravo', 0)).toBe(true)
    expect(full.open('bravo', 1)).toBe(true)
  })

  it('Slots besetzt, UND / ODER (SR-17, SR-18)', () => {
    const g = group('x', [slot(1, { condition: { k: 'multi', op: 'and', parts: [{ k: 'slots', slots: ['alpha:0'] }, { k: 'total', n: 1 }] } }),
      slot(1, { condition: { k: 'multi', op: 'or', parts: [{ k: 'slots', slots: ['alpha:0'] }, { k: 'total', n: 5 }] } })])
    const ev = evaluateMission([alpha, g], { 'alpha:0': 1 }, base)
    expect(ev.open('x', 0)).toBe(false)
    expect(ev.open('x', 1)).toBe(true)
    expect(evaluateMission([alpha, g], { 'alpha:0': 1, 'alpha:1': 2 }, base).open('x', 0)).toBe(true)
  })

  it('besetzter Slot mit weggefallener Bedingung bleibt besetzt und zeigt den Hinweis (SR-11)', () => {
    const sl = new Slotting(input(groups, { assignment: { 'bravo:2': 5 } }))
    expect(sl.state('bravo:2')).toMatchObject({ occupant: 5, conditionLost: true })
  })

  it('gesperrter Slot nennt den Grund (SR-19)', () => {
    expect(conditionLabel(bravo.slots[0]!.condition, groups, roleName)).toBe('wenn Alpha voll')
    expect(conditionLabel(bravo.slots[1]!.condition, groups, roleName)).toBe('ab 3 Spielern')
    expect(conditionLabel(bravo.slots[2]!.condition, groups, roleName)).toBe('ab 2 in Alpha')
    expect(conditionLabel({ k: 'multi', op: 'or', parts: [{ k: 'slots', slots: ['alpha:0'] }, { k: 'E' }] }, groups, roleName)).toBe('wenn Alpha GrpFhr. besetzt ODER Einsteigerslots belegt')
  })
})

describe('Kombinierte Bedingungen und Bezüge auf Slots', () => {
  /* Beispiel: Gruppenführer nur, wenn beide Truppführer besetzt sind – oder wenn der Zugführer und sein Funker da sind */
  const lead = group('zug', [slot(3), slot(2)])
  const alpha = group('alpha', [
    slot(3, { condition: { k: 'multi', op: 'or', parts: [{ k: 'slots', slots: ['alpha:1', 'alpha:2'] }, { k: 'slots', slots: ['zug:0', 'zug:1'] }] } }),
    slot(4),
    slot(4),
    slot(1),
  ])
  const base = (id: number) => id === 1
  const fresh = () => [structuredClone(lead), structuredClone(alpha)]

  it('(A UND B) ODER (C UND D) öffnet erst, wenn eine Paarung vollständig ist', () => {
    const open = (a: Record<string, number>) => evaluateMission([lead, alpha], a, base).open('alpha', 0)
    expect(open({})).toBe(false)
    expect(open({ 'alpha:1': 1 })).toBe(false)
    expect(open({ 'alpha:1': 1, 'alpha:2': 2 })).toBe(true)
    expect(open({ 'alpha:1': 1, 'zug:0': 2 })).toBe(false)
    expect(open({ 'zug:0': 1, 'zug:1': 2 })).toBe(true)
  })

  it('gleiche Rollen im Team werden durchnummeriert', () => {
    expect(conditionLabel(alpha.slots[0]!.condition, [lead, alpha], roleName)).toBe('wenn Alpha MG-Schütze 1 & Alpha MG-Schütze 2 besetzt ODER Zug GrpFhr. & Zug Sanitäter besetzt')
  })

  it('Verschieben und Löschen von Slots zieht die Bezüge mit', () => {
    const gs = fresh()
    swapSlotRefs(gs, 'alpha', 2, 3)
    expect(gs[1]!.slots[0]!.condition).toEqual({ k: 'multi', op: 'or', parts: [{ k: 'slots', slots: ['alpha:1', 'alpha:3'] }, { k: 'slots', slots: ['zug:0', 'zug:1'] }] })
    const gr = fresh()
    removeSlotRefs(gr, 'zug', 0)
    expect(gr[1]!.slots[0]!.condition).toEqual({ k: 'multi', op: 'or', parts: [{ k: 'slots', slots: ['alpha:1', 'alpha:2'] }, { k: 'slots', slots: ['zug:0'] }] })
    const gt = fresh()
    removeGroupRefs(gt, 'zug')
    expect(gt[1]!.slots[0]!.condition).toEqual({ k: 'multi', op: 'or', parts: [{ k: 'slots', slots: ['alpha:1', 'alpha:2'] }, { k: 'slots', slots: [] }] })
  })

  it('ausgeschaltete Teams fallen beim Anlegen weg, Bezüge darauf auch (BUG-23)', () => {
    const gs = fresh().map(g => ({ ...g, mode: g.key === 'zug' ? 'off' as const : 'on' as const }))
    const before = JSON.stringify(gs)
    const kept = withoutOffGroups(gs)
    expect(kept.map(g => g.key)).toEqual(gs.filter(g => g.key !== 'zug').map(g => g.key))
    expect(kept.find(g => g.key === 'alpha')!.slots[0]!.condition).toEqual({ k: 'multi', op: 'or', parts: [{ k: 'slots', slots: ['alpha:1', 'alpha:2'] }, { k: 'slots', slots: [] }] })
    expect(JSON.stringify(gs)).toBe(before)
  })

  it('Team mit neuem Schlüssel nimmt Bezüge auf sich selbst mit, fremde bleiben', () => {
    const g = rekeyGroup(alpha, 'alpha2')
    expect(g.slots[0]!.condition).toEqual({ k: 'multi', op: 'or', parts: [{ k: 'slots', slots: ['alpha2:1', 'alpha2:2'] }, { k: 'slots', slots: ['zug:0', 'zug:1'] }] })
    expect(alpha.slots[0]!.condition).toMatchObject({ parts: [{ slots: ['alpha:1', 'alpha:2'] }, {}] })
    expect(mapConditionRefs({ k: 'count', group: 'alpha', n: 2 }, k => k, () => null)).toEqual({ k: 'count', group: 'alpha', n: 2 })
  })

  it('Hinweise: leere Auswahl, fehlender Slot, auf sich selbst, gegenseitiges Warten', () => {
    const gs = [lead, alpha]
    expect(conditionProblems(alpha.slots[0]!.condition, 'alpha:0', gs, roleName)).toEqual([])
    expect(conditionProblems({ k: 'slots', slots: [] }, 'alpha:3', gs, roleName)).toEqual(['Noch kein Slot gewählt – der Slot bleibt gesperrt.'])
    expect(conditionProblems({ k: 'slots', slots: ['alpha:9', 'alpha:3'] }, 'alpha:3', gs, roleName)).toEqual(['alpha:9 gibt es nicht mehr – bitte neu wählen.', 'Der Slot wartet auf sich selbst und öffnet nie.'])
    const loop = [group('a', [slot(1, { condition: { k: 'slots', slots: ['a:1'] } }), slot(1, { condition: { k: 'multi', op: 'and', parts: [{ k: 'slots', slots: ['a:0'] }, { k: 'total', n: 3 }] } })])]
    expect(conditionProblems(loop[0]!.slots[0]!.condition, 'a:0', loop, roleName)).toEqual(['A Schütze 2 wartet seinerseits auf diesen Slot – keiner der beiden öffnet.'])
    // Bei ODER gibt es einen Ausweg, also keine Warnung
    expect(conditionProblems({ k: 'multi', op: 'or', parts: [{ k: 'slots', slots: ['a:1'] }, { k: 'total', n: 3 }] }, 'a:0', loop, roleName)).toEqual([])
  })
})

describe('Zufallsverteilung (SR-23, SR-25)', () => {
  const lead = group('zeus', [slot(1)], { kind: 'fuehrung' })
  const alpha = group('alpha', [slot(2), slot(1)])
  const bravo = group('bravo', [slot(1)])

  it('nur Slots mit Freigabe, erst sofort feste, dann das erste Team', () => {
    const sl = new Slotting(input([lead, alpha, bravo], { codes: { 1: { 2: '2' } } }))
    const list = freeSlotsFor(sl, 1)
    expect(list.map(x => x.key).sort()).toEqual(['alpha:0', 'alpha:1', 'bravo:0', 'zeus:0'])
    expect(pickRandom(list, () => 0.99)?.key).toBe('alpha:1')
  })

  it('ohne passende Freigabe kein Slot', () => {
    const sl = new Slotting(input([group('a', [slot(2)])]))
    expect(pickRandom(freeSlotsFor(sl, 1))).toBeNull()
  })
})

describe('Begrenzungen und Genehmigung (ME-10 bis ME-18)', () => {
  const limits: SlotLimit[] = [
    { id: 1, roleIds: [2], perRole: false, scope: 'gruppe', min: 1, max: 1, note: '' },
    { id: 2, roleIds: [9], perRole: false, scope: 'mission', min: null, max: 1, note: '' },
  ]
  const groups = [group('zeus', [slot(9)], { kind: 'fuehrung' }), group('alpha', [slot(3), slot(1)])]

  it('fehlende Mindestzahl als Warnung, Maximum sperrt die Rolle im Editor', () => {
    const v = checkLimits(groups, limits, roleName)
    expect(v).toHaveLength(1)
    expect(v[0]).toMatchObject({ max: false, text: 'Alpha: Sanitäter 0× – mind. 1 pro Gruppe' })
    expect(maxBlocked(groups, 0, 0, 9, limits, roleName)).toBeNull()
    const two = [group('zeus', [slot(9), slot(1)], { kind: 'fuehrung' })]
    expect(maxBlocked(two, 0, 1, 9, limits, roleName)?.text).toContain('max. 1 pro Mission')
  })

  it('je Rolle zählt jede Rolle einzeln', () => {
    const per: SlotLimit[] = [{ id: 3, roleIds: [1, 4], perRole: true, scope: 'team', min: null, max: 1, note: '' }]
    expect(checkLimits([group('a', [slot(1), slot(4)])], per, roleName)).toHaveLength(0)
    expect(checkLimits([group('a', [slot(1), slot(1)])], per, roleName)).toHaveLength(1)
  })

  it('Ausbildungsgruppen zählen nicht mit und werden nicht geprüft', () => {
    const train = group('ausb', [slot(9), slot(9), slot(3)], { kind: 'ausbildung' })
    // Mission: 1× Rolle 9 in Zeus + 2× in Ausbildung → zählt nur die eine
    expect(checkLimits([...groups, train], limits, roleName)).toEqual(checkLimits(groups, limits, roleName))
    // Mindestzahl „pro Gruppe“ gilt nicht für die Ausbildung, Maximum sperrt dort nichts
    expect(checkLimits([{ ...train, kind: 'ausbildung' }], limits, roleName)).toHaveLength(0)
    const one = group('ausb', [slot(9), slot(3)], { kind: 'ausbildung' })
    expect(maxBlocked([one], 0, 1, 9, limits, roleName)).toBeNull()
    expect(maxBlocked([{ ...one, kind: 'gruppe' }], 0, 1, 9, limits, roleName)?.text).toContain('max. 1 pro Mission')
  })

  const ctx = { limits, roleName, areaName, stdArea: (r: number) => STD_AREA[r]! }

  it('ohne Abweichung automatisch genehmigt; Verstöße nur mit „Slotlimits überschreiben“', () => {
    expect(approvalIssues(groups, false, groups, ctx)).toEqual([])
    const over = approvalIssues(groups, true, groups, ctx)
    expect(over.map(i => i.kind)).toEqual(['lim'])
  })

  it('„Ohne Genehmigung“: ein Punkt statt einzelner Verstöße, danach keine neue Genehmigung für Begrenzungen', () => {
    const free = approvalIssues(groups, true, groups, ctx, true)
    expect(free.map(i => i.key)).toEqual([LIMITS_FREE_KEY])
    // auch ohne echten Verstoß braucht die Einstellung selbst eine Genehmigung
    expect(approvalIssues([group('alpha', [slot(3)])], true, null, ctx, true).map(i => i.kind)).toEqual(['free'])
    // weitere Verstöße nach der Genehmigung: nichts Neues
    const more = approvalIssues([...groups, group('beta', [slot(9), slot(9)])], true, groups, ctx, true)
    expect(pendingState(more, [LIMITS_FREE_KEY]).pending).toBe(false)
    // Bereichsabweichungen brauchen weiter eine Genehmigung
    const area = approvalIssues([group('alpha', [slot(3, { areaId: 10 }), slot(1)])], true, groups, ctx, true)
    expect(pendingState(area, [LIMITS_FREE_KEY]).fresh.map(i => i.kind)).toEqual(['area'])
  })

  it('Offduty (WUN-41): Begrenzungen nur als Hinweis, keine Genehmigung; Bereiche weiter schon', () => {
    expect(limitsAdvisory('off_duty')).toBe(true)
    expect(['main_event', 'drill', 'training'].some(limitsAdvisory)).toBe(false)
    expect(approvalIssues(groups, true, groups, ctx, false, true)).toEqual([])
    expect(approvalIssues(groups, true, groups, ctx, true, true)).toEqual([])
    const area = approvalIssues([group('alpha', [slot(3, { areaId: 10 }), slot(1)])], true, groups, ctx, true, true)
    expect(area.map(i => i.kind)).toEqual(['area'])
  })

  it('abweichender Bereich gegenüber Vorlage bzw. Standard der Rolle', () => {
    const changed = [group('alpha', [slot(3, { areaId: 10 }), slot(1)])]
    const issues = approvalIssues(changed, false, groups, ctx)
    expect(issues).toHaveLength(1)
    expect(issues[0]!.text).toBe('Alpha: GrpFhr. – Bereich Führung allgemein → Kern-Infanterie')
    expect(approvalIssues(changed, false, null, ctx)[0]!.text).toContain('(Standard der Rolle)')
  })

  it('genehmigte Abweichung bleibt genehmigt, nur neue brauchen eine neue Genehmigung (ME-16)', () => {
    const issues = approvalIssues([group('alpha', [slot(3, { areaId: 10 }), slot(1)])], false, groups, ctx)
    expect(pendingState(issues, issues.map(i => i.key)).pending).toBe(false)
    const more = approvalIssues([group('alpha', [slot(3, { areaId: 10 }), slot(1, { areaId: 11 })])], false, groups, ctx)
    const st = pendingState(more, issues.map(i => i.key))
    expect(st.pending).toBe(true)
    expect(st.fresh).toHaveLength(1)
  })
})

describe('Zeus-Modus: Prüfen & speichern (ME-21)', () => {
  it('warnt bei betroffenen Spielern und baut die Ankündigung', () => {
    const base = [group('alpha', [slot(3, { id: 1 }), slot(1, { id: 2 }), slot(2, { id: 3 })])]
    const next = [group('alpha', [slot(4, { id: 1 }), slot(2, { id: 3 }), slot(1)])]
    const rv = editReview(base, { 'alpha:0': 11, 'alpha:1': 12 }, next, { roleName, areaName, memberName: id => `Muster${id}`, heading: 'Probe' })
    expect(rv.deleted.map(d => d.text)).toEqual(['Alpha · Schütze – Muster12 wird ausgetragen und muss sich neu slotten'])
    expect(rv.changed[0]!.text).toContain('Rolle GrpFhr. → MG-Schütze')
    expect(rv.added).toHaveLength(1)
    expect(rv.affected.sort()).toEqual([11, 12])
    expect(rv.announcement).toContain('@Muster11')
    expect(reviewLogItems(rv)[0]).toContain('wurde ausgetragen')
  })

  it('Gruppe auf „Aus“: Besetzte werden ausgetragen und im Protokoll genannt', () => {
    const base = [group('alpha', [slot(1, { id: 1 }), slot(1, { id: 2 })]), group('bravo', [slot(1, { id: 3 })])]
    const next = [{ ...base[0]!, mode: 'off' as const }, base[1]!]
    const rv = editReview(base, { 'alpha:0': 11, 'bravo:0': 13 }, next, { roleName, areaName, memberName: id => `Muster${id}`, heading: 'Probe' })
    expect(rv.switchedOff.map(d => d.occupant)).toEqual([11])
    expect(rv.switchedOff[0]!.text).toBe('Alpha · Schütze – Gruppe ausgeschaltet, Muster11 wird ausgetragen und muss sich neu slotten')
    expect(rv.affected).toEqual([11])
    expect(rv.announcement).toContain('@Muster11')
    expect(reviewLogItems(rv)).toContain('Ausgetragen: Alpha · Schütze – Gruppe ausgeschaltet, Muster11 wurde ausgetragen')
  })

  it('ordnet jede Änderung ihrem Team zu, auch die weiteren Änderungen', () => {
    const base = [group('alpha', [slot(1, { id: 1 }), slot(2, { id: 2 })]), group('bravo', [slot(1, { id: 3 })])]
    const next = [group('alpha', [slot(2, { id: 2 }), slot(1, { id: 1, note: 'Fahrer' })]), group('bravo', [slot(1, { id: 3 }), slot(3)])]
    const rv = editReview(base, { 'bravo:0': 13 }, next, { roleName, areaName, memberName: id => `Muster${id}`, heading: 'Probe' })
    expect(rv.added.map(a => [a.groupKey, a.role, a.who])).toEqual([['bravo', 'GrpFhr.', '']])
    expect(rv.notes.map(n => [n.groupKey, n.text])).toEqual([['alpha', 'Schütze: Kommentar'], ['alpha', 'Reihenfolge der Slots']])
    expect(rv.other).toBe(rv.notes.length)
  })
})

describe('Briefing-Platzhalter (ME-25, ME-26)', () => {
  const vars = varMap(briefingVars({
    title: 'Probe', typeLabel: 'Hauptevent', map: 'Testinsel', date: 'Fr 04.12.2026', start: '19:00', end: '23:00', up1: '', up2: '', loadout: 'Standard', dlcs: [],
    zeus: ['Muster'], builder: 'Muster', platoonLead: '', leads: {}, ownForces: '', yesCount: 0, groups: [group('alpha', [slot(1)])], briefing: {},
  }))

  it('ersetzt bekannte Platzhalter, unbekannte bleiben stehen', () => {
    expect(resolvePlaceholders('Auf [Karte] ab [Beginn], Leitung [Hauptzeus], Objekt [Objekt]', vars.values)).toBe('Auf Testinsel ab 19:00, Leitung Muster, Objekt [Objekt]')
  })

  it('zählt offene Platzhalter im Entwurf', () => {
    const open = openPlaceholders({ auftrag: '[Objekt] am [Karte], Führer [Führer Alpha]' }, vars)
    expect(open.manual).toEqual(['[Objekt]'])
    expect(open.pending).toEqual(['[Führer Alpha]'])
  })
})

describe('Eckdaten, Event-Nummer, Stunden (ME-01, ME-02, ME-07, MI-02, MI-18, SR-27)', () => {
  it('Pflichtfelder Titel, Karte, Datum, Ende', () => {
    expect(missionRequiredErrors({ title: '', map: '', date: '', end: '' })).toHaveLength(4)
    expect(missionRequiredErrors({ title: 'Probe', map: 'Testinsel', date: '2026-12-18', end: '23:00' })).toEqual([])
  })

  it('Termine in Berliner Zeit, Ende nach Mitternacht am Folgetag, UPs 3 und 1 Tag vor Beginn', () => {
    const d = missionDates({ date: '2026-12-18', start: '20:00', end: '01:00' })!
    expect(d.startsAt.toISOString()).toBe('2026-12-18T19:00:00.000Z')
    expect(d.endsAt.toISOString()).toBe('2026-12-19T00:00:00.000Z')
    expect(d.up1.toISOString()).toBe('2026-12-15T19:00:00.000Z')
    expect(d.up2.toISOString()).toBe('2026-12-17T19:00:00.000Z')
    const e = missionDates({ date: '2026-12-18', start: '20:00', end: '23:00' }, { up1Before: 48 * 60, up2Before: 90 })!
    expect(e.up1.toISOString()).toBe('2026-12-16T19:00:00.000Z')
    expect(e.up2.toISOString()).toBe('2026-12-18T17:30:00.000Z')
  })

  it('Event-Nummer läuft über alle Arten durch', () => {
    expect(nextEventNo([1, 2, null, 7])).toBe(8)
    expect(nextEventNo([])).toBe(1)
  })

  it('erwartete Stunden: eigener Bereich voll, Weitergabe mit Faktor', () => {
    const areas = [{ id: 10, code: 'KI', transfers: [] }, { id: 12, code: 'Fhr', transfers: [{ toAreaId: 10, factor: 1 }, { toAreaId: 14, factor: 0.25 }] }, { id: 14, code: 'ZgF', transfers: [] }]
    expect([...distributeHours(areas, 12, 4)]).toEqual([[12, 4], [10, 4], [14, 1]])
    expect(hoursText(areas, 12, 4)).toBe('4 h Fhr · 4 h KI · 1 h ZgF')
  })

  it('Manöver sind Pflicht außer für befreite Laufbahnen; DLC-Hinweis bei Hauptevents', () => {
    expect(drillLiable('drill', false)).toBe(true)
    expect(drillLiable('drill', true)).toBe(false)
    expect(drillLiable('main_event', false)).toBe(false)
    expect(dlcWarning('main_event', 1)).toContain('Keine DLCs nötig')
    expect(dlcWarning('off_duty', 1)).toBeNull()
  })

  it('Kartenmotiv ist je Name stabil', () => {
    expect(mapArtUrl('Testinsel', 'insel', 120, 40)).toBe(mapArtUrl('Testinsel', 'insel', 120, 40))
    expect(mapArtUrl('Testinsel', null, 120, 40)).toMatch(/^data:image\/svg\+xml/)
  })
})

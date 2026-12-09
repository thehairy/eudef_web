import { describe, expect, it } from 'vitest'
import {
  freeSlotsFor, type GroupDef, newRotationRule, normalizeRotationSettings, type RotationContext, type RotationHistoryEntry, rotationHit,
  type RotationRule, rotationSettingsErrors, type RotationSlot, rotationSlotOf, rotationStreak, rotationText, type SlotDef, Slotting,
} from '../src/index.ts'

const slotX = (roleId: number, extra: Partial<RotationSlot> = {}): RotationSlot => ({
  team: 'Alpha', roleId, areaId: 10, groupKind: 'gruppe', leadSquad: false, zeusGroup: false, leadRole: false, fixed: false, zeusAssigned: false, ...extra,
})
const played = (x: RotationSlot | null, type: RotationHistoryEntry['type'] = 'main_event'): RotationHistoryEntry => ({ type, slot: x })
const rule = (extra: Partial<RotationRule> = {}): RotationRule => ({ ...newRotationRule('r1'), name: 'Teams tauschen', ...extra })
const ctx = (rules: RotationRule[], extra: Partial<RotationContext> = {}): RotationContext => ({
  settings: { enabled: true, rules },
  missionType: 'main_event',
  opensAt: new Date('2027-01-01T18:00:00Z'),
  now: new Date('2027-01-01T19:00:00Z'),
  roleName: id => `Rolle ${id}`,
  areaName: id => `B${id}`,
  ...extra,
})

describe('Slot-Rotation: Einstellungen', () => {
  it('normalisiert und prüft', () => {
    expect(normalizeRotationSettings(null)).toEqual({ enabled: false, rules: [] })
    const n = normalizeRotationSettings({ enabled: true, rules: [{ id: 'a', streak: 99, scope: 'x', eventTypes: ['drill', 'nope'] }, { id: 'a' }] })
    expect(n.rules[0]).toMatchObject({ streak: 3, scope: 'slot', eventTypes: ['drill'] })
    expect(n.rules[1]!.id).toBe('ax')
    expect(rotationSettingsErrors({ enabled: true, rules: [rule()] })).toEqual([])
    expect(rotationSettingsErrors({ enabled: true, rules: [rule({ eventTypes: [], roleIds: [5], exceptRoleIds: [5] })] })).toHaveLength(2)
  })
})

describe('Slot-Rotation: Serie', () => {
  const t = slotX(2)
  it('zählt gleiche Slots hintereinander, anderer Slot unterbricht', () => {
    expect(rotationStreak(rule(), t, [played(slotX(2)), played(slotX(2)), played(slotX(3)), played(slotX(2))])).toBe(2)
    // anderes Team = anderer Slot, gleiche Rolle aber ja
    const h = [played(slotX(2)), played(slotX(2, { team: 'Bravo' })), played(slotX(2))]
    expect(rotationStreak(rule(), t, h)).toBe(1)
    expect(rotationStreak(rule({ scope: 'role' }), t, h)).toBe(3)
    expect(rotationStreak(rule({ scope: 'area' }), t, [played(slotX(5)), played(slotX(2)), played(slotX(6, { areaId: 11 }))])).toBe(2)
  })

  it('Pausen unterbrechen nur auf Wunsch, andere Eventarten zählen nicht', () => {
    const h = [played(slotX(2)), played(null), played(slotX(9), 'training'), played(slotX(2))]
    expect(rotationStreak(rule(), t, h)).toBe(2)
    expect(rotationStreak(rule({ skipStep: 'reset' }), t, h)).toBe(1)
    expect(rotationStreak(rule({ skipStep: 'minus' }), t, h)).toBe(1)
  })

  it('andere Rolle zieht 1 ab statt zurückzusetzen (Beispiel 3× Sani, 1× PA, Sani)', () => {
    const sani = slotX(2, { team: 'Sani' })
    const pa = slotX(7, { team: 'PA' })
    const r = rule({ scope: 'role', otherStep: 'minus' })
    // neueste zuerst
    expect(rotationStreak(r, sani, [played(sani), played(sani), played(sani)])).toBe(3)
    expect(rotationStreak(r, sani, [played(pa), played(sani), played(sani), played(sani)])).toBe(2)
    expect(rotationStreak(r, sani, [played(sani), played(pa), played(sani), played(sani), played(sani)])).toBe(3)
    expect(rotationStreak(rule({ scope: 'role' }), sani, [played(sani), played(pa), played(sani), played(sani), played(sani)])).toBe(1)
    // nie unter 0
    expect(rotationStreak(r, sani, [played(sani), played(pa), played(pa), played(pa)])).toBe(1)
  })

  it('Zeitfenster: nur die letzten X Missionen zählen', () => {
    const h = [played(slotX(2)), played(slotX(2)), played(slotX(2)), played(slotX(2))]
    expect(rotationStreak(rule({ windowMissions: 3 }), t, h)).toBe(3)
    expect(rotationStreak(rule({ windowMissions: 3, otherStep: 'minus' }), t, [played(slotX(2)), played(slotX(3)), played(slotX(2)), played(slotX(2)), played(slotX(2))])).toBe(1)
  })

  it('Altbestand breakOnSkip wird zu „Pause setzt zurück“', () => {
    expect(normalizeRotationSettings({ rules: [{ id: 'a', breakOnSkip: true }] }).rules[0]).toMatchObject({ skipStep: 'reset', otherStep: 'reset', windowMissions: 0 })
    expect(rotationSettingsErrors({ enabled: true, rules: [rule({ streak: 4, windowMissions: 3 })] })).toHaveLength(1)
  })

  it('Zeus-Einteilung und fester Slot zählen nicht mit (neutral)', () => {
    const h = [played(slotX(2)), played(slotX(2, { zeusAssigned: true })), played(slotX(2, { fixed: true })), played(slotX(2))]
    expect(rotationStreak(rule(), t, h)).toBe(2)
    expect(rotationStreak(rule({ countZeusAssigned: true, exceptFixed: false }), t, h)).toBe(4)
  })
})

describe('Slot-Rotation: Folgen', () => {
  const three = [played(slotX(2)), played(slotX(2)), played(slotX(2))]
  it('Wartezeit ab Öffnung, nur solange sie läuft', () => {
    const hit = rotationHit(ctx([rule({ action: 'wait', waitHours: 6 })]), slotX(2), three)
    expect(hit?.waitUntil?.toISOString()).toBe('2027-01-02T00:00:00.000Z')
    expect(hit?.reasons[0]).toContain('3× hintereinander Alpha – Rolle 2')
    expect(rotationHit(ctx([rule({ action: 'wait', waitHours: 6 })], { now: new Date('2027-01-02T00:00:00Z') }), slotX(2), three)).toBeNull()
    expect(rotationHit(ctx([rule()]), slotX(2), three.slice(1))).toBeNull()
  })

  it('Ausnahmen: Führung, Zeus, feste Slots, Rollen, Eventart, ausgeschaltet', () => {
    const r = rule({ action: 'block' })
    expect(rotationHit(ctx([r]), slotX(2), three)?.block).toBe(true)
    expect(rotationHit(ctx([r]), slotX(2, { leadRole: true }), three.map(x => played({ ...x.slot!, leadRole: true })))).toBeNull()
    expect(rotationHit(ctx([r]), slotX(2, { leadSquad: true }), three)).toBeNull()
    expect(rotationHit(ctx([r]), slotX(2, { zeusGroup: true }), three)).toBeNull()
    expect(rotationHit(ctx([r]), slotX(2, { fixed: true }), three)).toBeNull()
    expect(rotationHit(ctx([{ ...r, exceptRoleIds: [2] }]), slotX(2), three)).toBeNull()
    expect(rotationHit(ctx([{ ...r, roleIds: [3] }]), slotX(2), three)).toBeNull()
    expect(rotationHit(ctx([r], { missionType: 'drill' }), slotX(2), three)).toBeNull()
    expect(rotationHit({ ...ctx([r]), settings: { enabled: false, rules: [r] } }, slotX(2), three)).toBeNull()
    // Führungsausnahme ausgeschaltet → greift
    expect(rotationHit(ctx([{ ...r, exceptLeadSlots: false }]), slotX(2, { leadSquad: true }), three)?.block).toBe(true)
  })

  it('gestufte Regeln: 3× warten, 5× gesperrt', () => {
    const rules = [rule({ id: 'a', action: 'wait', waitHours: 6 }), rule({ id: 'b', name: 'Pause', streak: 5, action: 'block' })]
    expect(rotationHit(ctx(rules), slotX(2), three)).toMatchObject({ block: false })
    const five = [...three, ...three.slice(1)]
    const hit = rotationHit(ctx(rules), slotX(2), five)!
    expect(hit.block).toBe(true)
    expect(rotationText(hit, () => 'X')).toContain('gesperrt')
  })
})

describe('Slot-Rotation im Slotting', () => {
  const slot = (roleId: number, extra: Partial<SlotDef> = {}): SlotDef => ({ roleId, areaId: 10, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [], ...extra })
  const groups: GroupDef[] = [{ key: 'alpha', name: 'Alpha · Gruppe', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', squads: [], slots: [slot(2), slot(2), slot(3)] }]
  const base = { groups, zeusConfirmed: new Set<string>(), upsPassed: 0, codeOf: () => 'X' as const, signupOf: () => null, isBaseRole: () => false }
  const hitFor = (h: Partial<{ block: boolean, waitUntil: Date | null, noTakeover: boolean, soft: boolean }>) => ({ block: false, waitUntil: null, noTakeover: false, soft: false, reasons: ['3×'], text: 'Rotation!', ...h })

  it('Sperre und Wartezeit verhindern Eintragen und Zufallsslot', () => {
    const sl = new Slotting({ ...base, assignment: {}, rotation: (m, k) => (m === 1 && k !== 'alpha:2' ? hitFor({ block: true }) : null) })
    expect(sl.canJoin(1, 'alpha:0')).toEqual({ ok: false, reason: 'Rotation!' })
    expect(sl.canJoin(1, 'alpha:2')).toMatchObject({ ok: true })
    expect(sl.canJoin(2, 'alpha:0')).toMatchObject({ ok: true })
    expect(freeSlotsFor(sl, 1).map(x => x.key)).toEqual(['alpha:2'])
  })

  it('kein Übernehmen, Eintragen geht', () => {
    const sl = new Slotting({ ...base, codeOf: (m: number) => (m === 9 ? '2' : 'X'), assignment: { 'alpha:0': 9 }, rotation: m => (m === 1 ? hitFor({ noTakeover: true }) : null) })
    expect(sl.canTakeOver(1, 'alpha:0')).toEqual({ ok: false, reason: 'Rotation!' })
    expect(sl.canJoin(1, 'alpha:1')).toMatchObject({ ok: true })
    expect(sl.canTakeOver(2, 'alpha:0')).toMatchObject({ ok: true })
  })

  it('nur vorläufig: fester Inhaber wird übernehmbar, Zeus-Slot nicht', () => {
    const rotation = (m: number) => (m === 9 ? hitFor({ soft: true }) : null)
    const sl = new Slotting({ ...base, assignment: { 'alpha:0': 9 }, rotation })
    expect(sl.holderFirmness('alpha:0')).toMatchObject({ fest: false, kind: 'rotation' })
    expect(sl.canTakeOver(1, 'alpha:0')).toEqual({ ok: true, displaced: 9 })
    const z = new Slotting({ ...base, assignment: { 'alpha:0': 9 }, rotation, zeusConfirmed: new Set(['alpha:0']) })
    expect(z.canTakeOver(1, 'alpha:0')).toMatchObject({ ok: false })
  })

  it('Merkmale eines Slots', () => {
    expect(rotationSlotOf(groups, 'alpha:1', 4, { leadRoleIds: new Set([2]) })).toMatchObject({ team: 'Alpha', roleId: 2, leadRole: true, fixed: false })
    expect(rotationSlotOf(groups, 'bravo:0', 4, { leadRoleIds: new Set() })).toBeNull()
  })
})

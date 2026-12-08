import { describe, expect, it } from 'vitest'
import { type AarQuestion, type AarRespondentContext, aarForm, EMPTY_CONDITIONS, type LeadSlot, leadRelations } from '../src/index.ts'

/* Zug: Zugtrupp (ZgFhr, Funker), Gruppe Alpha (GrpFhr, Stv. GrpFhr, Trupp 1 und 2), Gruppe Bravo (GrpFhr, ein Schütze) */
const S = (memberId: number, group: string, squad: string, roleName: string, leadLevel: LeadSlot['leadLevel'] = null): LeadSlot =>
  ({ memberId, name: `P${memberId}`, group, groupName: group, squad, roleName, leadLevel })
const slots: LeadSlot[] = [
  S(1, 'Zug', 'L', 'ZgFhr.', 'platoon'),
  S(2, 'Zug', '', 'Funker'),
  S(10, 'Alpha', 'L', 'GrpFhr.', 'group'),
  S(11, 'Alpha', 'L', 'Stv. GrpFhr.', 'group'),
  S(12, 'Alpha', '1', 'TrpFhr.', 'team'),
  S(13, 'Alpha', '1', 'Schütze'),
  S(14, 'Alpha', '2', 'TrpFhr.', 'team'),
  S(15, 'Alpha', '2', 'Sanitäter'),
  S(20, 'Bravo', 'L', 'GrpFhr.', 'group'),
  S(21, 'Bravo', '', 'Schütze'),
]
const zeus = [{ id: 90, name: 'Hauptzeus' }, { id: 91, name: 'Zeus' }]
const ids = (xs: { id: number }[]) => xs.map(x => x.id)

describe('Führungsbeziehungen (AAR Schritt 4)', () => {
  it('Schütze bewertet Gruppenführer (auch Stv.) und den Truppführer seines Trupps, die Gruppe sind alle anderen', () => {
    const r = leadRelations(slots, zeus, 13)
    expect(r).toMatchObject({ level: null, inGroup: true })
    expect(ids(r.up)).toEqual([10, 11, 12])
    expect(r.up[0]!.sub).toBe('Dein Gruppenführer · GrpFhr.')
    expect(r.up[2]!.sub).toBe('Dein Truppführer · TrpFhr.')
    expect(r.down).toEqual([])
    expect(ids(r.group)).toEqual([10, 11, 12, 14, 15])
  })
  it('ohne Trupp nur die Gruppenführer', () => {
    expect(ids(leadRelations(slots, zeus, 21).up)).toEqual([20])
  })
  it('Truppführer bewertet die Gruppenführer, Gruppenführer den Zugführer und ihre Truppführer', () => {
    expect(ids(leadRelations(slots, zeus, 12).up)).toEqual([10, 11])
    const g = leadRelations(slots, zeus, 10)
    expect(ids(g.up)).toEqual([1])
    expect(ids(g.down)).toEqual([12, 14])
    // Stv. GrpFhr. wie GrpFhr.; der andere Gruppenführer steht nur in der Gruppe
    expect(ids(leadRelations(slots, zeus, 11).down)).toEqual([12, 14])
  })
  it('Zugführer bewertet den Hauptzeus und alle Gruppenführer, der Hauptzeus die Zugführer', () => {
    const z = leadRelations(slots, zeus, 1)
    expect(z.up).toEqual([{ id: 90, name: 'Hauptzeus', sub: 'Hauptzeus' }])
    expect(ids(z.down)).toEqual([10, 11, 20])
    expect(ids(z.group)).toEqual([2])
    const h = leadRelations(slots, zeus, 90)
    expect(h).toMatchObject({ level: null, inGroup: false, up: [], group: [] })
    expect(ids(h.down)).toEqual([1])
  })
  it('ohne Gruppe (weiterer Zeus, nicht eingeteilt) kein Führungsblock', () => {
    expect(leadRelations(slots, zeus, 91)).toEqual({ level: null, inGroup: false, up: [], down: [], group: [], area: [] })
    expect(leadRelations(slots, zeus, 77).inGroup).toBe(false)
  })
})

describe('Fragen je Führer und je Gruppenmitglied', () => {
  const q = (id: number, over: Partial<AarQuestion> = {}): AarQuestion => ({
    id, key: null, section: 'lead', label: `F${id}`, hint: '', type: 'scale', target: 'none', required: true, inStats: true, restricted: false,
    options: [], conditions: { ...EMPTY_CONDITIONS }, sort: id, active: true, ...over,
  })
  const ctx = (me: number): AarRespondentContext => ({
    respondentId: me, eventType: 'main_event', isZeus: me >= 90, isParticipant: me < 90, roleId: null, areaId: null, zeus, lead: leadRelations(slots, zeus, me),
  })
  const qs = [
    q(1, { target: 'lead_up' }),
    q(2, { target: 'lead_up', conditions: { ...EMPTY_CONDITIONS, leadLevels: ['team'] } }),
    q(3, { target: 'lead_down' }),
    q(4, { type: 'text', conditions: { ...EMPTY_CONDITIONS, hasLead: true } }),
    q(5, { section: 'players', target: 'group' }),
  ]
  const form = (me: number) => Object.fromEntries(aarForm(qs, ctx(me)).map(i => [i.question.id, ids(i.targets as { id: number }[])]))
  it('Ziele kommen aus den Beziehungen, Fragen ohne Ziel entfallen', () => {
    expect(form(13)).toEqual({ 1: [10, 11, 12], 4: [null], 5: [10, 11, 12, 14, 15] })
    expect(form(12)).toEqual({ 1: [10, 11], 2: [10, 11], 4: [null], 5: [10, 11, 13, 14, 15] })
    expect(form(10)).toMatchObject({ 1: [1], 3: [12, 14] })
    // Hauptzeus: nur die Zugführer nach unten, keine Gruppe
    expect(form(90)).toEqual({ 3: [1], 4: [null] })
    // Weiterer Zeus ohne Gruppe: nichts
    expect(form(91)).toEqual({})
  })
  it('Beziehung steht am Ziel', () => {
    expect(aarForm(qs, ctx(13)).find(i => i.question.id === 1)!.targets[0]).toEqual({ id: 10, name: 'P10', sub: 'Dein Gruppenführer · GrpFhr.' })
  })

  it('Fachführung: alle mit Slot im Bereich bewerten sie gruppenübergreifend (Leitender Arzt)', () => {
    const SAN = 7
    const withArea: LeadSlot[] = [
      ...slots.map(x => (x.memberId === 15 ? { ...x, areaId: SAN } : { ...x, areaId: 1 })),
      { ...S(30, 'Zug', 'L', 'LtdArzt'), areaId: SAN, leadAreaId: SAN },
      { ...S(22, 'Bravo', '', 'Sanitäter'), areaId: SAN },
    ]
    const alpha = leadRelations(withArea, zeus, 15)
    expect(ids(alpha.up)).toEqual([10, 11, 14, 30])
    expect(alpha.up[3]!.sub).toBe('Deine Fachführung · LtdArzt')
    expect(ids(leadRelations(withArea, zeus, 22).up)).toEqual([20, 30])
    // Wer nicht im Bereich ist, bewertet die Fachführung nicht; sie sich selbst auch nicht
    expect(ids(leadRelations(withArea, zeus, 13).up)).toEqual([10, 11, 12])
    expect(ids(leadRelations(withArea, zeus, 30).up)).not.toContain(30)
    // Umgekehrt bewertet die Fachführung alle Anwesenden ihres Bereichs, ohne sich selbst
    const head = leadRelations(withArea, zeus, 30)
    expect(ids(head.area!)).toEqual([15, 22])
    expect(head.area![1]!.sub).toBe('Sanitäter · Bravo')
    expect(leadRelations(withArea, zeus, 15).area).toEqual([])
  })
})

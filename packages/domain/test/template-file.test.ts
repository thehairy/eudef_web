import { describe, expect, it } from 'vitest'
import { type GroupDef, readSlotTemplateFile, SLOT_TEMPLATE_VERSION, slotTemplateFileName, type SlotTemplateLists, toSlotTemplateFile } from '../src/index.ts'

/* Erfundene Stammdaten; Portal B hat andere IDs, aber dieselben Namen */
const A: SlotTemplateLists = {
  roles: [{ id: 1, name: 'Schütze', areaId: 10 }, { id: 2, name: 'Sanitäter', areaId: 11 }, { id: 3, name: 'GrpFhr.', areaId: 12 }],
  areas: [{ id: 10, code: 'INF', name: 'Kern-Infanterie' }, { id: 11, code: 'MED', name: 'Medizin' }, { id: 12, code: 'FUE', name: 'Führung allgemein' }],
  dlcs: [{ id: 5, name: 'Testland' }, { id: 6, name: 'Probewüste' }],
  members: [{ id: 100, callsign: 'Muster' }],
}
const B: SlotTemplateLists = {
  roles: [{ id: 31, name: 'schütze', areaId: 50 }, { id: 32, name: 'Sanitäter', areaId: 51 }],
  areas: [{ id: 50, code: 'INF', name: 'Kern-Infanterie' }, { id: 51, code: 'MED', name: 'Medizin' }],
  dlcs: [{ id: 9, name: 'Testland' }],
  members: [],
}

const groups: GroupDef[] = [{
  id: 7,
  key: 'alpha',
  name: 'Alpha',
  kind: 'gruppe',
  side: 'BLUFOR',
  mode: 'on_demand',
  isOpen: false,
  note: 'Hinweis',
  squads: [{ key: 'A', name: 'Erster', note: '' }],
  slots: [
    { id: 70, roleId: 3, areaId: 12, condition: null, squadKey: 'L', fixedMemberId: 100, buddyTeam: null, note: '', dlcIds: [] },
    { id: 71, roleId: 1, areaId: 11, condition: { k: 'multi', op: 'or', parts: [{ k: 'total', n: 10 }, { k: 'slots', slots: ['alpha:1'] }] }, squadKey: 'A', fixedMemberId: null, buddyTeam: 2, note: 'MG', dlcIds: [5, 6] },
    { id: 72, roleId: 2, areaId: 11, condition: { k: 'wb' }, squadKey: 'A', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [] },
  ],
}]

describe('Slotvorlage als Datei', () => {
  it('schreibt Namen statt IDs und lässt Datenbank-IDs weg', () => {
    const f = toSlotTemplateFile('Standard', groups, A, 'teamSet', new Date('2026-12-06T00:00:00Z'))
    expect(f).toMatchObject({ format: 'eudef-slotvorlage', version: SLOT_TEMPLATE_VERSION, type: 'teamSet', name: 'Standard', exportedAt: '2026-12-06T00:00:00.000Z' })
    expect(f.groups[0]!.slots[1]).toEqual({ role: 'Schütze', area: 'MED', condition: groups[0]!.slots[1]!.condition, squad: 'A', fixed: null, buddyTeam: 2, note: 'MG', dlcs: ['Testland', 'Probewüste'] })
    expect(f.groups[0]!.slots[0]).toMatchObject({ role: 'GrpFhr.', area: null, fixed: 'Muster' })
    expect(JSON.stringify(f)).not.toMatch(/"id"/)
  })

  it('liest die eigene Datei verlustfrei zurück (ohne IDs)', () => {
    const r = readSlotTemplateFile(JSON.parse(JSON.stringify(toSlotTemplateFile('Standard', groups, A))), A)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.warnings).toEqual([])
    expect(r.groups).toEqual(groups.map(({ id: _g, ...g }) => ({ ...g, slots: g.slots.map(({ id: _s, ...s }) => s) })))
  })

  it('bildet auf ein anderes Portal ab und meldet, was fehlt', () => {
    const r = readSlotTemplateFile(toSlotTemplateFile('Standard', groups, A), B)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const slots = r.groups[0]!.slots
    expect(slots.map(s => s.roleId)).toEqual([31, 32])
    expect(slots[0]).toMatchObject({ areaId: 51, dlcIds: [9] })
    expect(slots[1]).toMatchObject({ areaId: 51, condition: { k: 'wb' } })
    expect(r.warnings.join(' ')).toContain('„GrpFhr.“')
    expect(r.warnings.join(' ')).toContain('„Probewüste“')
  })

  it('übernimmt unbekannte Felder nicht und ersetzt unbekannte Arten', () => {
    const f = toSlotTemplateFile('X', groups, A) as unknown as { groups: Record<string, unknown>[], extra?: number }
    f.extra = 1
    f.groups[0]!.kind = 'kavallerie'
    f.groups[0]!.zukunft = true
    const r = readSlotTemplateFile(f, A)
    expect(r.ok && r.groups[0]!.kind).toBe('gruppe')
    expect(r.ok && r.warnings.some(w => w.includes('unbekannter Art'))).toBe(true)
    expect(r.ok && 'zukunft' in r.groups[0]!).toBe(false)
  })

  it('lehnt fremde Dateien, neuere Versionen und zu große Listen ab', () => {
    expect(readSlotTemplateFile({ foo: 1 }, A)).toEqual({ ok: false, error: 'Das ist keine EUDEF-Slotvorlage.' })
    expect(readSlotTemplateFile(null, A).ok).toBe(false)
    const newer = readSlotTemplateFile({ format: 'eudef-slotvorlage', version: SLOT_TEMPLATE_VERSION + 1, groups: [] }, A)
    expect(!newer.ok && newer.error).toContain('neueren Portalversion')
    const big = readSlotTemplateFile({ format: 'eudef-slotvorlage', version: 1, groups: Array.from({ length: 41 }, () => ({})) }, A)
    expect(big.ok).toBe(false)
  })

  it('baut einen sauberen Dateinamen', () => {
    expect(slotTemplateFileName('Kompanie – Standard (Ü)')).toBe('slotvorlage-kompanie-standard-ue.json')
    expect(slotTemplateFileName('Heli', 'preset')).toBe('preset-heli.json')
  })
})

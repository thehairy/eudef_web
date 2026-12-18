import { describe, expect, it } from 'vitest'
import { briefingChangeItems, BRIEFING_CHANGE_ITEMS_MAX, cleanBriefingReason, vehicleChangeItems } from '../src/missions/briefing-changes.ts'
import type { BriefingBlock, BriefingVehicle } from '../src/missions/briefing-blocks.ts'

const veh = (name: string, extra: Partial<BriefingVehicle> = {}): BriefingVehicle => ({ vid: null, name, kind: 'rad', count: 1, assign: 'pool', note: '', ...extra })
const block = (id: string, t: BriefingBlock['t'], d: BriefingBlock['d'] = {}, on = true): BriefingBlock => ({ id, t, on, d })

describe('Änderungen am Briefing (FED-15)', () => {
  it('erkennt entfernte, neue und geänderte Fahrzeuge', () => {
    const before = [veh('Boxer', { vid: 3, count: 2 }), veh('Wiesel'), veh('Eigenbau-LKW')]
    const after = [veh('Boxer', { vid: 3, count: 1 }), veh('Eigenbau-LKW', { arms: [{ n: 'MG3', q: null }] as never }), veh('CH-47', { vid: 9 })]
    expect(vehicleChangeItems(before, after)).toEqual([
      'Boxer: Anzahl 2 → 1',
      'Eigenbau-LKW: Bewaffnung angepasst',
      'Fahrzeug hinzugefügt: CH-47',
      'Fahrzeug entfernt: Wiesel',
    ])
  })

  it('nimmt Katalog-Namen, wenn das Fahrzeug im Briefing keinen eigenen trägt', () => {
    expect(vehicleChangeItems([veh('', { vid: 7, count: 2 })], [], new Map([[7, 'Leopard 2']]))).toEqual(['Fahrzeug entfernt: Leopard 2 (2×)'])
    expect(vehicleChangeItems([veh('', { vid: 8 })], [])).toEqual(['Fahrzeug entfernt: Fahrzeug'])
  })

  it('vergleicht Bausteine nach ID und meldet Fahrzeuge einzeln statt „geändert“', () => {
    const before = { blocks: [block('a', 'auftrag', { text: 'Alt' }), block('b', 'fahrzeuge', { vehicles: [veh('Boxer', { vid: 3, count: 2 })] }), block('c', 'hinweis', { title: 'Wetter', text: 'x' })] }
    const after = { blocks: [block('a', 'auftrag', { text: 'Neu' }), block('b', 'fahrzeuge', { vehicles: [] }), block('d', 'trenner')] }
    expect(briefingChangeItems(before, after)).toEqual([
      'Auftrag geändert',
      'Fahrzeug entfernt: Boxer (2×)',
      'Baustein hinzugefügt: Trennlinie',
      'Baustein entfernt: Hinweis-Kasten „Wetter“',
    ])
  })

  it('ignoriert eingefrorene Standard-Bewaffnung und meldet Aus-/Einblenden', () => {
    const before = { blocks: [block('b', 'fahrzeuge', { vehicles: [veh('Boxer', { vid: 3 })] })] }
    const after = { blocks: [block('b', 'fahrzeuge', { vehicles: [veh('Boxer', { vid: 3, std: ['MK 30'] })] }, false)] }
    expect(briefingChangeItems(before, after)).toEqual(['Fahrzeuge & Fuhrpark ausgeblendet'])
  })

  it('klassisches Briefing: je Feld, Umstieg auf den Baukasten, erstes Speichern ohne Zeilen', () => {
    expect(briefingChangeItems({ feind: 'a', auftrag: 'x' }, { feind: 'b', auftrag: 'x' })).toEqual(['Feindlage geändert'])
    expect(briefingChangeItems({ feind: 'a' }, { blocks: [] })).toEqual(['Briefing in den Baukasten übernommen'])
    expect(briefingChangeItems(null, { feind: 'a' })).toEqual([])
    expect(briefingChangeItems({ feind: 'a' }, { feind: 'a' })).toEqual([])
  })

  it('kürzt lange Listen und bereinigt den Grund', () => {
    const many = Array.from({ length: 30 }, (_, i) => veh(`F${i}`))
    const items = briefingChangeItems({ blocks: [block('b', 'fahrzeuge', { vehicles: many })] }, { blocks: [block('b', 'fahrzeuge', { vehicles: [] })] })
    expect(items).toHaveLength(BRIEFING_CHANGE_ITEMS_MAX)
    expect(items.at(-1)).toBe('… und 16 weitere Änderungen')
    expect(cleanBriefingReason('  zu  wenig   Fahrer \n\n\n\nsorry ')).toBe('zu wenig Fahrer\n\nsorry')
    expect(cleanBriefingReason(42)).toBe('')
  })
})

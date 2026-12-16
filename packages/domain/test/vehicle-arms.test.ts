import { describe, expect, it } from 'vitest'
import { armGroups, armLabel, armsFromCatalog, cleanMissionArms, freezeVehicleArms, MISSION_ARMS_MAX, needsArmsFreeze, normalizeBlocks, parseArm, vehicleArmsOf } from '../src/index.ts'

describe('Bewaffnung je Mission (WUN-71)', () => {
  it('liest Mengen aus „20 HE“, „20× HE“, „20 x HE“, ohne Zahl nur den Namen', () => {
    expect(parseArm('20 HE')).toEqual({ n: 'HE', q: 20 })
    expect(parseArm(' 20 ×  Hardpoint (var.) ')).toEqual({ n: 'Hardpoint (var.)', q: 20 })
    expect(parseArm('6x GBU-12')).toEqual({ n: 'GBU-12', q: 6 })
    expect(parseArm('Haubitze 155 mm')).toEqual({ n: 'Haubitze 155 mm', q: null })
    expect(parseArm('0 HE')).toEqual({ n: '0 HE', q: null })
    expect(armLabel({ n: 'HE', q: 20 })).toBe('20× HE')
    expect(armLabel({ n: 'Nebel', q: null })).toBe('Nebel')
  })

  it('bereinigt: leere weg, Menge 1–9999, erster Eintrag nie eingerückt, höchstens 40', () => {
    expect(cleanMissionArms([{ n: ' HE ', q: 20, sub: true }, { n: '', q: 3 }, { n: 'Nebel', q: '10', sub: true }, { n: 'X', q: 0 }, { n: 'Y', q: 123456 }, 'quatsch']))
      .toEqual([{ n: 'HE', q: 20 }, { n: 'Nebel', q: 10, sub: true }, { n: 'X', q: null }, { n: 'Y', q: 9999 }])
    expect(cleanMissionArms(Array.from({ length: 60 }, (_, i) => ({ n: `W${i}`, q: null })))).toHaveLength(MISSION_ARMS_MAX)
  })

  it('ohne eigene Liste gilt der Katalog, mit eingefrorenem Stand dieser; angepasst nur bei Abweichung', () => {
    const cat = ['M61A1 Vulcan 20 mm', '20 × Hardpoint (var.)']
    expect(vehicleArmsOf({}, cat)).toEqual({ list: [{ n: 'M61A1 Vulcan 20 mm', q: null }, { n: 'Hardpoint (var.)', q: 20 }], custom: false })
    expect(vehicleArmsOf({ std: ['MG3'] }, cat).list).toEqual([{ n: 'MG3', q: null }])
    expect(vehicleArmsOf({ arms: armsFromCatalog(cat) }, cat).custom).toBe(false)
    const own = [{ n: 'M61A1 Vulcan 20 mm', q: 510 }, { n: 'GBU-12', q: 6 }]
    expect(vehicleArmsOf({ arms: own }, cat)).toEqual({ list: own, custom: true })
    expect(vehicleArmsOf({ arms: [] }, cat)).toEqual({ list: [], custom: true })
  })

  it('gruppiert Munition unter der Waffe', () => {
    const g = armGroups([{ n: 'Haubitze 155 mm', q: null }, { n: 'HE', q: 20, sub: true }, { n: 'Nebel', q: 10, sub: true }, { n: 'MG', q: null }])
    expect(g.map(x => [x.arm?.n, x.subs.map(armLabel)])).toEqual([['Haubitze 155 mm', ['20× HE', '10× Nebel']], ['MG', []]])
  })

  it('Briefing behält eigene Liste und eingefrorenen Stand; Freitext bekommt keinen Stand', () => {
    const [b] = normalizeBlocks([{ t: 'fahrzeuge', d: { vehicles: [
      { vid: 1, count: 2, arms: [{ n: 'HE', q: 20 }] },
      { vid: 2, std: ['MG3', ''] },
      { vid: null, name: 'Beute-Lkw', kind: 'rad', std: ['X'], arms: [{ n: 'MG', q: null }] },
      { vid: 3 },
    ] } }])
    const v = b!.d.vehicles!
    expect(v[0]!.arms).toEqual([{ n: 'HE', q: 20 }])
    expect(v[1]!.std).toEqual(['MG3'])
    expect(v[2]!.std).toBeUndefined()
    expect(v[2]!.arms).toEqual([{ n: 'MG', q: null }])
    expect('arms' in v[3]!).toBe(false)
  })

  it('friert beim Missionsende nur Katalog-Fahrzeuge ohne eigene Liste ein, einmalig', () => {
    const blocks = normalizeBlocks([{ t: 'fahrzeuge', d: { vehicles: [{ vid: 1 }, { vid: 2, arms: [{ n: 'HE', q: 20 }] }, { vid: null, name: 'Frei', kind: 'rad' }, { vid: 9 }] } }])
    expect(needsArmsFreeze(blocks)).toBe(true)
    const cat = new Map<number, string[]>([[1, ['Haubitze 155 mm']], [2, ['MG3']]])
    expect(freezeVehicleArms(blocks, cat)).toBe(true)
    const v = blocks[0]!.d.vehicles!
    expect(v[0]!.std).toEqual(['Haubitze 155 mm'])
    expect(v[1]!.std).toBeUndefined()
    expect(v[3]!.std).toBeUndefined()
    expect(freezeVehicleArms(blocks, cat)).toBe(false)
  })
})

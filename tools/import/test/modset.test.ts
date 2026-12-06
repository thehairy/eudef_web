import { describe, expect, it } from 'vitest'
import { readDemoModset } from '../src/modset.ts'

/* Erfundenes Modset in der Form des Demo-Datenbestands */
const raw = {
  version: 'v1.0.0', coreName: '0 Test Core', addName: '0 Test Additional', updated: '01.12.2026', by: 'Muster',
  core: [['Kern A', '200'], ['Kern B', '300']],
  dlcs: [['DLC Eins', '9000', '100', 'Compat Eins'], ['DLC Zwei', '9001', '101']],
  groups: [{ name: 'Komfort', one: true, opts: [{ n: 'Option X', id: '400', d: 'Info', sub: [['Abh. Y', '500'], ['', '']] }, { n: 'Ohne ID', id: '', d: '', sub: [] }] }],
}

describe('Modset aus dem Demo-Datenbestand', () => {
  it('übernimmt Kern-Mods, DLCs mit Compat-Daten und optionale Mods mit Abhängigkeiten', () => {
    const r = readDemoModset(raw)!
    expect(r.updatedOn).toBe('2026-12-01')
    expect(r.by).toBe('Muster')
    expect(r.modset).toEqual({
      version: 'v1.0.0', coreName: '0 Test Core', additionalName: '0 Test Additional',
      core: [{ name: 'Kern A', workshopId: '200' }, { name: 'Kern B', workshopId: '300' }],
      dlcs: [
        { name: 'DLC Eins', appId: '9000', compatId: '100', compatName: 'Compat Eins' },
        { name: 'DLC Zwei', appId: '9001', compatId: '101', compatName: 'Arma 3 Creator DLC: DLC Zwei - Compatibility Data for Non-Owners' },
      ],
      groups: [{ name: 'Komfort', exactlyOne: true, options: [
        { name: 'Option X', workshopId: '400', description: 'Info', warning: '', defaultOn: false, deps: [{ name: 'Abh. Y', workshopId: '500' }] },
        { name: 'Ohne ID', workshopId: '', description: '', warning: '', defaultOn: false, deps: [] },
      ] }],
    })
  })

  it('liefert nichts ohne Modset', () => {
    expect(readDemoModset(undefined)).toBeNull()
  })
})

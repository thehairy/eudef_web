import { describe, expect, it } from 'vitest'
import {
  arsenalRolesFrom, arsenalRolesValue, arsenalSameProblem, arsenalStageFor, cleanClassList, effectiveRoleArsenal, renameArsenalRoleClass,
  rolesWithClass, unknownArsenalRoleClasses,
} from '../src/arsenal-roles.ts'

const setting = () => arsenalRolesFrom({
  all: { weapons: ['Keine'], items: [], arsenals: ['Basis'] },
  roles: {
    1: { weapons: ['Kompakt'], items: ['Items_Fhr', 'Items_cTAB'], note: 'Führung' },
    2: { same: 1 },
    3: { weapons: ['Standard'], items: ['Items_EH', 'Items_Sani'] },
    4: { weapons: ['DMR', 'dmr'], items: ['Items_DMR', 'Attire_DMR'], same: 4, note: '  ' },
  },
})

describe('Arsenale je Rolle', () => {
  it('liest tolerant: ungültige Namen, Doppelte, Selbstbezug und kaputte IDs fallen weg', () => {
    const st = arsenalRolesFrom({ all: { weapons: ['Keine', 'mit Leerzeichen', 7], arsenals: 'Basis' }, roles: { x: { weapons: ['A'] }, 0: { weapons: ['B'] }, 5: { weapons: ['C'], same: 5, note: 'n'.repeat(500) } } })
    expect(st.all).toEqual({ weapons: ['Keine'], items: [], arsenals: [] })
    expect(Object.keys(st.roles)).toEqual(['5'])
    expect(st.roles[5]).toMatchObject({ weapons: ['C'], same: null })
    expect(st.roles[5]!.note).toHaveLength(160)
    expect(arsenalRolesFrom(null)).toEqual({ all: { weapons: [], items: [], arsenals: [] }, roles: {} })
    expect(cleanClassList(['DMR', 'dmr', ' Standard ', ''])).toEqual(['DMR', 'Standard'])
  })

  it('speichert ohne leere Einträge', () => {
    const st = setting()
    st.roles[9] = { weapons: [], items: [], same: null, note: '' }
    expect(Object.keys(arsenalRolesValue(st).roles as object)).toEqual(['1', '2', '3', '4'])
  })

  it('„Gleich wie“ eine Ebene tief; Hinweis der gewählten Rolle, wenn kein eigener', () => {
    const st = setting()
    expect(effectiveRoleArsenal(st, 2)).toEqual({ weapons: ['Kompakt'], items: ['Items_Fhr', 'Items_cTAB'], from: 1, note: 'Führung' })
    expect(effectiveRoleArsenal(st, 3)).toEqual({ weapons: ['Standard'], items: ['Items_EH', 'Items_Sani'], from: null, note: '' })
    expect(effectiveRoleArsenal(st, 99)).toEqual({ weapons: [], items: [], from: null, note: '' })
    // gewählte Rolle gibt es nicht mehr: eigene Zuordnung
    expect(effectiveRoleArsenal(st, 2, id => id !== 1).from).toBeNull()
    // Kette (durch Löschen entstanden): eigene Zuordnung statt Weiterreichen
    st.roles[1]!.same = 3
    expect(effectiveRoleArsenal(st, 2).from).toBeNull()
  })

  it('„Gleich wie“ prüfen: nicht sich selbst, nicht auf eine erbende Rolle, nicht wenn andere erben', () => {
    const st = setting()
    expect(arsenalSameProblem(st, 3, null)).toBeNull()
    expect(arsenalSameProblem(st, 3, 3)).toEqual({ kind: 'self' })
    expect(arsenalSameProblem(st, 3, 2)).toEqual({ kind: 'chain', via: 1 })
    expect(arsenalSameProblem(st, 1, 3)).toEqual({ kind: 'heirs', heirs: [2] })
    expect(arsenalSameProblem(st, 3, 1)).toBeNull()
  })

  it('Umbenennen zieht in Rollen und „Für alle“ mit, Groß/Klein egal', () => {
    const r = renameArsenalRoleClass(setting(), 'weapons', 'kompakt', 'Kompakt_Neu')
    expect(r.changed).toBe(1)
    expect(r.setting.roles[1]!.weapons).toEqual(['Kompakt_Neu'])
    expect(effectiveRoleArsenal(r.setting, 2).weapons).toEqual(['Kompakt_Neu'])
    const a = renameArsenalRoleClass(setting(), 'arsenals', 'Basis', 'Grund')
    expect(a.setting.all.arsenals).toEqual(['Grund'])
    expect(a.changed).toBe(1)
    // auf einen schon genannten Namen: einmal
    const d = renameArsenalRoleClass(setting(), 'items', 'Items_EH', 'Items_Sani')
    expect(d.setting.roles[3]!.items).toEqual(['Items_Sani'])
    expect(renameArsenalRoleClass(setting(), 'items', 'Items_Gibtsnicht', 'X').changed).toBe(0)
  })

  it('wer hat eine Klasse, welche Klassen fehlen', () => {
    const st = setting()
    expect(rolesWithClass(st, [1, 2, 3, 4], 'weapons', 'kompakt')).toEqual([1, 2])
    expect(unknownArsenalRoleClasses(st, [1, 2, 3, 4], { weapons: ['Keine', 'Kompakt', 'Standard'], items: ['Items_Fhr', 'Items_cTAB', 'Items_EH', 'Items_Sani', 'Items_DMR', 'Attire_DMR'] }))
      .toEqual([{ roleId: 4, kind: 'weapons', name: 'DMR' }])
  })

  it('Stufe aus der Rangzahl wie im Script', () => {
    expect([null, -1, 0, 3, 7, 12].map(arsenalStageFor)).toEqual([0, 0, 0, 3, 7, 7])
  })
})

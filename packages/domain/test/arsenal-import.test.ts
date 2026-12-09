import { describe, expect, it } from 'vitest'
import { arsenalFileOf, classnamesFromPaste, parseArsenalFiles, planArsenalImport, sqfFirstArray, stripSqfComments } from '../src/arsenal-import.ts'

/* Erfundene Klassennamen, Aufbau wie die SQF-Dateien des Arsenal-Scripts */
const HEADER = `//
//\tAuthor: Muster
//\tDescription:
//      Klasse: Standard
//\tExample:
//\t\t#include "Klassen\\Standard\\Gefreiter.hpp"
//
`
const file = (items: string) => `${HEADER}[\n    ${items}\n]`

describe('Arsenal-Import: Dateien erkennen', () => {
  it('Waffenklasse und Stufe aus dem Pfad, Ordner muss passen, Keine = Allgemein', () => {
    expect(arsenalFileOf('repo/Addons/Nilia_Arsenal/functions/Klassen/Standard/fn_Klasse_Standard_Gefreiter.sqf')).toEqual({ key: 'Standard', stage: 1 })
    expect(arsenalFileOf('Klassen/Keine/fn_Klasse_Keine_None.sqf')).toEqual({ key: 'Allgemein', stage: 0 })
    expect(arsenalFileOf('Klassen\\DMR\\fn_Klasse_DMR_Stabskorporal.sqf')).toEqual({ key: 'DMR', stage: 7 })
    expect(arsenalFileOf('fn_Klasse_MG_Korporal.sqf')).toEqual({ key: 'MG', stage: 6 })
    expect(arsenalFileOf('Klassen/Items/fn_Klasse_Items_San.sqf')).toBeNull()
    expect(arsenalFileOf('Klassen/Attire/fn_Klasse_Attire_Helm.sqf')).toBeNull()
    expect(arsenalFileOf('Klassen/Standard/fn_Klasse_DMR_Gefreiter.sqf')).toBeNull()
    expect(arsenalFileOf('Klassen/fn_Arsenal_Klasse_DMR.sqf')).toBeNull()
    expect(arsenalFileOf('Klassen/Standard/fn_Klasse_Standard_General.sqf')).toBeNull()
  })
})

describe('Arsenal-Import: SQF lesen', () => {
  it('Kommentare weg, Zeichenketten bleiben (auch mit // darin)', () => {
    expect(stripSqfComments('"a//b" // weg\n/* auch weg */ \'c\'')).toBe('"a//b" \n \'c\'')
  })

  it('nimmt das erste Array; Code für Missionsitems danach bleibt draußen', () => {
    const none = `${HEADER}private _baseItems =\n[\n  "muster_flare","muster_pistol"\n];\n// MNS\nprivate _MnsItems = missionNamespace getVariable ["Muster_MNS", []];\nif !(_MnsItems isEqualType []) then { _MnsItems = ["muster_compass"]; };\n_baseItems + _MnsItems`
    expect(sqfFirstArray(none)).toEqual(['muster_flare', 'muster_pistol'])
    expect(sqfFirstArray(file('"a","b",\n\t"c"'))).toEqual(['a', 'b', 'c'])
    expect(sqfFirstArray('"x" ""quoted""')).toBeNull()
    expect(sqfFirstArray('["a""b"]')).toEqual(['a"b'])
  })

  it('liest Dateien, überspringt Items/Kleidung, meldet ungültige Namen und Dateien ohne Array', () => {
    const r = parseArsenalFiles([
      { path: 'Klassen/Standard/fn_Klasse_Standard_None.sqf', text: file('"muster_rifle_a","muster_rifle_b"') },
      { path: 'Klassen/Standard/fn_Klasse_Standard_Korporal.sqf', text: file('"muster_rifle_c","muster rifle"') },
      { path: 'Klassen/Items/fn_Klasse_Items_San.sqf', text: file('"muster_bandage"') },
      { path: 'Klassen/DMR/fn_Klasse_DMR_Gefreiter.sqf', text: '// leer' },
      { path: 'README.md', text: '[ "x" ]' },
    ])
    expect(r.entries.map(e => `${e.key}:${e.stage}:${e.klassenname}`)).toEqual(['Standard:6:muster_rifle_c', 'Standard:0:muster_rifle_a', 'Standard:0:muster_rifle_b'])
    expect(r.files).toHaveLength(2)
    expect(r.skipped).toEqual(['Klassen/Items/fn_Klasse_Items_San.sqf'])
    expect(r.invalid).toEqual([{ file: 'Klassen/Standard/fn_Klasse_Standard_Korporal.sqf', value: 'muster rifle' }])
    expect(r.unreadable).toEqual(['Klassen/DMR/fn_Klasse_DMR_Gefreiter.sqf'])
  })
})

describe('Arsenal-Import: Plan', () => {
  it('je Waffenklasse eine Zeile pro Name, niedrigste Stufe gewinnt, Groß-/Kleinschreibung gleich', () => {
    const plan = planArsenalImport([
      { key: 'Sniper', stage: 3, klassenname: 'muster_sniper' },
      { key: 'Sniper', stage: 1, klassenname: 'Muster_Sniper' },
      { key: 'Sniper', stage: 0, klassenname: 'muster_scope' },
      { key: 'DMR', stage: 2, klassenname: 'muster_sniper' },
    ])
    const sniper = plan.find(p => p.key === 'Sniper')!
    expect(sniper.found).toBe(3)
    expect(sniper.rows).toEqual([{ klassenname: 'muster_scope', stage: 0 }, { klassenname: 'muster_sniper', stage: 1 }])
    expect(sniper.duplicates).toEqual([{ klassenname: 'muster_sniper', stages: [1, 3] }])
    // andere Waffenklasse: eigener Eintrag
    expect(plan.find(p => p.key === 'DMR')!.rows).toEqual([{ klassenname: 'muster_sniper', stage: 2 }])
    expect(plan).toHaveLength(10)
  })
})

describe('Arsenal: Klassennamen einfügen', () => {
  it('Liste, Zeilen oder SQF-Array; Doppelte einmal', () => {
    expect(classnamesFromPaste('a, b\nc;  a')).toEqual(['a', 'b', 'c'])
    expect(classnamesFromPaste('[\n "x_1","y_2", "X_1"\n]')).toEqual(['x_1', 'y_2'])
    expect(classnamesFromPaste('"p","q"')).toEqual(['p', 'q'])
    expect(classnamesFromPaste('   ')).toEqual([])
  })
})

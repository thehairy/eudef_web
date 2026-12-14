import { describe, expect, it } from 'vitest'
import { contentIncludes, isScriptImportFile, parseScriptFiles, planScriptImport, scriptArsenals, scriptFileOf, sqfEntries } from '../src/arsenal-script.ts'

/* Erfundener Ausschnitt eines Arsenal-Scripts (keine echten Arsenale oder Personen) */
const F = 'Addons/Muster_Arsenal/functions'
const files = [
  { path: `${F}/Klassen/Standard/fn_Klasse_Standard_None.sqf`, text: '[\n  "rifle_a", "rifle_b" // Grundgewehre\n];\n_x = ["code_kommt_nicht_mit"];' },
  { path: `${F}/Klassen/Standard/fn_Klasse_Standard_Korporal.sqf`, text: '// Kopf\n["RIFLE_A", "rifle_c"]' },
  { path: `${F}/Klassen/Keine/fn_Klasse_Keine_Gefreiter.sqf`, text: '["pistol_a"]' },
  { path: `${F}/Klassen/Standard/fn_Klasse_Standard_Feldmarschall.sqf`, text: '["x"]' },
  { path: `${F}/Klassen/Items/fn_Klasse_Items_San.sqf`, text: '[\n  "band_a","band_b" //Armbinde\n  //"alt_auskommentiert",\n]' },
  { path: `${F}/Klassen/Items/fn_Klasse_Items_0Vorlage.sqf`, text: '["vorlage"]' },
  { path: `${F}/Klassen/Attire/fn_Klasse_Attire_DMR.sqf`, text: '["ghillie_a", "ghillie_a"]' },
  { path: `${F}/Klassen/fn_Arsenal_Klasse_San.sqf`, text: '#include "Content\\Ammo.hpp"' },
  { path: `${F}/Content/Ammo.hpp`, text: '//\n// Content: Ammo\n//\n"mag_a","mag_b", // Magazine\n"shared_x"' },
  { path: `${F}/Content/LimitedItems.hpp`, text: '"limited_a","SHARED_X"' },
  { path: `${F}/Content/Grenades.hpp`, text: '"nade_a","bad name"' },
  { path: `${F}/fn_Arsenal_Basis.sqf`, text: '[ _obj, [\n  #include "Content\\Ammo.hpp",\n  #include "Content\\Grenades.hpp"\n]] call x;' },
  { path: `${F}/fn_Arsenal_Basis_Compiled.sqf`, text: '#include "Content\\Grenades.hpp"\n#include "Content\\Ammo.hpp"' },
  { path: `${F}/fn_Arsenal_MB_Alpha.sqf`, text: '#include "Content\\Ammo.hpp"\n// #include "Content\\Grenades.hpp"\n#include "Content\\LimitedItems.hpp"' },
  { path: `${F}/fn_Arsenal_Calculate.sqf`, text: 'params ["_x"];' },
]

describe('Arsenal-Script lesen (neue Struktur)', () => {
  it('ordnet Dateien den drei Tabellen zu', () => {
    expect(scriptFileOf('a/Klassen/Kompakt1/fn_Klasse_Kompakt1_Gefreiter.sqf')).toEqual({ kind: 'weapons', klasse: 'Kompakt1', stage: 1 })
    expect(scriptFileOf('a\\Klassen\\Items\\fn_Klasse_Items_Assault_Medic.sqf')).toEqual({ kind: 'items', klasse: 'Items_Assault_Medic' })
    expect(scriptFileOf('a/Klassen/attire/fn_Klasse_Attire_DMR.sqf')).toEqual({ kind: 'items', klasse: 'Attire_DMR' })
    expect(scriptFileOf('a/Klassen/Items/fn_Klasse_Items_0Vorlage.sqf')).toEqual({ kind: 'skip', why: 'Vorlage' })
    expect(scriptFileOf('a/Klassen/MG/fn_Klasse_DMR_None.sqf')?.kind).toBe('skip')
    expect(scriptFileOf('a/Content/Grenades.hpp')).toEqual({ kind: 'content', typ: 'Grenades' })
    expect(scriptFileOf('a/fn_Arsenal_MB_Alpha.sqf')).toEqual({ kind: 'arsenal', name: 'MB_Alpha' })
    expect(scriptFileOf('a/Klassen/fn_Arsenal_Klasse_San.sqf')).toBeNull()
    expect(scriptFileOf('a/README.md')).toBeNull()
    expect(isScriptImportFile('a/Klassen/Items/fn_Klasse_Items_0Vorlage.sqf')).toBe(true)
  })

  it('liest Einträge mit Kommentar aus derselben Zeile', () => {
    expect(sqfEntries('[\n "a", "b" // Text\n "c"\n]', { firstArray: true })).toEqual([{ value: 'a', note: 'Text' }, { value: 'b', note: 'Text' }, { value: 'c', note: null }])
    expect(sqfEntries('["a"] ; ["b"]', { firstArray: true })).toEqual([{ value: 'a', note: null }])
    expect(sqfEntries('"a", //"b"\n"c" /* "d" */', { firstArray: false })).toEqual([{ value: 'a', note: null }, { value: 'c', note: null }])
    expect(sqfEntries('"say ""hi"""', { firstArray: false })).toEqual([{ value: 'say "hi"', note: null }])
    expect(sqfEntries('kein Array', { firstArray: true })).toBeNull()
  })

  it('findet eingebundene Content-Dateien, nicht auskommentierte', () => {
    expect(contentIncludes('#include "Content\\Ammo.hpp",\n// #include "Content\\NVG.hpp"\n#include "Content/Grenades.hpp"\n#include "Content\\ammo.hpp"\n#include "other.hpp"')).toEqual(['Ammo', 'Grenades'])
  })

  it('wertet die Dateien aus', () => {
    const res = parseScriptFiles(files)
    expect(res.weapons.map(r => [r.group, r.name, r.stage, r.note])).toEqual([
      ['Keine', 'pistol_a', 1, null],
      ['Standard', 'RIFLE_A', 6, null],
      ['Standard', 'rifle_c', 6, null],
      ['Standard', 'rifle_a', 0, 'Grundgewehre'],
      ['Standard', 'rifle_b', 0, 'Grundgewehre'],
    ])
    expect(res.items.map(r => [r.group, r.name, r.note])).toEqual([['Attire_DMR', 'ghillie_a', null], ['Attire_DMR', 'ghillie_a', null], ['Items_San', 'band_a', 'Armbinde'], ['Items_San', 'band_b', 'Armbinde']])
    expect(res.arsenals.map(a => [a.name, a.types]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))).toEqual([['Basis', ['Ammo', 'Grenades']], ['Basis_Compiled', ['Grenades', 'Ammo']], ['MB_Alpha', ['Ammo', 'LimitedItems']]])
    expect(res.invalid).toEqual([{ file: `${F}/Content/Grenades.hpp`, value: 'bad name' }])
    expect(res.skipped.map(s => s.why).sort()).toEqual(['Rang „Feldmarschall“ unbekannt', 'Vorlage'])
  })

  it('erkennt Varianten mit denselben Typen', () => {
    expect(scriptArsenals(parseScriptFiles(files).arsenals).map(a => [a.name, a.sameAs])).toEqual([['Basis', null], ['Basis_Compiled', 'Basis'], ['MB_Alpha', null]])
  })

  it('plant die drei Tabellen', () => {
    const plan = planScriptImport(parseScriptFiles(files))
    expect(plan.weapons.rows).toEqual([
      { group: 'Keine', name: 'pistol_a', beschreibung: null, stufe: 1 },
      { group: 'Standard', name: 'rifle_a', beschreibung: 'Grundgewehre', stufe: 0 },
      { group: 'Standard', name: 'rifle_b', beschreibung: 'Grundgewehre', stufe: 0 },
      { group: 'Standard', name: 'rifle_c', beschreibung: null, stufe: 6 },
    ])
    expect(plan.weapons.merged).toEqual([{ group: 'Standard', name: 'rifle_a', stages: [0, 6] }])
    expect(plan.weapons.groups).toEqual([{ group: 'Keine', found: 1, rows: 1 }, { group: 'Standard', found: 4, rows: 3 }])
    expect(plan.items.rows.map(r => `${r.group}/${r.name}`)).toEqual(['Attire_DMR/ghillie_a', 'Items_San/band_a', 'Items_San/band_b'])
    expect(plan.items.merged).toEqual([{ group: 'Attire_DMR', name: 'ghillie_a' }])
    // Basis_Compiled ist Variante von Basis und standardmäßig nicht gewählt; shared_x steht in zwei Typen
    expect(plan.loadouts.rows).toEqual([
      { group: 'Ammo', name: 'mag_a', beschreibung: 'Magazine', zuordnung: ['Basis', 'MB_Alpha'] },
      { group: 'Ammo', name: 'mag_b', beschreibung: 'Magazine', zuordnung: ['Basis', 'MB_Alpha'] },
      { group: 'Ammo', name: 'shared_x', beschreibung: null, zuordnung: ['Basis', 'MB_Alpha'] },
      { group: 'Grenades', name: 'nade_a', beschreibung: null, zuordnung: ['Basis'] },
      { group: 'LimitedItems', name: 'limited_a', beschreibung: null, zuordnung: ['MB_Alpha'] },
    ])
    expect(plan.loadouts.merged).toEqual([{ name: 'shared_x', typ: 'Ammo', types: ['Ammo', 'LimitedItems'] }])
    expect(plan.loadouts.groups).toEqual([
      { group: 'Ammo', found: 3, rows: 3, arsenals: ['Basis', 'MB_Alpha'] },
      { group: 'Grenades', found: 1, rows: 1, arsenals: ['Basis'] },
      { group: 'LimitedItems', found: 2, rows: 1, arsenals: ['MB_Alpha'] },
    ])
    expect(plan.loadouts.unassigned).toBe(0)
  })

  it('nimmt nur gewählte Arsenale in die Zuordnung', () => {
    const plan = planScriptImport(parseScriptFiles(files), ['MB_Alpha', 'Basis_Compiled'])
    expect(plan.loadouts.rows.find(r => r.name === 'nade_a')?.zuordnung).toEqual(['Basis_Compiled'])
    expect(plan.loadouts.rows.find(r => r.name === 'limited_a')?.zuordnung).toEqual(['MB_Alpha'])
    const none = planScriptImport(parseScriptFiles(files), [])
    expect(none.loadouts.unassigned).toBe(5)
    // ohne gewählte Arsenale entscheidet bei mehreren Typen das Alphabet
    expect(none.loadouts.merged[0]!.typ).toBe('Ammo')
  })
})

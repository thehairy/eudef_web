import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  buildPreset, clearModsetGroup, coreFromPreset, modsetIssues, type ModsetContent, nextModsetVersion, normalizeModsetContent, normalizeSelection, parsePreset,
  featuredMods, presetFileVersion, presetHtml, selectedWarnings, semverPlan, toggleModsetOption, workshopSummary,
} from '../src/modset.ts'
import { missionStats, rankDays, rankDaysText } from '../src/rank-times.ts'

/* Erfundenes Modset: Namen und IDs sind Platzhalter. */
const base = (): ModsetContent => ({
  version: 'v1.2.3',
  coreName: '0 Test Core',
  additionalName: '0 Test Additional',
  core: [{ name: 'Kern A', workshopId: '200' }, { name: 'Kern B', workshopId: '300' }],
  dlcs: [
    { name: 'DLC Eins', appId: '9000', compatId: '100', compatName: 'Compat Eins' },
    { name: 'DLC Zwei', appId: '9001', compatId: '101', compatName: '' },
  ],
  groups: [
    { name: 'Komfort', exactlyOne: false, options: [
      { name: 'Option X', workshopId: '400', description: 'Info', warning: '', defaultOn: false, deps: [{ name: 'Abh. Y', workshopId: '500' }, { name: 'Kern A doppelt', workshopId: '200' }] },
      { name: 'Ohne ID', workshopId: '', description: '', warning: '', defaultOn: false, deps: [] },
    ] },
    { name: 'Inventar', exactlyOne: true, options: [
      { name: 'Inv 1', workshopId: '600', description: '', warning: '', defaultOn: false, deps: [] },
      { name: 'Inv 2', workshopId: '601', description: '', warning: '', defaultOn: false, deps: [] },
    ] },
  ],
})

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')

describe('Modset-Preset (LX-06 bis LX-09)', () => {
  it('lädt Compat-Daten nicht gekaufter DLCs ganz oben, gekaufte DLCs stehen in der DLC-Liste am Ende', () => {
    const p = buildPreset(base(), { ownedDlcs: ['9001'], options: [] })
    expect(p.mods.map(m => m.workshopId)).toEqual(['100', '200', '300'])
    expect(p.mods[0]).toMatchObject({ name: 'Compat Eins', compatFor: 'DLC Eins' })
    expect(p.dlcs).toEqual([{ name: 'DLC Zwei', appId: '9001' }])
    expect(p.compat).toBe(1)
  })

  it('ohne Compat-Namen heißt der Eintrag „<DLC> - Compatibility Data“', () => {
    const p = buildPreset(base(), { ownedDlcs: ['9000'], options: [] })
    expect(p.mods[0]).toMatchObject({ name: 'DLC Zwei - Compatibility Data', workshopId: '101' })
  })

  it('nimmt optionale Mods samt Abhängigkeiten nach den Kern-Mods auf', () => {
    const p = buildPreset(base(), { ownedDlcs: ['9000', '9001'], options: ['400'] })
    expect(p.mods.map(m => m.workshopId)).toEqual(['200', '300', '400', '500'])
    expect(p.mods[3]).toMatchObject({ dependencyOf: 'Option X' })
    expect(p.optional).toBe(1)
    expect(p.dependencies).toBe(1)
  })

  it('führt doppelte Workshop-IDs nur einmal (die erste gewinnt)', () => {
    const p = buildPreset(base(), { ownedDlcs: [], options: ['400'] })
    expect(p.mods.filter(m => m.workshopId === '200')).toHaveLength(1)
    expect(p.mods.find(m => m.workshopId === '200')?.name).toBe('Kern A')
  })

  it('heißt mit optionalen Mods „Additional“, sonst „Core“', () => {
    expect(buildPreset(base(), { ownedDlcs: [], options: [] }).name).toBe('0 Test Core v1.2.3')
    const p = buildPreset(base(), { ownedDlcs: [], options: ['601'] })
    expect(p.name).toBe('0 Test Additional v1.2.3')
    expect(p.fileName).toBe('Arma 3 Preset 0 Test Additional v1.2.3.html')
  })

  it('nimmt bei „genau eine“ nur eine Option der Gruppe; Optionen ohne Workshop-ID sind gesperrt (LX-07, LX-12)', () => {
    const sel = normalizeSelection(base(), { ownedDlcs: ['9000', 'fremd'], options: ['600', '601', '', 'fremd'] })
    expect(sel).toEqual({ ownedDlcs: ['9000'], options: ['600'], off: [] })
    expect(buildPreset(base(), { ownedDlcs: [], options: ['600', '601'] }).mods.map(m => m.workshopId)).toContain('600')
    expect(buildPreset(base(), { ownedDlcs: [], options: ['600', '601'] }).mods.map(m => m.workshopId)).not.toContain('601')
  })

  it('erzeugt die Datei zeichengleich zum Launcher-Export (Referenz aus der Demo)', () => {
    const mods = [['Compat & <Test>', '100'], ['Kern A', '200'], ['Kern "B"', '300'], ['Option X', '400'], ['Abh. Y', '500']].map(([name, workshopId]) => ({ name: name!, workshopId: workshopId! }))
    expect(presetHtml('0 Test Additional v1.2.3', mods, [{ name: 'Gekauftes DLC', appId: '9000' }])).toBe(fixture('preset-additional.html'))
    expect(presetHtml('0 Test Core v1.2.3', [{ name: 'Kern A', workshopId: '200' }], [])).toBe(fixture('preset-core.html'))
  })
})

describe('Standard-Mods und Warnungen', () => {
  const withDefaults = () => {
    const m = base()
    m.groups[0]!.options[0]!.defaultOn = true
    m.groups[0]!.options[0]!.warning = 'Nur für den Missionsbau.'
    m.groups[1]!.options[1]!.defaultOn = true
    return m
  }

  it('Standard-Mods sind ohne gespeicherte Auswahl aktiv, bei „genau eine“ als Vorauswahl', () => {
    const m = withDefaults()
    expect(normalizeSelection(m, { ownedDlcs: [], options: [] }).options).toEqual(['400', '601'])
    expect(buildPreset(m, { ownedDlcs: [], options: [] }).name).toBe('0 Test Additional v1.2.3')
  })

  it('abwählen merkt sich die Standard-Mod in `off`, erneutes Anwählen nimmt sie wieder auf', () => {
    const m = withDefaults()
    const off = toggleModsetOption(m, { ownedDlcs: [], options: [] }, 0, '400')
    expect(off.off).toEqual(['400'])
    expect(normalizeSelection(m, off).options).toEqual(['601'])
    const on = toggleModsetOption(m, off, 0, '400')
    expect(normalizeSelection(m, on).options).toEqual(['400', '601'])
    expect(on.off).toEqual([])
  })

  it('bei „genau eine“ ersetzt eine Wahl den Standard, „Ohne“ wählt auch den Standard ab', () => {
    const m = withDefaults()
    const picked = toggleModsetOption(m, { ownedDlcs: [], options: [] }, 1, '600')
    expect(normalizeSelection(m, picked).options).toEqual(['400', '600'])
    const none = clearModsetGroup(m, picked, 1)
    expect(normalizeSelection(m, none).options).toEqual(['400'])
    const back = toggleModsetOption(m, none, 1, '601')
    expect(normalizeSelection(m, back).options).toEqual(['400', '601'])
  })

  it('ein später gesetzter Standard wirkt auch auf eine schon gespeicherte Auswahl', () => {
    const saved = { ownedDlcs: ['9000'], options: [] }
    expect(normalizeSelection(base(), saved).options).toEqual([])
    expect(normalizeSelection(withDefaults(), saved).options).toEqual(['400', '601'])
  })

  it('meldet gewählte Mods mit Warnung, abgewählte nicht', () => {
    const m = withDefaults()
    expect(selectedWarnings(m, { ownedDlcs: [], options: [] })).toEqual([{ name: 'Option X', warning: 'Nur für den Missionsbau.' }])
    expect(selectedWarnings(m, { ownedDlcs: [], options: [], off: ['400'] })).toEqual([])
  })

  it('liest ältere Archiv-Stände ohne Warnung/Standard', () => {
    const old = normalizeModsetContent({ version: 'v1.0.0', coreName: 'C', additionalName: 'A', core: [], dlcs: [], groups: [{ name: 'G', exactlyOne: false, options: [{ name: 'O', workshopId: '1', description: 'D' }] }] })
    expect(old.groups[0]!.options[0]).toEqual({ name: 'O', workshopId: '1', description: 'D', warning: '', defaultOn: false, featured: false, deps: [] })
  })
})

describe('Vorgestellte Mods für die Landingpage', () => {
  it('nimmt markierte Kern-Mods, dann markierte optionale, je ID einmal', () => {
    const m = base()
    m.core[1]!.featured = true
    m.groups[1]!.options[0]!.featured = true
    m.groups[0]!.options[1]!.featured = true // ohne Workshop-ID: fällt weg
    expect(featuredMods(m)).toEqual([{ name: 'Kern B', workshopId: '300' }, { name: 'Inv 1', workshopId: '600' }])
  })

  it('übernimmt die Markierung beim Einlesen eines Launcher-Presets', () => {
    const m = { ...base(), core: [{ name: 'Kern A', workshopId: '200', featured: true }] }
    const r = coreFromPreset(m, presetHtml('X v1', [{ name: 'Kern A', workshopId: '200' }, { name: 'Neu', workshopId: '700' }], []))
    expect(r.core).toEqual([{ name: 'Kern A', workshopId: '200', featured: true }, { name: 'Neu', workshopId: '700' }])
  })

  it('macht aus Steam-BBCode kurzen Fließtext ohne Bilder und Links', () => {
    const text = '[h1]Titel[/h1]\n[img]https://example.invalid/a.png[/img]Ein [b]fetter[/b] Satz mit [url=https://example.invalid]Link[/url].\n[list][*]Eins[*]Zwei[/list] https://example.invalid/x'
    expect(workshopSummary(text)).toBe('Ein fetter Satz mit Link. · Eins · Zwei')
    const long = workshopSummary('Wort '.repeat(100), 40)
    expect(long.endsWith(' …')).toBe(true)
    expect(long.length).toBeLessThanOrEqual(42)
  })
})

describe('Launcher-Preset einlesen (LX-11)', () => {
  it('liest Name und Workshop-ID in Dateireihenfolge, Entities werden aufgelöst', () => {
    expect(parsePreset(fixture('preset-additional.html'))).toEqual([
      { name: 'Compat & <Test>', workshopId: '100' }, { name: 'Kern A', workshopId: '200' }, { name: 'Kern "B"', workshopId: '300' },
      { name: 'Option X', workshopId: '400' }, { name: 'Abh. Y', workshopId: '500' },
    ])
    expect(parsePreset('kein Preset')).toEqual([])
  })

  it('maskiert Anführungszeichen im Preset-Namen und liest die Version auch dann', () => {
    const html = presetHtml('Test "Kern" v2.1', [{ name: 'Kern A', workshopId: '200' }], [])
    expect(html).toContain('content="Test &quot;Kern&quot; v2.1"')
    expect(presetFileVersion(html)).toBe('v2.1')
    expect(presetFileVersion('<meta name="arma:PresetName" content="ohne Version" />')).toBeNull()
  })

  it('übernimmt nur Kern-Mods: Compat-Daten und optionale Mods werden erkannt und ausgelassen', () => {
    const r = coreFromPreset(base(), fixture('preset-additional.html'))
    expect(r.core.map(c => c.workshopId)).toEqual(['200', '300', '500'])
    expect(r.skipped).toBe(2)
    expect(r.fileVersion).toBe('v1.2.3')
  })
})

describe('Modset-Version nach SemVer (LX-13)', () => {
  it('entfernt → Major', () => {
    const next = { ...base(), core: [base().core[0]!] }
    expect(semverPlan(base(), next)).toEqual({ kind: 'major', next: 'v2.0.0', why: '1 entfernt', ok: true })
  })
  it('neu → Minor', () => {
    const next = { ...base(), core: [...base().core, { name: 'Neu', workshopId: '700' }] }
    expect(semverPlan(base(), next)).toMatchObject({ kind: 'minor', next: 'v1.3.0', why: '1 neu' })
  })
  it('umbenannt oder umsortiert → Hotfix', () => {
    const renamed = { ...base(), core: [{ name: 'Kern A neu', workshopId: '200' }, base().core[1]!] }
    expect(semverPlan(base(), renamed)).toMatchObject({ kind: 'patch', next: 'v1.2.4', why: '1 umbenannt' })
    const moved = { ...base(), core: [...base().core].reverse() }
    expect(semverPlan(base(), moved)).toMatchObject({ kind: 'patch', next: 'v1.2.4', why: 'Reihenfolge geändert' })
  })
  it('DLC-Kompatibilität zählt, optionale Mods nicht', () => {
    const noCompat = { ...base(), dlcs: [base().dlcs[0]!] }
    expect(semverPlan(base(), noCompat).kind).toBe('major')
    const opts = { ...base(), groups: [] }
    expect(semverPlan(base(), opts)).toMatchObject({ kind: '', next: 'v1.2.3' })
  })
  it('von Hand gesetzte Version hat Vorrang; ohne SemVer muss sie von Hand gesetzt werden', () => {
    const next = { ...base(), version: 'v5.0.0', core: [base().core[0]!] }
    expect(nextModsetVersion(base(), next)).toMatchObject({ version: 'v5.0.0', manual: true })
    const odd = { ...base(), version: 'Stand Mai' }
    expect(nextModsetVersion(odd, { ...odd, core: [] })).toBeNull()
    expect(nextModsetVersion(odd, { ...odd })).toMatchObject({ version: 'Stand Mai', manual: false })
  })
})

describe('Modset prüfen', () => {
  it('verlangt Name und Ziffern-ID; Optionen ohne ID sind erlaubt', () => {
    expect(modsetIssues(base())).toEqual([])
    const bad = base()
    bad.core.push({ name: 'Ohne Ziffern', workshopId: 'abc' })
    bad.dlcs.push({ name: '', appId: '1', compatId: '', compatName: '' })
    bad.groups[0]!.options[0]!.deps.push({ name: 'Abh', workshopId: '' })
    expect(modsetIssues(bad)).toEqual(['Kern-Mod „Ohne Ziffern“', 'DLC „?“', 'Abhängigkeit „Abh“ von Option X'])
  })
})

describe('Beförderungszeiten aus der Ø Missionsdauer (LX-05)', () => {
  const ops = [
    { type: 'main_event' as const, durationHours: 3, offDutyCounted: false },
    { type: 'main_event' as const, durationHours: 4, offDutyCounted: false },
    { type: 'off_duty' as const, durationHours: 2, offDutyCounted: true },
    { type: 'off_duty' as const, durationHours: 9, offDutyCounted: false },
    { type: 'drill' as const, durationHours: 9, offDutyCounted: false },
    { type: 'main_event' as const, durationHours: null, offDutyCounted: false },
  ]
  it('mittelt Hauptevents und gewertete Offduties mit Dauer', () => {
    expect(missionStats(ops)).toEqual({ avg: 3, n: 3, mainEvents: 2, countedOffDuties: 1 })
    expect(missionStats([]).avg).toBe(0)
  })
  it('Regulär = +KI ÷ Ø × 7, Mindestens = Regulär × Faktor; feste Tage ersetzen die Formel', () => {
    expect(rankDays({ kiHours: 30, minTimeFactor: 0.5, fixedMinDays: null, fixedRegularDays: null }, 3)).toEqual({ min: 35, reg: 70, fixed: false })
    expect(rankDays({ kiHours: 30, minTimeFactor: 0.5, fixedMinDays: 10, fixedRegularDays: null }, 3)).toEqual({ min: 10, reg: 70, fixed: true })
    expect(rankDays({ kiHours: 30, minTimeFactor: null, fixedMinDays: null, fixedRegularDays: null }, 3)).toBeNull()
    expect(rankDays({ kiHours: 30, minTimeFactor: 1, fixedMinDays: null, fixedRegularDays: null }, 0)).toBeNull()
    expect(rankDaysText({ min: null, reg: 70, fixed: true })).toBe('— / 70')
    expect(rankDaysText(null)).toBe('/')
  })
})

import { describe, expect, it } from 'vitest'
import {
  BRIEFING_BLOCK_MAX, blockSections, sectionNumbers, blocksForViewer, type BlockViewer, blockVisLabel, briefingIssues, briefingTexts, builtinLayout, deriveLegacy, isBlockEmpty, layoutBlocks, layoutSkeleton,
  isVehicleKind, legacyToBlocks, newBlock, normalizeBlocks, normalizeBriefing, normalizeBriefingTemplates, vehicleKindKey, vehicleKindName, cleanVehicleArms, vehicleSeatsLong, vehicleSeatsShort, VEHICLE_ARMS_MAX,
} from '../src/index.ts'

describe('Briefing-Baukasten (WUN-62)', () => {
  it('Bereinigen: unbekannte Typen fallen weg, „nur einmal“ nur der erste, höchstens 40, Kennungen eindeutig', () => {
    const many = Array.from({ length: 50 }, () => ({ t: 'text', id: 'x', d: { label: 'A', text: 'B' } }))
    const b = normalizeBlocks([{ t: 'auftrag', id: 'a1', d: { text: 'eins' } }, { t: 'auftrag', d: { text: 'zwei' } }, { t: 'quatsch' }, ...many])
    expect(b.length).toBe(BRIEFING_BLOCK_MAX)
    expect(b.filter(x => x.t === 'auftrag').map(x => x.d.text)).toEqual(['eins'])
    expect(new Set(b.map(x => x.id)).size).toBe(b.length)
  })

  it('Bereinigen: nur Felder des Typs, Darstellung aus der Liste, Tabelle passt Zellen an die Spalten an', () => {
    const [a, t] = normalizeBlocks([
      { t: 'auftrag', lay: 'gibtsnicht', d: { text: 'X', rows: [{ label: 'nein' }], att: 5 } },
      { t: 'tabelle', d: { cols: ['A', 'B'], cells: [['1', '2', '3'], ['4']] } },
    ])
    expect(a!.lay).toBe('hervor')
    expect(a!.d).toEqual({ label: '', text: 'X' })
    expect(t!.d.cells).toEqual([['1', '2'], ['4', '']])
  })

  it('Einsatzunterstützung (WUN-61): eigene Felder bleiben, Sanität und Versorgung landen in den alten Feldern', () => {
    const blocks = normalizeBlocks([{ t: 'unterstuetzung', d: { rows: [{ label: 'Sanitätsdienst', text: 'CCP Nord' }, { label: 'Artillerie', text: '2× Mörser, Rufzeichen Donner' }, { label: 'Versorgung', text: 'Kiste' }] } }])
    expect(blocks[0]!.d.rows!.map(r => r.label)).toEqual(['Sanitätsdienst', 'Artillerie', 'Versorgung'])
    const l = deriveLegacy(blocks)
    expect(l.sanitaet).toBe('CCP Nord')
    expect(l.versorgung).toBe('Kiste')
  })

  it('Altes Briefing → 5-Punkte-Vorlage ohne Verlust, und zurück dieselben Felder', () => {
    const old = { feind: 'F', zivil: 'Z', gelaende: 'G', auftrag: 'A', absicht: 'Ab', sanitaet: 'S', versorgung: 'V', codes: 'C', phasen: [{ name: 'P1', trigger: 't', text: 'x', mapPhase: 2 }], tasks: { alpha: 'nimmt' } }
    const blocks = legacyToBlocks(old)
    expect(blocks.filter(b => b.t === 'abschnitt').map(b => b.d.title)).toEqual(['Lage', 'Auftrag', 'Durchführung', 'Einsatzunterstützung', 'Führung & Fernmeldewesen'])
    expect(deriveLegacy(blocks)).toEqual(old)
  })

  it('normalizeBriefing: mit Bausteinen überschreiben die abgeleiteten Felder die alten, Karte und Funk bleiben', () => {
    const b = normalizeBriefing({ auftrag: 'alt', feind: 'alt', nets: { cmd: 'CH1' }, blocks: [{ t: 'auftrag', d: { text: 'neu' } }, { t: 'phasen', d: { phases: [{ name: 'Los', trigger: '', text: '' }] } }] })
    expect(b.auftrag).toBe('neu')
    expect(b.feind).toBeUndefined()
    expect(b.phasen).toEqual([{ name: 'Los', trigger: '', text: '' }])
    expect(b.nets).toEqual({ cmd: 'CH1' })
    expect(b.blocks).toHaveLength(2)
    // Ausgeblendete Bausteine zählen nicht
    expect(normalizeBriefing({ blocks: [{ t: 'auftrag', on: false, d: { text: 'weg' } }] }).auftrag).toBeUndefined()
  })

  it('Ohne Bausteine bleibt normalizeBriefing wie bisher', () => {
    const b = normalizeBriefing({ auftrag: 'A', phasen: [] })
    expect(b.blocks).toBeUndefined()
    expect(b.auftrag).toBe('A')
  })

  it('Platzhalter: Texte aller Bausteine zählen', () => {
    const b = normalizeBriefing({ blocks: [{ t: 'funkspruch', d: { from: 'HQ', text: 'Ab [Beginn]' } }, { t: 'tabelle', d: { cols: ['A'], cells: [['[Ziel 1]']] } }] })
    expect(briefingTexts(b)).toEqual(expect.arrayContaining(['Ab [Beginn]', '[Ziel 1]']))
  })

  it('Leer: Live-Bausteine nie, Texte ohne Inhalt schon', () => {
    expect(isBlockEmpty(newBlock('funk'))).toBe(false)
    expect(isBlockEmpty(newBlock('text'))).toBe(true)
    expect(isBlockEmpty(newBlock('ziele'))).toBe(true)
    expect(isBlockEmpty(newBlock('ziele', { goals: [{ kind: 'haupt', text: 'Brücke' }] }))).toBe(false)
  })

  it('Prüfliste: Hauptevent ohne Auftrag ist ein Fehler, sonst nur Hinweise', () => {
    const blocks = builtinLayout('kurz')
    expect(briefingIssues(blocks, { type: 'main_event' }).filter(i => i.level === 'error')).toHaveLength(1)
    expect(briefingIssues(blocks, { type: 'off_duty' }).every(i => i.level === 'warn')).toBe(true)
    const filled = blocks.map(b => (b.t === 'auftrag' ? { ...b, d: { ...b.d, text: 'Zug nimmt X' } } : b))
    expect(briefingIssues(filled, { type: 'main_event' }).filter(i => i.level === 'error')).toHaveLength(0)
  })

  it('Abschnitte: Nummern und Buchstaben, leere Abschnitte fallen in der Ansicht weg', () => {
    const blocks = normalizeBlocks([
      { t: 'abschnitt', d: { title: 'Lage' } }, { t: 'feind', d: { text: 'x' } }, { t: 'zivil', d: { text: 'y' } },
      { t: 'abschnitt', d: { title: 'Leer' } },
      { t: 'abschnitt', d: { title: 'Auftrag' } }, { t: 'auftrag', d: { text: 'z' } },
    ])
    const secs = blockSections(blocks)
    expect(secs.map(s => [s.n, s.head?.d.title, s.items.map(i => i.letter)])).toEqual([[1, 'Lage', ['a)', 'b)']], [2, 'Auftrag', ['a)']]])
    expect(blockSections(blocks, true)).toHaveLength(3)
  })

  it('Abschnitt Ebene 2 (WUN-66): 1. / 1.1 / 1.2 wie in Word, Buchstaben je Überschrift neu, leere Ebene 1 bleibt mit Inhalt darunter', () => {
    const blocks = normalizeBlocks([
      { t: 'abschnitt', d: { title: 'Unter', depth: 2 } },
      { t: 'text', d: { label: 'Vorab', text: 'x' } },
      { t: 'abschnitt', d: { title: 'Lage' } },
      { t: 'abschnitt', d: { title: 'Feindlage', depth: 2 } },
      { t: 'text', d: { label: 'VAREN', text: 'a' } },
      { t: 'text', d: { label: 'HILR', text: 'b' } },
      { t: 'abschnitt', d: { title: 'Leer', depth: 2 } },
      { t: 'abschnitt', d: { title: 'Neutral', depth: 2 } },
      { t: 'text', d: { label: 'CNI', text: 'c' } },
      { t: 'abschnitt', d: { title: 'Auftrag', depth: 7 } },
      { t: 'auftrag', d: { text: 'Los' } },
    ])
    expect(blocks.at(-2)!.d.depth).toBeUndefined()
    const secs = blockSections(blocks)
    expect(secs.map(s => [s.num, s.lvl, s.head?.d.title, s.items.map(i => i.letter)])).toEqual([
      ['1.', 1, 'Unter', ['a)']],
      ['2.', 1, 'Lage', []],
      ['2.1', 2, 'Feindlage', ['a)', 'b)']],
      ['2.2', 2, 'Neutral', ['a)']],
      ['3.', 1, 'Auftrag', ['a)']],
    ])
    expect(sectionNumbers(blocks).get(blocks[6]!.id)?.num).toBe('2.2')
  })

  it('Aufbau-Vorlagen: ohne Texte gespeichert, Feldnamen bleiben; Vorlagen in den Briefing-Vorlagen', () => {
    const blocks = normalizeBlocks([{ t: 'unterstuetzung', d: { rows: [{ label: 'Artillerie', text: 'geheim' }] } }, { t: 'auftrag', d: { text: 'geheim' } }])
    const sk = layoutSkeleton(blocks)
    expect(JSON.stringify(sk)).not.toContain('geheim')
    expect(sk[0]!.d.rows).toEqual([{ label: 'Artillerie', text: '' }])
    const t = normalizeBriefingTemplates({ blocks: [], phases: [], layouts: [{ name: 'Konvoi', blocks }, { name: '', blocks }], layoutDefaults: { off_duty: 'global:Konvoi', drill: 'kaputt' } })
    expect(t.layouts?.map(l => l.name)).toEqual(['Konvoi'])
    expect(t.layoutDefaults).toEqual({ off_duty: 'global:Konvoi' })
    const inst = layoutBlocks('global:Konvoi', { global: t.layouts!, own: [] })
    expect(inst.map(b => b.t)).toEqual(['unterstuetzung', 'auftrag'])
    expect(inst[0]!.id).not.toBe(blocks[0]!.id)
    expect(layoutBlocks('own:gibtsnicht', { global: [], own: [] }).some(b => b.t === 'auftrag')).toBe(true)
  })
})

describe('Fahrzeuge im Briefing (WUN-59)', () => {
  it('Fahrzeugarten: Schlüssel aus dem Namen, Name aus der gepflegten Liste, sonst eingebaut oder Schlüssel', () => {
    expect(vehicleKindKey('Schwerer Transporter')).toBe('schwerer-transpo')
    expect(vehicleKindKey('Überwachung (UAV)')).toBe('ueberwachung-uav')
    expect(vehicleKindKey('!!!')).toBe('art')
    expect(isVehicleKind('raupe-2')).toBe(true)
    expect(isVehicleKind('Raupe')).toBe(false)
    expect(vehicleKindName('heli', [{ key: 'heli', name: 'Drehflügler' }])).toBe('Drehflügler')
    expect(vehicleKindName('heli')).toBe('Hubschrauber')
    expect(vehicleKindName('raupe')).toBe('raupe')
  })

  it('Katalog oder Freitext, Anzahl 1–99, ungültige Art wird Radfahrzeug, eigene Arten bleiben, leere Zeilen fallen weg', () => {
    const [b] = normalizeBlocks([{ t: 'fahrzeuge', d: { vehicles: [
      { vid: 3, count: 4, assign: 'lima' },
      { vid: null, name: 'Erbeuteter Ural', kind: 'Quatsch!', count: 500 },
      { vid: null, name: 'Kran', kind: 'raupe-2' },
      { vid: null, name: '  ' },
    ] } }])
    expect(b!.d.vehicles).toEqual([
      { vid: 3, name: '', kind: 'rad', count: 4, assign: 'lima', note: '' },
      { vid: null, name: 'Erbeuteter Ural', kind: 'rad', count: 99, assign: 'pool', note: '' },
      { vid: null, name: 'Kran', kind: 'raupe-2', count: 1, assign: 'pool', note: '' },
    ])
    expect(isBlockEmpty(b!)).toBe(false)
  })

  it('Hinweis bei fehlendem Pflicht-DLC und gelöschtem Katalog-Fahrzeug', () => {
    const blocks = normalizeBlocks([{ t: 'fahrzeuge', d: { vehicles: [{ vid: 1 }, { vid: 2 }, { vid: 9 }] } }])
    const issues = briefingIssues(blocks, { vehicles: [{ id: 1, name: 'Wolf', dlc: null }, { id: 2, name: 'Marder', dlc: 'Global Mobilization' }], missionDlcs: [] })
    expect(issues.map(i => i.text)).toEqual(['Marder braucht DLC „Global Mobilization“, die Mission hat ihn nicht als Pflicht-DLC.', 'Ein Fahrzeug gibt es im Katalog nicht mehr.'])
    expect(issues.every(i => i.level === 'warn')).toBe(true)
  })
})

describe('Sichtbarkeit je Baustein (WUN-62)', () => {
  const ups = [new Date('2026-12-20T17:00:00Z'), new Date('2026-12-20T18:00:00Z')]
  const startsAt = new Date('2026-12-20T18:30:00Z')
  const base: BlockViewer = { guest: false, all: false, participant: false, lead: false, team: null, allTeams: false, now: new Date('2026-12-20T12:00:00Z'), ups, startsAt }
  const blocks = normalizeBlocks([
    { t: 'abschnitt', id: 's1', d: { title: 'Lage' } },
    { t: 'feind', id: 'f', d: { text: 'Feind' } },
    { t: 'abschnitt', id: 's2', d: { title: 'Geheim' } },
    { t: 'codes', id: 'c', vis: { who: 'fuehrung' }, d: { text: 'Codewort' } },
    { t: 'text', id: 't', vis: { teams: ['lima'], from: 'up1' }, d: { label: 'Lima', text: 'Nur Lima' } },
    { t: 'abschnitt', id: 's3', d: { title: 'Allgemein' } },
    { t: 'text', id: 'g', vis: { gast: true }, d: { label: 'Für Gäste', text: 'Willkommen' } },
    { t: 'funk', id: 'r', vis: { gast: true } },
  ])
  const ids = (w: BlockViewer) => blocksForViewer(blocks, w).blocks.map(b => b.id)

  it('Vorgabe wird nicht gespeichert, Gäste nie bei Live-Bausteinen', () => {
    expect(blocks.find(b => b.id === 'f')!.vis).toBeUndefined()
    expect(blocks.find(b => b.id === 'r')!.vis).toBeUndefined()
    expect(blockVisLabel(blocks.find(b => b.id === 't')!, k => k.toUpperCase())).toBe('Ab 1st UP · LIMA')
  })

  it('Mitglied ohne Rolle vor dem UP sieht keine Führungs- und Teambausteine, leerer Abschnitt fällt weg', () => {
    const r = blocksForViewer(blocks, base)
    expect(r.blocks.map(b => b.id)).toEqual(['s1', 'f', 's3', 'g', 'r'])
    expect(r.withheld).toEqual(['codes', 'text'])
  })

  it('Team Lima ab 1st UP, Führung sieht Codes, Leitung alles', () => {
    expect(ids({ ...base, team: 'lima' })).not.toContain('t')
    expect(ids({ ...base, team: 'lima', now: ups[0]! })).toContain('t')
    expect(ids({ ...base, team: 'kilo', now: ups[0]! })).not.toContain('t')
    expect(ids({ ...base, lead: true })).toContain('c')
    expect(ids({ ...base, all: true })).toEqual(blocks.map(b => b.id))
  })

  it('Gäste: Feindlage (Vorgabe) und freigegebener Text, keine Live-Bausteine', () => {
    expect(ids({ ...base, guest: true })).toEqual(['s1', 'f', 's3', 'g'])
  })
})

describe('Baustein „Weiterführendes“ (WUN-60)', () => {
  it('Links bleiben zum Prüfen stehen, verbotene sperren das Speichern, gültige werden zum Further Reading', () => {
    const blocks = normalizeBlocks([{ t: 'lesen', d: { links: [
      { title: 'Lagebild', url: 'https://cloud.eudef.eu/s/abc' },
      { title: 'Fremd', url: 'https://example.org/x' },
      { title: '', url: '' },
    ], atts: [5, 5, 7] } }])
    expect(blocks[0]!.d.links).toHaveLength(2)
    expect(blocks[0]!.d.atts).toEqual([5, 7])
    const errors = briefingIssues(blocks).filter(i => i.level === 'error')
    expect(errors.map(e => e.text)).toEqual(['„Weiterführendes“, Link 2: Nur Links auf cloud.eudef.eu oder *.google.com.'])
    const b = normalizeBriefing({ reading: [{ title: 'Alt', url: 'https://docs.google.com/a' }], blocks })
    expect(b.reading).toEqual([{ title: 'Lagebild', url: 'https://cloud.eudef.eu/s/abc' }])
  })

  it('Ohne Baustein bleibt Further Reading, alte Briefings bekommen den Baustein, nie für Gäste', () => {
    expect(normalizeBriefing({ reading: [{ title: 'Alt', url: 'https://docs.google.com/a' }], blocks: [] }).reading).toHaveLength(1)
    const conv = legacyToBlocks({ auftrag: 'X', reading: [{ title: 'Alt', url: 'https://docs.google.com/a' }] })
    expect(conv.at(-1)!.t).toBe('lesen')
    expect(normalizeBlocks([{ t: 'lesen', vis: { gast: true } }])[0]!.vis).toBeUndefined()
  })
})

describe('Fahrzeuge: Besatzung, Passagiere, Bewaffnung', () => {
  it('putzt die Bewaffnungsliste', () => {
    expect(cleanVehicleArms(['GMW ', ' MG3', '  2×  MG3 (Tür) ', '–', '-', '', 'mg3', 7])).toEqual(['GMW', 'MG3', '2× MG3 (Tür)'])
    expect(cleanVehicleArms('MG3')).toEqual([])
    expect(cleanVehicleArms(Array.from({ length: 30 }, (_, i) => `W${i}`))).toHaveLength(VEHICLE_ARMS_MAX)
    expect(cleanVehicleArms(['x'.repeat(200)])[0]).toHaveLength(80)
  })
  it('zeigt Sitze kurz und lang', () => {
    expect(vehicleSeatsShort({ crew: 3, passengers: 8 })).toBe('3+8 Sitze')
    expect(vehicleSeatsLong({ crew: 3, passengers: 8 })).toBe('3 Besatzung + 8 Passagiere')
    expect(vehicleSeatsShort({ crew: null, passengers: 5 })).toBe('?+5 Sitze')
    expect(vehicleSeatsLong({ crew: null, passengers: 5 })).toBe('5 Passagiere')
    expect(vehicleSeatsShort({ crew: 0, passengers: 0 })).toBe('unbemannt')
    expect(vehicleSeatsShort({ crew: null, passengers: null })).toBe('')
  })
})

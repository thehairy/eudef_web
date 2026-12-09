import { describe, expect, it } from 'vitest'
import {
  addLongrangeNet, checkRadio, formatRadioValue, type GroupDef, normalizeListRadio, parseBlockChannel, parseMhz, radioConflicts, radioPlaceholders, radioPlan, type RadioDevice,
  acreRadioDefaults, initialRadioValue, parsePresetValue, reportsToOf, slotRadioCard, slotRadioRole, stepRadioValue, suggestRadio,
} from '../src/index.ts'

const dev = (id: number, name: string, extra: Partial<RadioDevice> = {}): RadioDevice => ({
  id, name, isDefault: false, reach: 'kurz', tuning: 'mhz', bandMin: null, bandMax: null, recMin: null, recMax: null, blocks: null, channels: null, stepKhz: null, channelLabel: null, freeLabel: null, ...extra,
})
const SR = dev(1, 'PRC-152', { isDefault: true, bandMin: 200, bandMax: 249, recMin: 210, recMax: 240 })
const LR = dev(2, 'PRC-117F', { isDefault: true, reach: 'lang', bandMin: 300, bandMax: 340, recMin: 305, recMax: 320 })
const CH = dev(3, 'PRC-343', { tuning: 'kanal', blocks: 16, channels: 16 })
const DEVICES = [SR, LR, CH]

const slot = (squadKey = '') => ({ roleId: 1, areaId: 1, condition: null, squadKey, fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [] })
const group = (key: string, name: string, kind: GroupDef['kind'], slots: string[], squads: string[] = []): GroupDef => ({
  key, name, kind, side: 'BLUFOR', mode: 'on', isOpen: false, note: '',
  squads: squads.map(k => ({ key: k, name: `Team ${k}`, note: '' })), slots: slots.map(slot),
})
const GROUPS = [
  group('zeus', 'Zeus', 'fuehrung', ['']),
  group('fox', 'Foxtrott · Zugführung', 'fuehrung', ['L', 'L']),
  group('alpha', 'Alpha', 'gruppe', ['L', '1', '1', '2', '2'], ['1', '2']),
  group('bravo', 'Bravo', 'gruppe', ['L', '1', '2'], ['1', '2']),
  group('sierra', 'Sierra · Sanität', 'unterstuetzung', ['', '']),
]

describe('Funkplan: Werte und Bänder', () => {
  it('zeigt MHz und Block/Kanal lesbar an und zählt mit ± weiter', () => {
    expect(formatRadioValue(SR, '211')).toBe('211.0000 MHz')
    expect(formatRadioValue(SR, '211,125')).toBe('211.1250 MHz')
    // Funkgeräte mit vier Nachkommastellen: nichts runden oder abschneiden
    expect(formatRadioValue(SR, '220.3333')).toBe('220.3333 MHz')
    expect(formatRadioValue(SR, '220.6667')).toBe('220.6667 MHz')
    expect(formatRadioValue(SR, '220.12345')).toBe('220.12345 MHz')
    expect(stepRadioValue(SR, '220.3333', 1)).toBe('220.4333')
    expect(stepRadioValue(SR, '220.3333', -1)).toBe('220.2333')
    expect(radioConflicts([
      { key: 'a', kind: 'team', groupKey: 'a', name: 'A', call: 'A', radioId: 1, device: 'PRC', value: '220.3333', display: '', check: { level: 'none', text: '' }, members: [] },
      { key: 'b', kind: 'team', groupKey: 'b', name: 'B', call: 'B', radioId: 1, device: 'PRC', value: '220.3334', display: '', check: { level: 'none', text: '' }, members: [] },
    ])).toEqual([])
    expect(formatRadioValue(CH, '2/5')).toBe('Block 2 · Kanal 5')
    expect(stepRadioValue(SR, '211.9', 1)).toBe('212.0000')
    expect(stepRadioValue(CH, '2/16', 1)).toBe('3/1')
    expect(stepRadioValue(CH, '3/1', -1)).toBe('2/16')
  })

  it('warnt gelb außerhalb der Empfehlung, rot außerhalb des Bands, sperrt aber nichts', () => {
    expect(checkRadio(SR, '211.0').level).toBe('ok')
    expect(checkRadio(SR, '245').level).toBe('warn')
    expect(checkRadio(SR, '120').level).toBe('error')
    expect(checkRadio(SR, 'abc').level).toBe('error')
    expect(checkRadio(CH, '17/1').level).toBe('error')
    expect(checkRadio(dev(9, 'Ohne Band'), '999').level).toBe('ok')
    expect(checkRadio(SR, '').level).toBe('none')
  })
})

describe('Funkplan: Vorschlag, Netze, Funkzettel', () => {
  const { groups, list } = suggestRadio(GROUPS, { nets: [] }, DEVICES)
  const plan = radioPlan(groups, list, DEVICES)

  it('schlägt ein Führungsnetz und ein sauberes Schema vor', () => {
    expect(list.nets).toEqual([{ key: 'fuehrung', name: 'Führungsnetz', call: 'Hotel', radioId: 2, value: '305.0000' }])
    const byKey = Object.fromEntries(plan.map(n => [n.key, n.value]))
    expect(byKey).toMatchObject({ 'team:fox': '210.0000', 'team:alpha': '211.0000', 'squad:alpha:1': '211.1000', 'squad:alpha:2': '211.2000', 'team:bravo': '212.0000', 'team:sierra': '225.0000' })
    expect(plan.find(n => n.key === 'team:zeus')).toBeUndefined()
    expect(plan[0]!.members).toEqual(['Hotel', 'Foxtrott', 'Alpha', 'Bravo', 'Sierra'])
    expect(radioConflicts(plan)).toEqual([])
  })

  it('meldet doppelte Frequenzen auf demselben Gerät', () => {
    const clash = groups.map(g => (g.key === 'bravo' ? { ...g, squads: g.squads.map(q => ({ ...q, radio: { radioId: 1, value: '211.10' } })) } : g))
    expect(radioConflicts(radioPlan(clash, list, DEVICES))[0]).toContain('Alpha 1 und Bravo 1')
  })

  it('Rollen: Gruppenführung, Truppführer, Mannschaft; Führer tragen zwei Geräte', () => {
    const alpha = groups.find(g => g.key === 'alpha')!
    expect([0, 1, 2, 3].map(i => slotRadioRole(alpha, i))).toEqual(['lead', 'squadLead', 'crew', 'squadLead'])
    expect(slotRadioRole(groups.find(g => g.key === 'sierra')!, 0)).toBe('lead')
    const gf = slotRadioCard(groups, plan, 'alpha', 0)!
    expect(gf.entries.map(e => `${e.device} ${e.display}`)).toEqual(['PRC-152 211.0000 MHz', 'PRC-117F 305.0000 MHz'])
    expect(gf.reportsTo).toBe('Foxtrott')
    expect(gf.squads.map(e => e.display)).toEqual(['211.1000 MHz', '211.2000 MHz'])
    expect(slotRadioCard(groups, plan, 'alpha', 1)!.squads).toEqual([])
    expect(slotRadioCard(groups, plan, 'alpha', 1)!.entries.map(e => e.display)).toEqual(['211.1000 MHz', '211.0000 MHz'])
    expect(slotRadioCard(groups, plan, 'alpha', 2)!.entries.map(e => e.display)).toEqual(['211.1000 MHz'])
    expect(slotRadioCard(groups, plan, 'zeus', 0)!).toMatchObject({ call: 'Hotel', entries: [{ display: '305.0000 MHz' }] })
  })

  it('meldet an: eingetragenes Team, sonst erstes Führungsteam, sonst Hotel', () => {
    expect(reportsToOf(groups, groups[2]!)?.label).toBe('Foxtrott')
    expect(reportsToOf(groups, groups[1]!)?.label).toBe('Hotel')
    const noLead = groups.filter(g => g.key !== 'fox')
    expect(reportsToOf(noLead, noLead[1]!)?.label).toBe('Hotel')
    const named = groups.map(g => (g.key === 'bravo' ? { ...g, radio: { ...g.radio!, reportsTo: 'alpha' } } : g))
    expect(reportsToOf(named, named[3]!)?.label).toBe('Alpha')
  })

  it('Platzhalter für Briefing-Texte', () => {
    const vars = radioPlaceholders(plan)
    expect(vars.get('frequenz alpha 1')).toBe('211.1000 MHz')
    expect(vars.get('frequenz führungsnetz')).toBe('305.0000 MHz')
  })

  it('bereinigt Longrange-Netze (Schlüssel eindeutig, höchstens 8)', () => {
    const l = normalizeListRadio({ nets: [{ key: 'a', name: 'Eins' }, { key: 'a', name: 'Zwei' }, ...Array.from({ length: 10 }, () => ({}))] })
    expect(l.nets).toHaveLength(8)
    expect(l.nets.map(n => n.key).slice(0, 2)).toEqual(['a', 'ax'])
  })
})

describe('Funk: Eingaben lesen', () => {
  it('MHz mit Komma und Einheit, Block/Kanal; lange Leerzeichenketten ohne Rückverfolgung', () => {
    expect(parseMhz(' 211,5 MHz ')).toBe(211.5)
    expect(parseMhz('305mhz')).toBe(305)
    expect(parseMhz('abc')).toBeNull()
    expect(parseBlockChannel(' Block 2 / Kanal 5 ')).toEqual({ block: 2, channel: 5 })
    expect(parseBlockChannel('2-5')).toEqual({ block: 2, channel: 5 })
    const t = performance.now()
    expect(parseMhz(`1${' '.repeat(100_000)}x`)).toBeNull()
    expect(parseBlockChannel(`1${' '.repeat(100_000)}x`)).toBeNull()
    expect(performance.now() - t).toBeLessThan(500)
  })
})

describe('Funk: Longrange-Netz anlegen', () => {
  it('erstes Netz ist das Führungsnetz mit Hotel, weitere werden durchnummeriert, höchstens 8', () => {
    const list = normalizeListRadio(null)
    expect(addLongrangeNet(list, DEVICES)).toMatchObject({ key: 'lr', name: 'Führungsnetz', call: 'Hotel', radioId: LR.id, value: '' })
    expect(addLongrangeNet(list, DEVICES)).toMatchObject({ key: 'lr2', name: 'Longrange 2', call: '' })
    for (let i = 0; i < 6; i++) addLongrangeNet(list, DEVICES)
    expect(list.nets).toHaveLength(8)
    expect(addLongrangeNet(list, DEVICES)).toBeNull()
  })
})

describe('Funkplan: ACRE-Geräte mit Kanal oder freier Frequenz', () => {
  const SEM52 = dev(10, 'SEM 52 SL', { ...acreRadioDefaults('SEM 52 SL') } as Partial<RadioDevice>)
  const SEM70 = dev(11, 'SEM 70', { ...acreRadioDefaults('SEM 70') } as Partial<RadioDevice>)
  const PRC77 = dev(12, 'AN/PRC-77', { ...acreRadioDefaults('AN/PRC-77') } as Partial<RadioDevice>)

  it('kennt die Geräte aus dem ACRE-Wiki', () => {
    expect(SEM52).toMatchObject({ tuning: 'preset', channels: 12, stepKhz: 25, freeLabel: 'Kanal H', bandMin: 46, bandMax: 65.975 })
    expect(SEM70).toMatchObject({ tuning: 'preset', channels: 999, stepKhz: 25, channelLabel: 'AKW', freeLabel: 'HW' })
    expect(PRC77).toMatchObject({ tuning: 'mhz', stepKhz: 50, bandMin: 30, bandMax: 75.95 })
    expect(acreRadioDefaults('BF-888S')).toEqual({})
  })

  it('liest Kanal und freie Frequenz', () => {
    expect(parsePresetValue(SEM70, '5')).toEqual({ channel: 5 })
    expect(parsePresetValue(SEM70, 'AKW 005')).toEqual({ channel: 5 })
    expect(parsePresetValue(SEM70, 'F:47')).toEqual({ mhz: 47 })
    expect(parsePresetValue(SEM70, 'HW 47,025')).toEqual({ mhz: 47.025 })
    expect(parsePresetValue(SEM52, 'Kanal H 50.5')).toEqual({ mhz: 50.5 })
    expect(parsePresetValue(SEM52, 'Kanal 3')).toEqual({ channel: 3 })
    expect(parsePresetValue(SEM52, '47.025')).toEqual({ mhz: 47.025 })
    expect(parsePresetValue(SEM52, 'abc')).toBeNull()
  })

  it('zeigt Werte wie am Gerät', () => {
    expect(formatRadioValue(SEM70, '5')).toBe('AKW 005')
    expect(formatRadioValue(SEM70, 'F:47.025')).toBe('HW · 47.0250 MHz')
    expect(formatRadioValue(SEM52, '12')).toBe('Kanal 12')
    expect(formatRadioValue(SEM52, 'F:50')).toBe('Kanal H · 50.0000 MHz')
  })

  it('prüft Kanalbereich, Band und Raster', () => {
    expect(checkRadio(SEM52, '12').level).toBe('ok')
    expect(checkRadio(SEM52, '13').level).toBe('error')
    expect(checkRadio(SEM70, '999').level).toBe('ok')
    expect(checkRadio(SEM70, '0').level).toBe('error')
    expect(checkRadio(SEM70, 'F:47.025').level).toBe('ok')
    expect(checkRadio(SEM70, 'F:47.01')).toEqual({ level: 'error', text: 'SEM 70 stellt in 25-kHz-Schritten ein, z. B. 47.0000 oder 47.0250.' })
    expect(checkRadio(SEM52, 'F:70').level).toBe('error')
    expect(checkRadio(PRC77, '45.05').level).toBe('ok')
    expect(checkRadio(PRC77, '45.025').level).toBe('error')
    expect(checkRadio(PRC77, '80').level).toBe('error')
  })

  it('± folgt Kanal bzw. Raster', () => {
    expect(stepRadioValue(SEM52, '12', 1)).toBe('12')
    expect(stepRadioValue(SEM52, '1', -1)).toBe('1')
    expect(stepRadioValue(SEM70, '41', 1)).toBe('42')
    expect(stepRadioValue(SEM70, 'F:47.025', 1)).toBe('F:47.0500')
    expect(stepRadioValue(SEM70, 'F:47.01', -1)).toBe('F:47.0000')
    expect(stepRadioValue(PRC77, '45.0', -1)).toBe('44.9500')
    expect(stepRadioValue(PRC77, '45.02', 1)).toBe('45.0500')
    expect(initialRadioValue(SEM70, 'channel')).toBe('1')
    expect(initialRadioValue(SEM70, 'free')).toBe('F:30.0000')
  })

  it('schlägt bei einem Kanal-Gerät Kanäle statt Frequenzen vor', () => {
    const sem = { ...SEM52, isDefault: true }
    const { groups } = suggestRadio(GROUPS, { nets: [] }, [sem, LR])
    const vals = groups.flatMap(g => [g.radio?.sr?.value, ...g.squads.map(q => q.radio?.value)]).filter(Boolean)
    expect(vals.every(v => /^\d+$/.test(v!))).toBe(true)
    expect(vals.map(v => checkRadio(sem, v!).level)).not.toContain('error')
  })
})

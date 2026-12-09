import { type GroupDef, groupShortName } from './types.ts'

/*
 * Funkplan (ACRE 2): Gerät und Frequenz kommen aus der Slotliste. Die Liste hat Longrange-Netze (Standard: ein
 * Führungsnetz für Hotel, Führung und alle Gruppenführer), jedes Team ein Shortrange-Netz (Gruppenführung bzw.
 * Führung), jeder Trupp eines. Wer in zwei Netzen ist, trägt zwei Geräte, weil ein ACRE-Gerät nur einen aktiven
 * Kanal hat. Bänder sind Hinweise: außerhalb „empfohlen“ gelb, außerhalb „Band“ rot; gespeichert wird trotzdem.
 */

export type RadioReach = 'kurz' | 'lang'
/** mhz = Frequenz, kanal = Block/Kanal (PRC-343), preset = Kanalnummer oder freie Frequenz (SEM 52 SL: 1–12 + Kanal H, SEM 70: AKW 001–999 + HW) */
export type RadioTuning = 'mhz' | 'kanal' | 'preset'

/** Funkgerät aus dem Katalog (Karten & Loadouts → Funkgeräte) */
export interface RadioDevice {
  id: number
  name: string
  isDefault: boolean
  reach: RadioReach
  tuning: RadioTuning
  bandMin: number | null
  bandMax: number | null
  recMin: number | null
  recMax: number | null
  blocks: number | null
  channels: number | null
  /** Raster der Frequenz in kHz (SEM 25, PRC-77 50); null = keine Prüfung */
  stepKhz: number | null
  /** Nur „preset“: Name der Kanalwahl („Kanal“, „AKW“) und der freien Frequenz („Kanal H“, „HW“) */
  channelLabel: string | null
  freeLabel: string | null
}

/** Gerät und Wert eines Netzes: „211.0000“ (MHz) bzw. „2/5“ (Block 2, Kanal 5) */
export interface RadioSetting { radioId: number | null, value: string }
export interface LongrangeNet extends RadioSetting { key: string, name: string, call: string }
export interface ListRadio { nets: LongrangeNet[] }
/** sr = eigenes Shortrange-Netz, lr = Longrange-Netz der Führer (Schlüssel), reportsTo = Gruppenkennung ('' = automatisch) */
export interface GroupRadio { sr: RadioSetting | null, lr: string | null, reportsTo: string }

export const ZEUS_CALL = 'Hotel'
const MAX_NETS = 8

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const id = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null)

export function normalizeRadioSetting(v: unknown): RadioSetting | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const r = { radioId: id(o.radioId), value: str(o.value, 32) }
  return r.radioId === null && !r.value ? null : r
}

export function normalizeGroupRadio(v: unknown): GroupRadio | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const r: GroupRadio = { sr: normalizeRadioSetting(o.sr), lr: str(o.lr, 32) || null, reportsTo: str(o.reportsTo, 32) }
  return !r.sr && !r.lr && !r.reportsTo ? null : r
}

export function normalizeListRadio(v: unknown): ListRadio {
  const arr = v && typeof v === 'object' && Array.isArray((v as { nets?: unknown }).nets) ? (v as { nets: unknown[] }).nets : []
  const keys = new Set<string>()
  const nets: LongrangeNet[] = []
  for (const [i, x] of arr.slice(0, MAX_NETS).entries()) {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
    let key = str(o.key, 32).replace(/[^\w-]/g, '') || `lr${i + 1}`
    while (keys.has(key)) key = `${key}x`
    keys.add(key)
    nets.push({ key, name: str(o.name, 64) || 'Longrange', call: str(o.call, 32), radioId: id(o.radioId), value: str(o.value, 32) })
  }
  return { nets }
}

export type RadioDeviceSettings = Pick<RadioDevice, 'reach' | 'tuning' | 'bandMin' | 'bandMax' | 'recMin' | 'recMax' | 'blocks' | 'channels' | 'stepKhz' | 'channelLabel' | 'freeLabel'>

/**
 * Einstellung bekannter ACRE-2-Geräte (acre2.idi-systems.com/wiki/radios), wenn ein Gerät neu in den Katalog kommt:
 * SEM 52 SL 12 Kanäle + Kanal H, SEM 70 AKW 001–999 oder HW, beide im 25-kHz-Raster; PRC-77 im 50-kHz-Raster.
 */
const ACRE_RADIOS: { match: RegExp, set: Partial<RadioDeviceSettings> }[] = [
  { match: /sem\W*52/i, set: { reach: 'kurz', tuning: 'preset', channels: 12, stepKhz: 25, channelLabel: 'Kanal', freeLabel: 'Kanal H', bandMin: 46, bandMax: 65.975 } },
  { match: /sem\W*70/i, set: { reach: 'kurz', tuning: 'preset', channels: 999, stepKhz: 25, channelLabel: 'AKW', freeLabel: 'HW', bandMin: 30, bandMax: 79.975 } },
  { match: /prc\W*77/i, set: { reach: 'kurz', tuning: 'mhz', stepKhz: 50, bandMin: 30, bandMax: 75.95 } },
  { match: /prc\W*152/i, set: { reach: 'kurz', tuning: 'mhz', bandMin: 200, bandMax: 249, recMin: 210, recMax: 240 } },
  { match: /prc\W*117/i, set: { reach: 'lang', tuning: 'mhz', bandMin: 300, bandMax: 340, recMin: 305, recMax: 320 } },
]

export function acreRadioDefaults(name: string): Partial<RadioDeviceSettings> {
  return ACRE_RADIOS.find(r => r.match.test(name))?.set ?? {}
}

export function defaultDevice(devices: readonly RadioDevice[], reach: RadioReach): RadioDevice | undefined {
  return devices.find(d => d.reach === reach && d.isDefault) ?? devices.find(d => d.reach === reach)
}

/** Ein Führungsnetz für Hotel, Führung und Gruppenführer */
export function defaultListRadio(devices: readonly RadioDevice[]): ListRadio {
  return { nets: [{ key: 'fuehrung', name: 'Führungsnetz', call: ZEUS_CALL, radioId: defaultDevice(devices, 'lang')?.id ?? null, value: '305.0' }] }
}

/**
 * Hängt ein Longrange-Netz an (das erste heißt „Führungsnetz“ mit Rufname Hotel) und gibt es zurück;
 * null, wenn schon die Höchstzahl an Netzen erreicht ist.
 */
export function addLongrangeNet(list: ListRadio, devices: readonly RadioDevice[]): LongrangeNet | null {
  if (list.nets.length >= MAX_NETS) return null
  const used = new Set(list.nets.map(n => n.key))
  let key = 'lr'
  for (let i = 2; used.has(key); i++) key = `lr${i}`
  const first = list.nets.length === 0
  const net: LongrangeNet = { key, name: first ? 'Führungsnetz' : `Longrange ${list.nets.length + 1}`, call: first ? ZEUS_CALL : '', radioId: defaultDevice(devices, 'lang')?.id ?? null, value: '' }
  list.nets.push(net)
  return net
}

/* ---------------------------------------------------------------- Werte */

export function parseMhz(value: string): number | null {
  // Ohne Regex mit \s* am Ende (CodeQL js/polynomial-redos): Einheit abschneiden, dann trimmen
  let v = value.trim().replace(',', '.')
  if (v.toLowerCase().endsWith('mhz')) v = v.slice(0, -3).trimEnd()
  if (!/^\d{1,4}(?:\.\d{1,5})?$/.test(v)) return null
  return Number(v)
}

export function parseBlockChannel(value: string): { block: number, channel: number } | null {
  const m = /^(?:b(?:lock)?\s*)?(\d{1,3})\s*[/·|-]\s*(?:k(?:anal)?\s*)?(\d{1,3})$/i.exec(value.trim())
  return m ? { block: Number(m[1]), channel: Number(m[2]) } : null
}

/** Immer 4 Nachkommastellen wie am Funkgerät (220.0000), eine 5. nur wenn eingegeben; nie runden */
function mhzText(n: number): string {
  const s = n.toFixed(5)
  return s.endsWith('0') ? s.slice(0, -1) : s
}

type DeviceLike = Partial<Pick<RadioDevice, 'name' | 'tuning' | 'channels' | 'stepKhz' | 'channelLabel' | 'freeLabel' | 'bandMin' | 'recMin'>>

const chLabel = (d: DeviceLike) => d.channelLabel?.trim() || 'Kanal'
const freeLabel = (d: DeviceLike) => d.freeLabel?.trim() || 'Frei'

export type PresetValue = { channel: number, mhz?: undefined } | { mhz: number, channel?: undefined }

/** So speichert der Editor eine freie Frequenz eines Kanal-Geräts („F:47.0250“), damit 47 nicht als Kanal 47 gilt */
export const FREE_PREFIX = 'F:'

/**
 * Wert eines Kanal-Geräts lesen: „5“, „K5“, „AKW 005“ = Kanal; „F:47.025“, „47.025“, „H 47.025“, „HW 47,025“ = freie Frequenz.
 * Eine Zahl ohne Nachkommastellen ist immer ein Kanal, mit Nachkommastellen eine Frequenz.
 */
export function parsePresetValue(device: DeviceLike | undefined, value: string): PresetValue | null {
  let v = value.trim().toLowerCase()
  const free = [FREE_PREFIX.toLowerCase(), freeLabel(device ?? {}).toLowerCase(), 'kanal h', 'hw', 'h']
  const ch = [chLabel(device ?? {}).toLowerCase(), 'kanal', 'akw', 'k']
  for (const p of free) {
    if (p && v.startsWith(p) && /^[\s:·]*\d/.test(v.slice(p.length))) {
      const n = parseMhz(v.slice(p.length).replace(/^[\s:·]+/, ''))
      return n === null ? null : { mhz: n }
    }
  }
  for (const p of ch) {
    if (p && v.startsWith(p) && /^[\s:·]*\d+$/.test(v.slice(p.length))) {
      v = v.slice(p.length).replace(/^[\s:·]+/, '')
      break
    }
  }
  if (/^\d{1,4}$/.test(v)) return { channel: Number(v) }
  const n = parseMhz(v)
  return n === null ? null : { mhz: n }
}

/** Kanalnummer wie am Gerät: ab 100 Kanälen dreistellig (AKW 005) */
const channelText = (d: DeviceLike, n: number) => (d.channels && d.channels >= 100 ? String(n).padStart(3, '0') : String(n))

/** Anzeige: „211.0000 MHz“, „Block 2 · Kanal 5“, „AKW 005“, „HW · 47.0250 MHz“; unbekanntes Format bleibt, wie es ist */
export function formatRadioValue(device: DeviceLike | undefined, value: string): string {
  if (!value) return ''
  if (device?.tuning === 'kanal') {
    const bc = parseBlockChannel(value)
    return bc ? `Block ${bc.block} · Kanal ${bc.channel}` : value
  }
  if (device?.tuning === 'preset') {
    const p = parsePresetValue(device, value)
    if (!p) return value
    return p.channel !== undefined ? `${chLabel(device)} ${channelText(device, p.channel)}` : `${freeLabel(device)} · ${mhzText(p.mhz)} MHz`
  }
  const n = parseMhz(value)
  return n === null ? value : `${mhzText(n)} MHz`
}

/** Eine Frequenz um einen Rasterschritt weiter; liegt sie zwischen zwei Rasterwerten, zum nächsten in Richtung delta */
function stepMhz(n: number, stepKhz: number | null | undefined, delta: 1 | -1): string {
  if (!stepKhz) return mhzText(Math.max(0, Math.round((n + delta * 0.1) * 100000) / 100000))
  const units = n * 1000 / stepKhz
  const next = delta > 0 ? Math.floor(units + 1e-6) + 1 : Math.ceil(units - 1e-6) - 1
  return mhzText(Math.max(0, Math.round(next * stepKhz * 100) / 100000))
}

/** ± im Editor: MHz im Raster des Geräts (ohne Raster in Zehnteln), Kanal um eins (am Blockende in den nächsten Block) */
export function stepRadioValue(device: DeviceLike | undefined, value: string, delta: 1 | -1): string {
  if (device?.tuning === 'kanal') {
    const bc = parseBlockChannel(value) ?? { block: 1, channel: 0 }
    const per = device.channels ?? 99
    let { block, channel } = bc
    channel += delta
    if (channel > per) [block, channel] = [block + 1, 1]
    if (channel < 1) [block, channel] = [Math.max(1, block - 1), per]
    return `${block}/${channel}`
  }
  if (device?.tuning === 'preset') {
    const p = parsePresetValue(device, value)
    if (!p) return value
    if (p.channel !== undefined) return String(Math.min(device.channels ?? 999, Math.max(1, p.channel + delta)))
    return FREE_PREFIX + stepMhz(p.mhz, device.stepKhz, delta)
  }
  const n = parseMhz(value)
  if (n === null) return value
  return stepMhz(n, device?.stepKhz, delta)
}

/** Startwert, wenn ± auf ein leeres Feld trifft bzw. die Einstellart wechselt */
export function initialRadioValue(device: DeviceLike | undefined, mode: 'channel' | 'free' = 'channel'): string {
  if (device?.tuning === 'kanal') return '1/1'
  if (device?.tuning === 'preset' && mode === 'channel') return '1'
  const mhz = mhzText(device?.recMin ?? device?.bandMin ?? 210)
  return device?.tuning === 'preset' ? FREE_PREFIX + mhz : mhz
}

export type RadioLevel = 'ok' | 'warn' | 'error' | 'none'
export interface RadioCheck { level: RadioLevel, text: string }

const khzText = (n: number) => String(n).replace('.', ',')

function checkMhz(device: RadioDevice, n: number): RadioCheck {
  if (device.bandMin !== null && device.bandMax !== null && (n < device.bandMin || n > device.bandMax)) {
    return { level: 'error', text: `Außerhalb des Bands von ${device.name} (${device.bandMin}–${device.bandMax} MHz).` }
  }
  if (device.stepKhz) {
    const units = n * 1000 / device.stepKhz
    if (Math.abs(units - Math.round(units)) > 1e-6) {
      const lo = mhzText(Math.floor(units) * device.stepKhz / 1000)
      const hi = mhzText(Math.ceil(units) * device.stepKhz / 1000)
      return { level: 'error', text: `${device.name} stellt in ${khzText(device.stepKhz)}-kHz-Schritten ein, z. B. ${lo} oder ${hi}.` }
    }
  }
  if (device.recMin !== null && device.recMax !== null && (n < device.recMin || n > device.recMax)) {
    return { level: 'warn', text: `Außerhalb der Empfehlung für ${device.name} (${device.recMin}–${device.recMax} MHz).` }
  }
  return { level: 'ok', text: '' }
}

/** Prüfung gegen Band, Raster und Empfehlung des Geräts; sperrt nie, erklärt nur */
export function checkRadio(device: RadioDevice | undefined, value: string): RadioCheck {
  if (!value) return { level: 'none', text: '' }
  if (!device) return { level: 'none', text: '' }
  if (device.tuning === 'kanal') {
    const bc = parseBlockChannel(value)
    if (!bc) return { level: 'error', text: `${device.name} wird mit Block und Kanal eingestellt, z. B. 2/5.` }
    if ((device.blocks && (bc.block < 1 || bc.block > device.blocks)) || (device.channels && (bc.channel < 1 || bc.channel > device.channels))) {
      return { level: 'error', text: `${device.name} hat ${device.blocks ?? '?'} Blöcke mit je ${device.channels ?? '?'} Kanälen.` }
    }
    return { level: 'ok', text: '' }
  }
  if (device.tuning === 'preset') {
    const p = parsePresetValue(device, value)
    if (!p) return { level: 'error', text: `${device.name}: ${chLabel(device)} (z. B. ${channelText(device, 1)}) oder ${freeLabel(device)} mit Frequenz (z. B. ${freeLabel(device)} ${initialRadioValue(device, 'free')}).` }
    if (p.channel !== undefined) {
      const max = device.channels ?? 999
      return p.channel < 1 || p.channel > max
        ? { level: 'error', text: `${device.name} hat ${chLabel(device)} ${channelText(device, 1)}–${channelText(device, max)}.` }
        : { level: 'ok', text: '' }
    }
    return checkMhz(device, p.mhz)
  }
  const n = parseMhz(value)
  if (n === null) return { level: 'error', text: `Keine Frequenz in MHz erkannt („${value}“).` }
  return checkMhz(device, n)
}

/* ---------------------------------------------------------------- Teams und Rollen */

export function isZeusGroup(g: Pick<GroupDef, 'key' | 'name'>): boolean {
  return g.key === 'zeus' || /\bzeus\b/i.test(g.name)
}

/** Wohin ein Team meldet: eingetragenes Team, sonst erstes Führungsteam, sonst Zeus („Hotel“) */
export function reportsToOf(groups: readonly GroupDef[], g: GroupDef): { key: string, label: string } | null {
  if (isZeusGroup(g)) return null
  const active = groups.filter(x => x.mode !== 'off')
  const named = g.radio?.reportsTo ? active.find(x => x.key === g.radio!.reportsTo && x.key !== g.key) : undefined
  const target = named ?? active.find(x => x.kind === 'fuehrung' && x.key !== g.key && !isZeusGroup(x))
  if (target) return { key: target.key, label: isZeusGroup(target) ? ZEUS_CALL : groupShortName(target.name) }
  const zeus = active.find(isZeusGroup)
  return { key: zeus?.key ?? 'zeus', label: ZEUS_CALL }
}

export type RadioRole = 'zeus' | 'lead' | 'squadLead' | 'crew'

/**
 * Funkrolle eines Slots: Slots der Gruppenführung (bzw. ohne Gruppenführung der erste Slot ohne Trupp) führen das
 * Team, der erste Slot eines Trupps führt den Trupp, alle anderen sind Mannschaft.
 */
export function slotRadioRole(g: GroupDef, index: number): RadioRole {
  if (isZeusGroup(g)) return 'zeus'
  const s = g.slots[index]
  if (!s) return 'crew'
  const hasL = g.slots.some(x => x.squadKey === 'L')
  if (s.squadKey === 'L') return 'lead'
  if (!s.squadKey) return !hasL && g.slots.findIndex(x => !x.squadKey) === index ? 'lead' : 'crew'
  return g.slots.findIndex(x => x.squadKey === s.squadKey) === index ? 'squadLead' : 'crew'
}

export const RADIO_ROLE_LABELS: Record<RadioRole, string> = { zeus: 'Zeus', lead: 'Teamführung', squadLead: 'Truppführung', crew: 'Mannschaft' }

/* ---------------------------------------------------------------- Netze */

export type RadioNetKind = 'lr' | 'team' | 'squad'

export interface RadioPlanNet {
  /** lr:<key>, team:<gruppe>, squad:<gruppe>:<trupp> */
  key: string
  kind: RadioNetKind
  groupKey: string | null
  name: string
  call: string
  radioId: number | null
  device: string
  value: string
  display: string
  check: RadioCheck
  /** Wer im Netz ist (Rufnamen) */
  members: string[]
}

const teamNetName = (g: GroupDef) => `${groupShortName(g.name)} · ${g.kind === 'fuehrung' ? 'Führung' : g.squads.length ? 'Gruppenführung' : 'Team'}`
const squadCall = (g: GroupDef, q: { key: string, name: string }) => `${groupShortName(g.name)} ${/^\d+$/.test(q.key) ? q.key : q.name}`

/** Hat die Slotliste überhaupt Funk-Vorgaben? (sonst: alte Mission, Funk aus dem Briefing) */
export function hasRadio(groups: readonly GroupDef[], list: ListRadio | null | undefined): boolean {
  return !!list?.nets.length || groups.some(g => g.radio?.sr || g.squads.some(q => q.radio))
}

export function radioPlan(groups: readonly GroupDef[], list: ListRadio, devices: readonly RadioDevice[]): RadioPlanNet[] {
  const dev = new Map(devices.map(d => [d.id, d]))
  const net = (key: string, kind: RadioNetKind, groupKey: string | null, name: string, call: string, r: RadioSetting | null | undefined, members: string[]): RadioPlanNet => {
    const d = r?.radioId ? dev.get(r.radioId) : undefined
    return { key, kind, groupKey, name, call, radioId: r?.radioId ?? null, device: d?.name ?? '', value: r?.value ?? '', display: formatRadioValue(d, r?.value ?? ''), check: checkRadio(d, r?.value ?? ''), members }
  }
  const active = groups.filter(g => g.mode !== 'off')
  const zeus = active.filter(isZeusGroup)
  const out: RadioPlanNet[] = list.nets.map(n => net(`lr:${n.key}`, 'lr', null, n.name, n.call, n, [
    ...(zeus.length ? [ZEUS_CALL] : []),
    ...active.filter(g => !isZeusGroup(g) && g.radio?.lr === n.key).map(g => groupShortName(g.name)),
  ]))
  for (const g of active) {
    if (isZeusGroup(g)) continue
    const short = groupShortName(g.name)
    if (g.radio?.sr) out.push(net(`team:${g.key}`, 'team', g.key, teamNetName(g), short, g.radio.sr, [short, ...g.squads.map(q => `${squadCall(g, q)} (Führer)`)]))
    for (const q of g.squads) {
      if (q.radio) out.push(net(`squad:${g.key}:${q.key}`, 'squad', g.key, `${short} · ${q.name}`, squadCall(g, q), q.radio, [squadCall(g, q)]))
    }
  }
  return out
}

/** Gleiches Gerät, gleicher Wert in zwei Netzen: Hinweis (z. B. Alpha 1 und Alpha 2 auf 211.1) */
export function radioConflicts(plan: readonly RadioPlanNet[]): string[] {
  const seen = new Map<string, RadioPlanNet>()
  const out: string[] = []
  for (const n of plan) {
    if (!n.value || n.radioId === null) continue
    const v = parseMhz(n.value)
    const k = `${n.radioId}|${v === null ? n.value.replace(/\s/g, '') : v}`
    const prev = seen.get(k)
    if (prev) out.push(`${prev.call || prev.name} und ${n.call || n.name} nutzen beide ${n.display} auf ${n.device}.`)
    else seen.set(k, n)
  }
  return out
}

export interface RadioCardEntry { device: string, net: string, display: string, check: RadioCheck }
export interface RadioCard {
  call: string
  role: RadioRole
  roleLabel: string
  reportsTo: string | null
  entries: RadioCardEntry[]
  /** Teamführung: die Trupp-Netze des eigenen Teams (zum Nachschlagen und Anpassen, kein eigenes Gerät) */
  squads: RadioCardEntry[]
}

/** Funkzettel eines Slots: welche Geräte, welche Netze */
export function slotRadioCard(groups: readonly GroupDef[], plan: readonly RadioPlanNet[], groupKey: string, index: number): RadioCard | null {
  const g = groups.find(x => x.key === groupKey)
  const s = g?.slots[index]
  if (!g || !s) return null
  const role = slotRadioRole(g, index)
  const byKey = new Map(plan.map(n => [n.key, n]))
  const entry = (n: RadioPlanNet | undefined): RadioCardEntry[] => (n ? [{ device: n.device, net: n.name, display: n.display, check: n.check }] : [])
  const team = byKey.get(`team:${g.key}`)
  const squad = s.squadKey && s.squadKey !== 'L' ? byKey.get(`squad:${g.key}:${s.squadKey}`) : undefined
  let entries: RadioCardEntry[]
  if (role === 'zeus') entries = plan.filter(n => n.kind === 'lr').flatMap(n => entry(n))
  else if (role === 'lead') entries = [...entry(team), ...entry(g.radio?.lr ? byKey.get(`lr:${g.radio.lr}`) : undefined)]
  else if (role === 'squadLead') entries = [...entry(squad ?? team), ...(squad ? entry(team) : [])]
  else entries = entry(squad ?? team)
  const q = g.squads.find(x => x.key === s.squadKey)
  const call = role === 'zeus' ? ZEUS_CALL : q ? squadCall(g, q) : groupShortName(g.name)
  const rep = role === 'lead' ? reportsToOf(groups, g)?.label ?? null : null
  const squads = role === 'lead' ? g.squads.flatMap(x => entry(byKey.get(`squad:${g.key}:${x.key}`))) : []
  return { call, role, roleLabel: RADIO_ROLE_LABELS[role], reportsTo: rep, entries, squads }
}

/** Platzhalter für Briefing-Texte: [Frequenz Alpha], [Frequenz Alpha 1], [Frequenz Führungsnetz] */
export function radioPlaceholders(plan: readonly RadioPlanNet[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const n of plan) {
    if (!n.display) continue
    out.set(`frequenz ${(n.kind === 'lr' ? n.name : n.call).toLowerCase()}`, n.display)
  }
  return out
}

/* ---------------------------------------------------------------- Vorschlag */

/**
 * „Frequenzen vorschlagen“: Standardgeräte je Reichweite und ein sauberes Schema. Longrange 305.0, 306.0 …;
 * Führung 210.0 (weitere 209.0 …); Gruppen ab 211.0 je Gruppe +1, Trupps +0.1; Sanität ab 225.0; weitere
 * Unterstützung ab 221.0. Zeus hat kein eigenes Shortrange-Netz und hört die Longrange-Netze.
 */
export function suggestRadio<G extends GroupDef>(groups: readonly G[], list: ListRadio, devices: readonly RadioDevice[]): { groups: G[], list: ListRadio } {
  const srDev = defaultDevice(devices, 'kurz')
  const sr = srDev?.id ?? null
  // Kanal-Gerät als Standard (SEM 52 SL, SEM 70): Kanäle der Reihe nach statt Frequenzen
  let ch = 0
  const val = (mhz: number) => (srDev?.tuning === 'preset' ? String(Math.min(++ch, srDev.channels ?? 999)) : mhzText(mhz))
  const lrDev = defaultDevice(devices, 'lang')?.id ?? null
  const base = list.nets.length ? list.nets : defaultListRadio(devices).nets
  const nets = base.map((n, i) => ({ ...n, radioId: n.radioId ?? lrDev, value: mhzText(305 + i) }))
  const lr = nets[0]?.key ?? null
  let lead = 0
  let inf = 0
  let med = 0
  let sup = 0
  const out = groups.map((g) => {
    if (isZeusGroup(g)) return { ...g, radio: { sr: null, lr, reportsTo: '' }, squads: g.squads.map(q => ({ ...q, radio: null })) }
    let f: number
    if (g.kind === 'fuehrung') f = 210 - lead++
    else if (g.kind === 'unterstuetzung' && /sani|medic|med\b/i.test(g.name)) f = 225 + med++
    else if (g.kind === 'unterstuetzung') f = 221 + sup++
    else f = 211 + inf++
    const radio: GroupRadio = { sr: { radioId: sr, value: val(f) }, lr, reportsTo: g.radio?.reportsTo ?? '' }
    return { ...g, radio, squads: g.squads.map((q, i) => ({ ...q, radio: { radioId: sr, value: val(Math.round((f + (i + 1) / 10) * 10) / 10) } })) }
  })
  return { groups: out, list: { nets } }
}

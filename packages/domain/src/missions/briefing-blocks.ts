import type { BriefingPhase } from './briefing.ts'
import { type BriefingLink, READING_MAX_LINKS, readingLinkError } from './briefing-reading.ts'
import type { EventType } from './event.ts'
import { normalizeMapPhase } from './tacmap.ts'

/*
 * Briefing-Baukasten (WUN-62, mit WUN-61 eigene Felder in der Einsatzunterstützung): Das Briefing besteht aus
 * Bausteinen in frei wählbarer Reihenfolge, wie die Landingpage. Gespeichert im Briefing-JSON unter `blocks`.
 * Die alten Felder (feind, auftrag, phasen …) leitet `deriveLegacy` daraus ab, damit Gastansicht, Lagekarte,
 * Platzhalter und die Ansicht ohne Feature-Schalter weiter funktionieren. Alte Briefings ohne `blocks` öffnet der
 * Baukasten als Vorlage „5-Punkte-Befehl“ mit den bisherigen Texten (`legacyToBlocks`).
 */

export const BRIEFING_BLOCK_MAX = 40

export const BLOCK_GROUPS = {
  opord: '5-Punkte-Befehl',
  einsatz: 'Einsatzmittel',
  zeit: 'Zeit & Regeln',
  medien: 'Medien & Dateien',
  frei: 'Frei gestalten',
} as const
export type BlockGroup = keyof typeof BLOCK_GROUPS

export const BRIEFING_BLOCK_TYPES = [
  'abschnitt', 'feind', 'eigene', 'zivil', 'gelaende', 'auftrag', 'absicht', 'ziele', 'phasen', 'tasks', 'kette', 'funk', 'codes', 'roe',
  'unterstuetzung', 'fahrzeuge', 'loadout',
  'ablauf', 'regeln', 'checkliste',
  'karte', 'bild', 'galerie', 'lesen',
  'text', 'felder', 'hinweis', 'funkspruch', 'tabelle', 'trenner',
] as const
export type BriefingBlockType = typeof BRIEFING_BLOCK_TYPES[number]

export type GoalKind = 'haupt' | 'neben' | 'bonus'
export type RoeStatus = 'frei' | 'eng' | 'halt'
export type NoteLevel = 'info' | 'wichtig' | 'gefahr'

/**
 * Eingebaute Fahrzeugarten (WUN-59): Startbestand der Tabelle catalog_vehicle_kind und Schlüssel der gezeichneten
 * Motive. Admins pflegen die Arten selbst (umbenennen, neue Arten, eigenes Platzhalterbild); Namen kommen dann aus dem
 * Katalog, diese Liste ist nur noch Rückfall.
 */
export const VEHICLE_KINDS = {
  rad: 'Radfahrzeug',
  kette: 'Kettenfahrzeug',
  heli: 'Hubschrauber',
  jet: 'Flächenflugzeug',
  boot: 'Boot',
  geschuetz: 'Geschütz / Statisch',
  drohne: 'Drohne',
} as const
/** Schlüssel einer Fahrzeugart: eingebaut (VEHICLE_KINDS) oder selbst angelegt (Kleinbuchstaben, Ziffern, -) */
export type VehicleKind = string
export type BuiltinVehicleKind = keyof typeof VEHICLE_KINDS
export const VEHICLE_KIND_KEY = /^[a-z0-9][a-z0-9-]{0,15}$/
export const isVehicleKind = (v: unknown): v is VehicleKind => typeof v === 'string' && VEHICLE_KIND_KEY.test(v)
export const isBuiltinVehicleKind = (v: unknown): v is BuiltinVehicleKind => typeof v === 'string' && Object.hasOwn(VEHICLE_KINDS, v)

/** Schlüssel aus einem Namen: „Schwerer Transporter“ → „schwerer-transpo“ (Umlaute ausgeschrieben) */
export function vehicleKindKey(name: string): string {
  // Wörter aus Buchstaben/Ziffern mit „-“ verbinden (ohne Rand-Regex, CodeQL: polynomielle Laufzeit bei vielen „-“)
  const words = name.slice(0, 200).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .split(/[^a-z0-9]/).filter(Boolean)
  let k = words.join('-').slice(0, 16)
  if (k.endsWith('-')) k = k.slice(0, -1)
  return k || 'art'
}

/** Fahrzeugart, wie das Portal sie anzeigt */
export interface VehicleKindView { key: VehicleKind, name: string, image: string | null, used?: number }

/** Name einer Art aus der gepflegten Liste; Rückfall eingebauter Name, sonst der Schlüssel */
export function vehicleKindName(key: string, kinds: readonly Pick<VehicleKindView, 'key' | 'name'>[] = []): string {
  return kinds.find(k => k.key === key)?.name ?? (isBuiltinVehicleKind(key) ? VEHICLE_KINDS[key] : key)
}

/** Bewaffnung eines Katalog-Fahrzeugs: höchstens so viele Einträge, je Eintrag so viele Zeichen */
export const VEHICLE_ARMS_MAX = 20
export const VEHICLE_ARM_MAX_LEN = 80

/**
 * Bewaffnung bereinigen: Leerraum zusammenfassen, leere Einträge und „–“ weg, doppelte (ohne Groß/Klein) nur einmal.
 * Die Migration hat alten Freitext an „,“, „;“ und „/“ geteilt; hier werden die Ränder dieser Teile geputzt.
 */
export function cleanVehicleArms(list: unknown): string[] {
  if (!Array.isArray(list)) return []
  const out: string[] = []
  for (const x of list) {
    if (typeof x !== 'string') continue
    const a = x.replace(/\s+/g, ' ').trim().slice(0, VEHICLE_ARM_MAX_LEN).trim()
    if (!a || a === '-' || a === '–') continue
    if (out.some(o => o.toLowerCase() === a.toLowerCase())) continue
    out.push(a)
    if (out.length >= VEHICLE_ARMS_MAX) break
  }
  return out
}

/* ------------------------------------------------------------------ Bewaffnung je Mission (WUN-71) */

/**
 * Ein Eintrag der Bewaffnung in einer Mission: Name, optionale Menge, `sub` = Munition unter der Waffe darüber
 * (eingerückt, z. B. „Haubitze 155 mm ▸ 20× HE“).
 */
export interface VehicleArm { n: string, q: number | null, sub?: true }
/** Höchstens so viele Einträge je Fahrzeug und Mission (F-15: Bordkanone + bis zu 20 Außenlasten + Munition) */
export const MISSION_ARMS_MAX = 40
export const ARM_QTY_MAX = 9999

/** „20 × HE“, „20x HE“, „20 HE“ → Menge 20 + „HE“; ohne Zahl vorne nur der Name */
export function parseArm(text: string): VehicleArm {
  const t = text.replace(/\s+/g, ' ').trim()
  const m = t.match(/^(\d{1,4})\s*(?:[×x*]\s*)?(\S.*)$/i)
  if (m && Number(m[1]) >= 1) return { n: m[2]!.slice(0, VEHICLE_ARM_MAX_LEN).trim(), q: Number(m[1]) }
  return { n: t.slice(0, VEHICLE_ARM_MAX_LEN).trim(), q: null }
}

/** Anzeige eines Eintrags: „20× HE“ bzw. nur der Name */
export const armLabel = (a: Pick<VehicleArm, 'n' | 'q'>): string => (a.q ? `${a.q}× ${a.n}` : a.n)

/** Einträge bereinigen: leere weg, Menge 1–9999 oder leer, der erste Eintrag ist nie eingerückt */
export function cleanMissionArms(list: unknown): VehicleArm[] {
  if (!Array.isArray(list)) return []
  const out: VehicleArm[] = []
  for (const x of list) {
    if (!x || typeof x !== 'object') continue
    const o = x as Record<string, unknown>
    const n = typeof o.n === 'string' ? o.n.replace(/\s+/g, ' ').trim().slice(0, VEHICLE_ARM_MAX_LEN).trim() : ''
    if (!n) continue
    const q = Number(o.q)
    const e: VehicleArm = { n, q: o.q !== null && o.q !== '' && Number.isInteger(q) && q >= 1 ? Math.min(ARM_QTY_MAX, q) : null }
    if (o.sub === true && out.length) e.sub = true
    out.push(e)
    if (out.length >= MISSION_ARMS_MAX) break
  }
  return out
}

/** Katalog-Bewaffnung als Einträge („20 × Hardpoint (var.)“ → Menge 20) */
export const armsFromCatalog = (arms: readonly string[]): VehicleArm[] => cleanMissionArms(arms.map(parseArm))

const armsKey = (l: readonly VehicleArm[]) => l.map(a => `${a.sub ? '>' : ''}${armLabel(a).toLowerCase()}`).join('|')

/**
 * Bewaffnung eines Fahrzeugs in der Mission: eigene Liste (`arms`), sonst der beim Missionsende eingefrorene
 * Katalog-Stand (`std`), sonst der aktuelle Katalog. `custom` nur, wenn die eigene Liste vom Standard abweicht.
 */
export function vehicleArmsOf(x: Pick<BriefingVehicle, 'arms' | 'std'>, catalog: readonly string[] = []): { list: VehicleArm[], custom: boolean } {
  const std = armsFromCatalog(x.std ?? catalog)
  if (!x.arms) return { list: std, custom: false }
  return { list: x.arms, custom: armsKey(x.arms) !== armsKey(std) }
}

/** Für die Anzeige: Waffe mit eingerückter Munition darunter */
export function armGroups(list: readonly VehicleArm[]): { arm: VehicleArm | null, subs: VehicleArm[] }[] {
  const out: { arm: VehicleArm | null, subs: VehicleArm[] }[] = []
  for (const a of list) {
    if (a.sub && out.length) out[out.length - 1]!.subs.push(a)
    else if (a.sub) out.push({ arm: null, subs: [a] })
    else out.push({ arm: a, subs: [] })
  }
  return out
}

/**
 * Beim Missionsende den Katalog-Stand einfrieren (Wunsch thehairy 16.12.2026): Katalog-Fahrzeuge ohne eigene Liste
 * bekommen `std` = aktuelle Katalog-Bewaffnung. Ändert die Bausteine an Ort und Stelle, true = etwas geändert.
 */
export function freezeVehicleArms(blocks: readonly BriefingBlock[] | undefined, catalog: ReadonlyMap<number, readonly string[]>): boolean {
  let changed = false
  for (const b of blocks ?? []) {
    if (b.t !== 'fahrzeuge') continue
    for (const x of b.d.vehicles ?? []) {
      if (!x.vid || x.arms || x.std) continue
      const arms = catalog.get(x.vid)
      if (!arms) continue
      x.std = [...arms]
      changed = true
    }
  }
  return changed
}

/** Kopie einer Mission (?kopie): eingefrorene Stände fallen weg, die neue Mission nimmt wieder den aktuellen Katalog */
export function unfreezeVehicleArms(blocks: readonly BriefingBlock[] | undefined): void {
  for (const b of blocks ?? []) {
    if (b.t === 'fahrzeuge') for (const x of b.d.vehicles ?? []) delete x.std
  }
}

/** Hat noch ein Katalog-Fahrzeug weder eigene Liste noch eingefrorenen Stand? */
export const needsArmsFreeze = (blocks: readonly BriefingBlock[] | undefined): boolean =>
  (blocks ?? []).some(b => b.t === 'fahrzeuge' && (b.d.vehicles ?? []).some(x => x.vid && !x.arms && !x.std))

/** Sitze eines Fahrzeugs: Besatzung + Passagiere, leer = unbekannt */
export interface VehicleSeats { crew: number | null, passengers: number | null }

/** Kurz für Listen: „3+8 Sitze“; beide 0 = „unbemannt“; beide leer = „“ */
export function vehicleSeatsShort(v: VehicleSeats): string {
  if (v.crew === null && v.passengers === null) return ''
  if (!v.crew && !v.passengers) return 'unbemannt'
  return `${v.crew ?? '?'}+${v.passengers ?? 0} Sitze`
}

/** Lang für Hinweise: „3 Besatzung + 8 Passagiere“ */
export function vehicleSeatsLong(v: VehicleSeats): string {
  if (v.crew === null && v.passengers === null) return ''
  if (!v.crew && !v.passengers) return 'unbemannt'
  return [v.crew !== null ? `${v.crew} Besatzung` : '', v.passengers !== null ? `${v.passengers} Passagiere` : ''].filter(Boolean).join(' + ')
}

/**
 * Fahrzeug im Briefing: aus dem Katalog (`vid`) oder Freitext (`name` + `kind`). `assign` = Team-Kennung oder „pool“
 * (frei wählbar).
 */
export interface BriefingVehicle {
  vid: number | null
  name: string
  kind: VehicleKind
  count: number
  assign: string
  note: string
  /** Bewaffnung für diese Mission (WUN-71); fehlt = Standard aus dem Katalog. Gilt je Fahrzeug, auch bei Anzahl > 1 */
  arms?: VehicleArm[]
  /** Beim Missionsende eingefrorene Katalog-Bewaffnung (nur ohne eigene Liste) */
  std?: string[]
}
export const VEHICLE_POOL = 'pool'

/** Inhalt eines Bausteins; welche Felder gelten, hängt vom Typ ab (siehe BLOCK_SPECS) */
export interface BlockData {
  /** Überschrift (Abschnitt, Hinweis, Tabelle, Bildgruppe) */
  title?: string
  /** Abschnitt: Ebene 2 = Unterabschnitt „1.1“ (ohne Wert Ebene 1) */
  depth?: 2
  /** Bezeichnung (Textbausteine, links in der Zeile bzw. Überschrift) */
  label?: string
  text?: string
  /** Feindkräfte als Tabelle */
  enemies?: { unit: string, strength: string, equip: string, where: string }[]
  time?: string
  weather?: string
  sight?: string
  goals?: { kind: GoalKind, text: string }[]
  phases?: BriefingPhase[]
  /** Auftrag je Team (Gruppenkennung → Text) */
  tasks?: Record<string, string>
  /** Bezeichnung → Text (Einsatzunterstützung, eigene Felder) */
  rows?: { label: string, text: string }[]
  codes?: { code: string, meaning: string }[]
  status?: RoeStatus
  items?: string[]
  /** Eigene Zeilen im Zeitplan */
  steps?: { time: string, text: string }[]
  vehicles?: BriefingVehicle[]
  /** Anlage(n) als Upload-ID */
  att?: number | null
  atts?: number[]
  /** Weiterführendes (WUN-60): Links auf erlaubte Seiten */
  links?: BriefingLink[]
  caption?: string
  level?: NoteLevel
  from?: string
  cols?: string[]
  cells?: string[][]
}

export interface BriefingBlock {
  id: string
  t: BriefingBlockType
  /** Ausgeblendet = bleibt im Editor, erscheint nicht in der Ansicht */
  on: boolean
  /** Darstellung (siehe BLOCK_SPECS[t].lays) */
  lay?: string
  /** Sichtbarkeit (fehlt = alle, sofort, alle Teams, Gäste nur bei Feindlage/Auftrag/Absicht) */
  vis?: BlockVis
  d: BlockData
}

export interface BlockSpec {
  name: string
  desc: string
  group: BlockGroup
  /** Kommt (teilweise) live aus der Mission */
  live?: boolean
  /** Nur einmal je Briefing */
  once?: boolean
  /** Darstellungen [Schlüssel, Name, Erklärung]; die erste ist Standard */
  lays?: readonly (readonly [string, string, string])[]
  /** Eingabehilfe für den Haupttext */
  hint?: string
  /** Vorgaben für neue Bausteine */
  init: () => BlockData
  /** Neu durch Ticket (Kennzeichnung in der Bibliothek) */
  ticket?: string
}

const TEXT_LAYS = [['zeile', 'Zeile', 'Bezeichnung links, Text rechts'], ['absatz', 'Absatz', 'Überschrift über dem Text'], ['hervor', 'Hervorgehoben', 'Kasten mit Akzentleiste']] as const
const LAYS_ABSATZ_FIRST = [TEXT_LAYS[1], TEXT_LAYS[0], TEXT_LAYS[2]] as const
const LAYS_HERVOR_FIRST = [TEXT_LAYS[2], TEXT_LAYS[1], TEXT_LAYS[0]] as const

export const BLOCK_SPECS: Record<BriefingBlockType, BlockSpec> = {
  abschnitt: { name: 'Abschnitt', desc: 'Nummerierte Überschrift, Ebene 1 oder 2 („1. Lage“, „1.1 Feindlage“)', group: 'opord', init: () => ({ title: 'Neuer Abschnitt' }) },
  feind: { name: 'Feindlage', desc: 'Stärke, Ausrüstung, Verhalten', group: 'opord', lays: TEXT_LAYS, hint: 'Stärke, Ausrüstung, Verhalten, wahrscheinliche Absicht', init: () => ({ label: 'Feindlage', text: '', enemies: [] }) },
  eigene: { name: 'Eigene Lage', desc: 'Live aus der Slotliste + Text', group: 'opord', live: true, once: true, lays: TEXT_LAYS, hint: 'Ergänzung, z. B. Nachbareinheiten', init: () => ({ label: 'Eigene Lage', text: '' }) },
  zivil: { name: 'Zivile Lage', desc: 'Bevölkerung, NGOs, ROE-Bezug', group: 'opord', lays: TEXT_LAYS, hint: 'Zivilbevölkerung, NGOs, ROE-relevante Besonderheiten', init: () => ({ label: 'Zivile Lage', text: '' }) },
  gelaende: { name: 'Gelände, Zeit & Wetter', desc: 'Karte live, Uhrzeit, Wetter, Sicht', group: 'opord', live: true, once: true, lays: TEXT_LAYS, hint: 'Besonderheiten im Gelände', init: () => ({ label: 'Gelände & Wetter', text: '', time: '', weather: '', sight: '' }) },
  auftrag: { name: 'Auftrag', desc: 'Ein Satz, hervorgehoben', group: 'opord', once: true, lays: LAYS_HERVOR_FIRST, hint: 'Wer – macht was – wann – wo – wozu. Ein Satz.', init: () => ({ label: 'Auftrag', text: '' }) },
  absicht: { name: 'Absicht der Führung', desc: 'Absicht und Endzustand', group: 'opord', once: true, lays: TEXT_LAYS, hint: 'Absicht der Führung und gewünschter Endzustand', init: () => ({ label: 'Absicht', text: '' }) },
  ziele: { name: 'Ziele', desc: 'Haupt-, Neben- und Bonusziele', group: 'opord', init: () => ({ goals: [{ kind: 'haupt', text: '' }] }) },
  phasen: { name: 'Phasen', desc: 'Ablauf mit Auslöser, PLANOPS-Phase', group: 'opord', once: true, lays: [['leiste', 'Leiste', 'Phasen nebeneinander'], ['liste', 'Liste', 'Untereinander, mehr Platz für Text']], init: () => ({ phases: [{ name: 'Verlegen', trigger: '', text: '' }, { name: 'Durchführen', trigger: '', text: '' }, { name: 'Ausweichen', trigger: '', text: '' }] }) },
  tasks: { name: 'Aufträge an Teileinheiten', desc: 'Je Team aus der Slotliste', group: 'opord', live: true, once: true, init: () => ({ tasks: {} }) },
  kette: { name: 'Kommandokette', desc: 'Live: Zeus, Zugführer, Führer', group: 'opord', live: true, once: true, init: () => ({}) },
  funk: { name: 'Funkplan', desc: 'Live aus der Slotliste', group: 'opord', live: true, once: true, hint: 'z. B. Funkdisziplin, Meldeformat', init: () => ({ text: '' }) },
  codes: { name: 'Codewörter & Erkennung', desc: 'Codewort → Bedeutung', group: 'opord', once: true, hint: 'Erkennungszeichen, Meldewesen', init: () => ({ codes: [{ code: '', meaning: '' }], text: '' }) },
  roe: { name: 'Einsatzregeln (ROE)', desc: 'Waffenstatus + Regeln', group: 'opord', once: true, hint: 'z. B. Kein Beschuss von Gebäuden mit Zivilisten', init: () => ({ status: 'eng', text: '' }) },
  unterstuetzung: { name: 'Einsatzunterstützung', desc: 'Sanität, Versorgung + eigene Felder', group: 'einsatz', once: true, ticket: 'WUN-61', init: () => ({ rows: [{ label: 'Sanitätsdienst', text: '' }, { label: 'Versorgung', text: '' }] }) },
  fahrzeuge: { name: 'Fahrzeuge & Fuhrpark', desc: 'Aus dem Katalog oder Freitext', group: 'einsatz', ticket: 'WUN-59', lays: [['karten', 'Karten', 'Mit Bild, je Fahrzeug eine Karte'], ['tabelle', 'Tabelle', 'Kompakt, eine Zeile je Fahrzeug'], ['teams', 'Nach Teams', 'Gruppiert nach Zuordnung']], hint: 'z. B. Wo die Fahrzeuge stehen, wer fahren darf', init: () => ({ vehicles: [], text: '' }) },
  loadout: { name: 'Ausrüstung & Loadout', desc: 'Live: Loadout, DLC, Modset', group: 'einsatz', live: true, once: true, hint: 'z. B. Nachtsichtgeräte, Sonderausrüstung', init: () => ({ text: '' }) },
  ablauf: { name: 'Zeitplan des Abends', desc: 'Live aus dem Ablauf + eigene Zeilen', group: 'zeit', live: true, once: true, init: () => ({ steps: [] }) },
  regeln: { name: 'Missionsregeln', desc: 'Respawn, Leben, Ansicht …', group: 'zeit', init: () => ({ items: [] }) },
  checkliste: { name: 'Checkliste vor dem Start', desc: 'Abhakbar für jeden', group: 'zeit', init: () => ({ items: ['Modset aktuell?', 'Funkkanäle eingestellt'] }) },
  karte: { name: 'Lagekarte (PLANOPS)', desc: 'Platz der Karte im Briefing', group: 'medien', live: true, once: true, init: () => ({}) },
  bild: { name: 'Bild', desc: 'Eine Anlage mit Bildunterschrift', group: 'medien', lays: [['breit', 'Breit', 'Volle Breite'], ['halb', 'Halb', 'Halbe Breite, Text daneben']], init: () => ({ att: null, caption: '', text: '' }) },
  galerie: { name: 'Bildergruppe', desc: '2–6 Anlagen nebeneinander', group: 'medien', init: () => ({ title: 'Aufklärungsbilder', atts: [] }) },
  lesen: { name: 'Weiterführendes', desc: 'Links und Dokumente (PDF, Office)', group: 'medien', once: true, ticket: 'WUN-60', hint: 'z. B. Wozu die Unterlagen gut sind', init: () => ({ title: 'Further Reading', links: [], atts: [], text: '' }) },
  text: { name: 'Freitext', desc: 'Überschrift + Text', group: 'frei', lays: LAYS_ABSATZ_FIRST, hint: 'Beliebiger Text', init: () => ({ label: 'Überschrift', text: '' }) },
  felder: { name: 'Eigene Felder', desc: 'Beliebige Bezeichnung → Text', group: 'frei', init: () => ({ rows: [{ label: '', text: '' }] }) },
  hinweis: { name: 'Hinweis-Kasten', desc: 'Info, Wichtig oder Gefahr', group: 'frei', init: () => ({ level: 'wichtig', title: '', text: '' }) },
  funkspruch: { name: 'Funkspruch / Intro', desc: 'Story-Einstieg im Funk-Stil', group: 'frei', init: () => ({ from: 'HQ AN ALLE', text: '' }) },
  tabelle: { name: 'Tabelle', desc: 'Eigene Spalten und Zeilen', group: 'frei', init: () => ({ title: '', cols: ['Spalte 1', 'Spalte 2'], cells: [['', '']] }) },
  trenner: { name: 'Trennlinie', desc: 'Optische Pause', group: 'frei', init: () => ({}) },
}

/** Schnellknöpfe „Feld hinzufügen“ in der Einsatzunterstützung (WUN-61) */
export const SUPPORT_FIELDS = ['Sanitätsdienst', 'Versorgung', 'Artillerie', 'Mörser', 'Luftnahunterstützung (CAS)', 'Lufttransport', 'MEDEVAC', 'Pioniere', 'Aufklärung (UAV)', 'Logistik / Resupply', 'Fahrzeuge'] as const
export const RULE_QUICK = ['Kein Respawn', '1 Leben', 'Respawn in Wellen alle 15 min', 'Respawn nur an der Basis', 'Spectator nach dem Tod', 'Keine 3rd-Person-Ansicht', 'Kartenmarker nur Führung', 'Kein Funk für Tote'] as const
export const CHECK_QUICK = ['Modset aktuell?', 'Funkkanäle eingestellt', 'Loadout gespeichert', 'Im TeamSpeak im Einsatzkanal'] as const
export const WEATHER = ['Klar', 'Bewölkt', 'Regen', 'Nebel', 'Gewitter', 'Schnee', 'Sandsturm'] as const
export const GOAL_LABEL: Record<GoalKind, string> = { haupt: 'Hauptziel', neben: 'Nebenziel', bonus: 'Bonus' }
export const ROE_LABEL: Record<RoeStatus, { name: string, text: string }> = {
  frei: { name: 'Waffen frei', text: 'Feuer auf jedes nicht eindeutig eigene Ziel.' },
  eng: { name: 'Waffen eng', text: 'Feuer nur auf erkannte Feinde.' },
  halt: { name: 'Waffen halt', text: 'Feuer nur zur Selbstverteidigung oder auf Befehl.' },
}
export const NOTE_LABEL: Record<NoteLevel, string> = { info: 'Info', wichtig: 'Wichtig', gefahr: 'Gefahr' }

/* ------------------------------------------------------------------ Bereinigen */

const s = (v: unknown, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '')
const arr = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : [])
const obj = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
const oneOf = <T extends string>(v: unknown, list: readonly T[], dflt: T): T => (list.includes(v as T) ? v as T : dflt)
const uploadId = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null)
const ID = /^[a-z0-9]{1,16}$/i

export const isBlockType = (v: unknown): v is BriefingBlockType => (BRIEFING_BLOCK_TYPES as readonly unknown[]).includes(v)

/** Neue, zufällige Kennung (nur im Briefing eindeutig) */
export function blockId(): string {
  return Math.random().toString(36).slice(2, 10) || 'b0'
}

/** Inhalt eines Bausteins bereinigen: nur Felder seines Typs, Längen begrenzt */
export function normalizeBlockData(t: BriefingBlockType, v: unknown): BlockData {
  const o = obj(v)
  const d: BlockData = {}
  switch (t) {
    case 'abschnitt':
      d.title = s(o.title, 80)
      if (o.depth === 2) d.depth = 2
      break
    case 'feind':
    case 'eigene':
    case 'zivil':
    case 'gelaende':
    case 'auftrag':
    case 'absicht':
    case 'text':
      d.label = s(o.label, 80)
      d.text = s(o.text)
      if (t === 'feind') d.enemies = arr(o.enemies, 20).map(x => obj(x)).map(x => ({ unit: s(x.unit, 120), strength: s(x.strength, 60), equip: s(x.equip, 200), where: s(x.where, 120) }))
      if (t === 'gelaende') {
        d.time = s(o.time, 20)
        d.weather = s(o.weather, 40)
        d.sight = s(o.sight, 40)
      }
      break
    case 'ziele':
      d.goals = arr(o.goals, 20).map(x => obj(x)).map(x => ({ kind: oneOf<GoalKind>(x.kind, ['haupt', 'neben', 'bonus'], 'neben'), text: s(x.text, 500) }))
      break
    case 'phasen':
      d.phases = arr(o.phases, 20).map(x => obj(x)).map((x) => {
        const mapPhase = normalizeMapPhase(x.mapPhase)
        return { name: s(x.name, 200), trigger: s(x.trigger, 200), text: s(x.text, 2000), ...(mapPhase !== null ? { mapPhase } : {}) }
      })
      break
    case 'tasks': {
      const tasks: Record<string, string> = {}
      for (const [k, x] of Object.entries(obj(o.tasks)).slice(0, 60)) if (s(x)) tasks[k.slice(0, 32)] = s(x, 2000)
      d.tasks = tasks
      break
    }
    case 'unterstuetzung':
    case 'felder':
      d.rows = arr(o.rows, 20).map(x => obj(x)).map(x => ({ label: s(x.label, 80), text: s(x.text, 2000) }))
      break
    case 'codes':
      d.codes = arr(o.codes, 30).map(x => obj(x)).map(x => ({ code: s(x.code, 60), meaning: s(x.meaning, 300) }))
      d.text = s(o.text, 2000)
      break
    case 'roe':
      d.status = oneOf<RoeStatus>(o.status, ['frei', 'eng', 'halt'], 'eng')
      d.text = s(o.text, 2000)
      break
    case 'funk':
    case 'loadout':
      d.text = s(o.text, 2000)
      break
    case 'fahrzeuge':
      d.text = s(o.text, 2000)
      d.vehicles = arr(o.vehicles, 30).map(x => obj(x)).map((x) => {
        const n = Number(x.count)
        return {
          vid: uploadId(x.vid),
          name: s(x.name, 128),
          kind: isVehicleKind(x.kind) ? x.kind : 'rad',
          count: Number.isInteger(n) ? Math.min(99, Math.max(1, n)) : 1,
          assign: s(x.assign, 32) || VEHICLE_POOL,
          note: s(x.note, 200),
          ...(Array.isArray(x.arms) ? { arms: cleanMissionArms(x.arms) } : {}),
          ...(Array.isArray(x.std) && uploadId(x.vid) !== null ? { std: cleanVehicleArms(x.std) } : {}),
        }
      }).filter(v => v.vid !== null || v.name.trim())
      break
    case 'ablauf':
      d.steps = arr(o.steps, 12).map(x => obj(x)).map(x => ({ time: s(x.time, 12), text: s(x.text, 200) }))
      break
    case 'regeln':
    case 'checkliste':
      d.items = arr(o.items, 30).map(x => s(x, 300))
      break
    case 'bild':
      d.att = uploadId(o.att)
      d.caption = s(o.caption, 200)
      d.text = s(o.text, 2000)
      break
    case 'galerie':
      d.title = s(o.title, 80)
      d.atts = arr(o.atts, 6).map(uploadId).filter((x): x is number => x !== null)
      break
    case 'lesen':
      // Ungültige Links bleiben stehen (die Prüfliste meldet sie), ganz leere Zeilen fallen weg
      d.title = s(o.title, 80)
      d.links = arr(o.links, READING_MAX_LINKS).map(x => obj(x)).map(x => ({ title: s(x.title, 200), url: s(x.url, 2000) })).filter(x => x.title.trim() || x.url.trim())
      d.atts = [...new Set(arr(o.atts, 12).map(uploadId).filter((x): x is number => x !== null))]
      d.text = s(o.text, 2000)
      break
    case 'hinweis':
      d.level = oneOf<NoteLevel>(o.level, ['info', 'wichtig', 'gefahr'], 'wichtig')
      d.title = s(o.title, 120)
      d.text = s(o.text, 2000)
      break
    case 'funkspruch':
      d.from = s(o.from, 80)
      d.text = s(o.text, 2000)
      break
    case 'tabelle': {
      d.title = s(o.title, 120)
      d.cols = arr(o.cols, 8).map(x => s(x, 60))
      if (!d.cols.length) d.cols = ['Spalte 1']
      const n = d.cols.length
      d.cells = arr(o.cells, 30).map(r => Array.from({ length: n }, (_, i) => s(arr(r, 8)[i], 300)))
      break
    }
    case 'kette':
    case 'karte':
    case 'trenner':
      break
  }
  return d
}

/** Bausteinliste bereinigen: bekannte Typen, höchstens 40, „nur einmal“-Bausteine nur der erste, Kennungen eindeutig */
export function normalizeBlocks(v: unknown): BriefingBlock[] {
  const out: BriefingBlock[] = []
  const ids = new Set<string>()
  const once = new Set<BriefingBlockType>()
  for (const x of Array.isArray(v) ? v : []) {
    if (out.length >= BRIEFING_BLOCK_MAX) break
    const o = obj(x)
    if (!isBlockType(o.t)) continue
    const spec = BLOCK_SPECS[o.t]
    if (spec.once) {
      if (once.has(o.t)) continue
      once.add(o.t)
    }
    let id = typeof o.id === 'string' && ID.test(o.id) ? o.id : ''
    if (!id || ids.has(id)) id = `b${out.length}x${ids.size}`
    ids.add(id)
    const lays = spec.lays?.map(l => l[0]) ?? []
    const lay = lays.length ? oneOf(o.lay, lays, lays[0]!) : undefined
    const vis = normalizeBlockVis(o.vis, o.t)
    out.push({ id, t: o.t, on: o.on !== false, ...(lay ? { lay } : {}), ...(vis ? { vis } : {}), d: normalizeBlockData(o.t, o.d) })
  }
  return out
}

/** Neuer Baustein mit Vorgaben */
export function newBlock(t: BriefingBlockType, d: BlockData = {}): BriefingBlock {
  const spec = BLOCK_SPECS[t]
  const lay = spec.lays?.[0]?.[0]
  return { id: blockId(), t, on: true, ...(lay ? { lay } : {}), d: { ...spec.init(), ...d } }
}

/* ------------------------------------------------------------------ Leer, Titel, Texte */

const filled = (v: string | undefined) => !!v?.trim()

/**
 * Leer = erscheint nicht in der Ansicht. Live-Bausteine sind nie leer (sie zeigen Daten der Mission),
 * Abschnitte zählen als leer, wenn bis zum nächsten Abschnitt nichts Sichtbares folgt (das prüft die Ansicht).
 */
export function isBlockEmpty(b: BriefingBlock): boolean {
  const d = b.d
  switch (b.t) {
    case 'abschnitt': return !filled(d.title)
    case 'trenner': case 'kette': case 'funk': case 'eigene': case 'loadout': case 'ablauf': case 'karte': case 'tasks': case 'gelaende': case 'roe': return false
    case 'ziele': return !d.goals?.some(x => filled(x.text))
    case 'regeln': case 'checkliste': return !d.items?.some(filled)
    case 'phasen': return !d.phases?.some(p => filled(p.name) || filled(p.text))
    case 'unterstuetzung': case 'felder': return !d.rows?.some(r => filled(r.text))
    case 'codes': return !d.codes?.some(r => filled(r.code)) && !filled(d.text)
    case 'galerie': return !d.atts?.length
    case 'lesen': return !d.links?.some(l => filled(l.url)) && !d.atts?.length && !filled(d.text)
    case 'fahrzeuge': return !d.vehicles?.length && !filled(d.text)
    case 'tabelle': return !d.cells?.some(r => r.some(filled))
    case 'hinweis': case 'funkspruch': return !filled(d.text)
    case 'feind': return !filled(d.text) && !d.enemies?.some(e => filled(e.unit) || filled(e.equip))
    case 'bild': return !d.att
    default: return !filled(d.text)
  }
}

/** Anzeigename im Editor und in der Prüfliste */
export function blockTitle(b: BriefingBlock): string {
  const spec = BLOCK_SPECS[b.t]
  if (b.t === 'abschnitt') return b.d.title?.trim() || 'Abschnitt'
  if ((b.t === 'text' || b.t === 'hinweis' || b.t === 'tabelle' || b.t === 'galerie' || b.t === 'lesen') && (b.d.label || b.d.title)?.trim()) return `${spec.name} · ${(b.d.label || b.d.title)!.trim()}`
  return spec.name
}

/** Alle Freitexte der Bausteine (für offene Platzhalter) */
export function blockTexts(blocks: readonly BriefingBlock[]): string[] {
  const out: string[] = []
  for (const b of blocks) {
    const d = b.d
    out.push(d.title ?? '', d.label ?? '', d.text ?? '', d.caption ?? '', d.from ?? '')
    for (const e of d.enemies ?? []) out.push(e.unit, e.strength, e.equip, e.where)
    for (const g of d.goals ?? []) out.push(g.text)
    for (const p of d.phases ?? []) out.push(p.name, p.trigger, p.text)
    out.push(...Object.values(d.tasks ?? {}))
    for (const r of d.rows ?? []) out.push(r.text)
    for (const c of d.codes ?? []) out.push(c.meaning)
    out.push(...(d.items ?? []))
    for (const x of d.steps ?? []) out.push(x.text)
    for (const v of d.vehicles ?? []) out.push(v.note)
    for (const l of d.links ?? []) out.push(l.title)
    for (const r of d.cells ?? []) out.push(...r)
  }
  return out.filter(Boolean)
}

/* ------------------------------------------------------------------ Alte Felder */

/** Die Felder des bisherigen Briefings, abgeleitet aus den eingeschalteten Bausteinen */
export interface LegacyFields {
  feind?: string
  zivil?: string
  gelaende?: string
  auftrag?: string
  absicht?: string
  sanitaet?: string
  versorgung?: string
  codes?: string
  phasen: BriefingPhase[]
  tasks: Record<string, string>
}

const join = (list: (string | undefined)[]) => list.map(x => x?.trim() ?? '').filter(Boolean).join('\n\n')

export function deriveLegacy(blocks: readonly BriefingBlock[]): LegacyFields {
  const on = blocks.filter(b => b.on)
  const of = (t: BriefingBlockType) => on.filter(b => b.t === t)
  const rowText = (re: RegExp) => join(of('unterstuetzung').flatMap(b => (b.d.rows ?? []).filter(r => re.test(r.label)).map(r => r.text)))
  const out: LegacyFields = {
    feind: join(of('feind').map(b => join([b.d.text, (b.d.enemies ?? []).filter(e => e.unit || e.equip).map(e => [e.unit, e.strength, e.equip, e.where].filter(Boolean).join(', ')).join('\n')]))),
    zivil: join(of('zivil').map(b => b.d.text)),
    gelaende: join(of('gelaende').map(b => join([[b.d.time && `${b.d.time} Uhr`, b.d.weather, b.d.sight && `Sicht ${b.d.sight}`].filter(Boolean).join(' · '), b.d.text]))),
    auftrag: join(of('auftrag').map(b => b.d.text)),
    absicht: join(of('absicht').map(b => b.d.text)),
    sanitaet: rowText(/sanit/i),
    versorgung: rowText(/versorg/i),
    codes: join(of('codes').map(b => join([(b.d.codes ?? []).filter(c => c.code.trim()).map(c => `${c.code} – ${c.meaning}`).join('\n'), b.d.text]))),
    phasen: of('phasen').flatMap(b => b.d.phases ?? []).map(p => ({ ...p })),
    tasks: Object.assign({}, ...of('tasks').map(b => b.d.tasks ?? {})),
  }
  for (const k of ['feind', 'zivil', 'gelaende', 'auftrag', 'absicht', 'sanitaet', 'versorgung', 'codes'] as const) if (!out[k]) delete out[k]
  return out
}

/* ------------------------------------------------------------------ Aufbau-Vorlagen */

export const BUILTIN_LAYOUTS = ['opord', 'kurz', 'ausbildung', 'manoever', 'leer'] as const
export type BuiltinLayout = typeof BUILTIN_LAYOUTS[number]

export const BUILTIN_LAYOUT_INFO: Record<BuiltinLayout, { name: string, desc: string }> = {
  opord: { name: '5-Punkte-Befehl', desc: 'Lage, Auftrag, Durchführung, Einsatzunterstützung, Führung. Entspricht dem bisherigen Briefing.' },
  kurz: { name: 'Kurzbriefing', desc: 'Intro, Auftrag, Zeitplan, Fahrzeuge, Regeln, Funk. Gut für Offduty.' },
  ausbildung: { name: 'Ausbildung', desc: 'Lernziele, Ablauf, Ausrüstung, Checkliste.' },
  manoever: { name: 'Manöver', desc: 'Lage, Auftrag, Phasen, Regeln, Funk.' },
  leer: { name: 'Leer anfangen', desc: 'Nur die Bausteine, die du brauchst.' },
}

/** Standard-Vorlage je Missionstyp, solange im Adminpanel nichts anderes gewählt ist */
export const DEFAULT_LAYOUT_BY_TYPE: Record<EventType, string> = { main_event: 'opord', off_duty: 'kurz', drill: 'manoever', training: 'ausbildung' }

const sec = (title: string) => newBlock('abschnitt', { title })

export function builtinLayout(k: BuiltinLayout): BriefingBlock[] {
  switch (k) {
    case 'opord': return [
      sec('Lage'), newBlock('feind'), newBlock('eigene'), newBlock('zivil'), newBlock('gelaende'),
      sec('Auftrag'), newBlock('auftrag'),
      sec('Durchführung'), newBlock('absicht'), newBlock('phasen'), newBlock('tasks'),
      sec('Einsatzunterstützung'), newBlock('loadout'), newBlock('unterstuetzung'),
      sec('Führung & Fernmeldewesen'), newBlock('funk'), newBlock('codes'),
    ]
    case 'kurz': return [newBlock('funkspruch'), newBlock('auftrag'), newBlock('ablauf'), newBlock('fahrzeuge'), newBlock('regeln'), newBlock('funk')]
    case 'ausbildung': return [newBlock('hinweis', { level: 'info', title: 'Was du mitbringen musst' }), newBlock('ziele', { goals: [{ kind: 'haupt', text: '' }] }), newBlock('ablauf'), newBlock('loadout'), newBlock('checkliste')]
    case 'manoever': return [sec('Lage'), newBlock('feind'), newBlock('gelaende'), sec('Auftrag'), newBlock('auftrag'), newBlock('phasen'), sec('Regeln'), newBlock('roe'), newBlock('regeln'), newBlock('funk')]
    case 'leer': return []
  }
}

/** Eigene Aufbau-Vorlage: Bausteine ohne Texte (nur Aufbau, Bezeichnungen und Darstellung) */
export interface BriefingLayout { name: string, blocks: BriefingBlock[] }

/** Für eine Vorlage nur den Aufbau behalten: Überschriften, Bezeichnungen, Spalten, Feldnamen; Texte fallen weg */
export function layoutSkeleton(blocks: readonly BriefingBlock[]): BriefingBlock[] {
  return blocks.map((b) => {
    const d = b.d
    const keep: BlockData = { ...BLOCK_SPECS[b.t].init() }
    if (d.title !== undefined) keep.title = d.title
    if (d.label !== undefined) keep.label = d.label
    if (d.rows) keep.rows = d.rows.map(r => ({ label: r.label, text: '' }))
    if (d.cols) {
      keep.cols = [...d.cols]
      keep.cells = [d.cols.map(() => '')]
    }
    if (d.items && (b.t === 'regeln' || b.t === 'checkliste')) keep.items = [...d.items]
    if (d.level) keep.level = d.level
    if (d.status) keep.status = d.status
    if (d.from !== undefined) keep.from = d.from
    if (d.phases) keep.phases = d.phases.map(p => ({ name: p.name, trigger: p.trigger, text: '' }))
    if (d.goals) keep.goals = d.goals.map(g => ({ kind: g.kind, text: '' }))
    return { id: b.id, t: b.t, on: b.on, ...(b.lay ? { lay: b.lay } : {}), ...(b.vis ? { vis: { ...b.vis, teams: [...b.vis.teams] } } : {}), d: normalizeBlockData(b.t, keep) }
  })
}

/** Kopie einer Vorlage mit frischen Kennungen */
export function instantiateLayout(blocks: readonly BriefingBlock[]): BriefingBlock[] {
  return normalizeBlocks(blocks).map(b => ({ ...structuredCloneSafe(b), id: blockId() }))
}

const structuredCloneSafe = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

export const LAYOUT_LIMITS = { layouts: 30, name: 60 } as const

export function normalizeLayouts(v: unknown): BriefingLayout[] {
  const out: BriefingLayout[] = []
  for (const x of arr(v, LAYOUT_LIMITS.layouts)) {
    const o = obj(x)
    const name = s(o.name, LAYOUT_LIMITS.name).trim()
    if (!name || out.some(l => l.name === name)) continue
    out.push({ name, blocks: layoutSkeleton(normalizeBlocks(o.blocks)) })
  }
  return out
}

/** Standard-Vorlage je Missionstyp: eingebaute Kennung („opord“) oder „global:<Name>“ */
export function normalizeLayoutDefaults(v: unknown): Partial<Record<EventType, string>> {
  const o = obj(v)
  const out: Partial<Record<EventType, string>> = {}
  for (const k of Object.keys(DEFAULT_LAYOUT_BY_TYPE) as EventType[]) {
    const x = s(o[k], LAYOUT_LIMITS.name + 7)
    if ((BUILTIN_LAYOUTS as readonly string[]).includes(x) || x.startsWith('global:')) out[k] = x
  }
  return out
}

/** Bausteine einer Vorlage nach Schlüssel („opord“, „global:Name“, „own:Name“); unbekannt = 5-Punkte-Befehl */
export function layoutBlocks(key: string, layouts: { global: readonly BriefingLayout[], own: readonly BriefingLayout[] }): BriefingBlock[] {
  if ((BUILTIN_LAYOUTS as readonly string[]).includes(key)) return builtinLayout(key as BuiltinLayout)
  const [scope, ...rest] = key.split(':')
  const name = rest.join(':')
  const l = (scope === 'own' ? layouts.own : layouts.global).find(x => x.name === name)
  return l ? instantiateLayout(l.blocks) : builtinLayout('opord')
}

/* ------------------------------------------------------------------ Altes Briefing → Bausteine */

export type LegacyInput = Partial<LegacyFields> & { reading?: BriefingLink[] }

/** Bisheriges Briefing als 5-Punkte-Vorlage mit den vorhandenen Texten (nichts geht verloren) */
export function legacyToBlocks(b: LegacyInput): BriefingBlock[] {
  const blocks = builtinLayout('opord')
  const set = (t: BriefingBlockType, d: BlockData) => {
    const x = blocks.find(y => y.t === t)
    if (x) x.d = { ...x.d, ...d }
  }
  set('feind', { text: b.feind ?? '' })
  set('zivil', { text: b.zivil ?? '' })
  set('gelaende', { text: b.gelaende ?? '' })
  set('auftrag', { text: b.auftrag ?? '' })
  set('absicht', { text: b.absicht ?? '' })
  set('phasen', { phases: (b.phasen ?? []).map(p => ({ ...p })) })
  set('tasks', { tasks: { ...b.tasks } })
  set('unterstuetzung', { rows: [{ label: 'Sanitätsdienst', text: b.sanitaet ?? '' }, { label: 'Versorgung', text: b.versorgung ?? '' }] })
  set('codes', { codes: [], text: b.codes ?? '' })
  if (b.reading?.length) blocks.push(newBlock('lesen', { links: b.reading.map(l => ({ ...l })) }))
  return blocks
}

/* ------------------------------------------------------------------ Prüfliste */

export interface BriefingIssue {
  /** error sperrt das Speichern, warn ist nur ein Hinweis */
  level: 'error' | 'warn'
  text: string
  /** Baustein, auf den sich der Punkt bezieht */
  id?: string
  /** empty: Baustein leer (die Prüfliste fasst diese Hinweise zu einer Zeile zusammen) */
  kind?: 'empty'
}

export function briefingIssues(blocks: readonly BriefingBlock[], ctx: {
  type?: EventType | null
  attachments?: readonly number[]
  /** Fahrzeugkatalog (Name, DLC) und Pflicht-DLCs der Mission: Hinweis bei fehlendem DLC */
  vehicles?: readonly { id: number, name: string, dlc: string | null }[]
  missionDlcs?: readonly string[]
} = {}): BriefingIssue[] {
  const out: BriefingIssue[] = []
  if (ctx.type === 'main_event') {
    const a = blocks.find(b => b.t === 'auftrag')
    if (!a || !a.on || isBlockEmpty(a)) out.push({ level: 'error', text: 'Hauptevent ohne Auftrag: Baustein „Auftrag“ fehlt, ist ausgeblendet oder leer.', ...(a ? { id: a.id } : {}) })
  }
  if (blocks.length > BRIEFING_BLOCK_MAX) out.push({ level: 'error', text: `Höchstens ${BRIEFING_BLOCK_MAX} Bausteine.` })
  const att = ctx.attachments ? new Set(ctx.attachments) : null
  for (const b of blocks) {
    if (!b.on) continue
    if (b.t !== 'abschnitt' && isBlockEmpty(b)) out.push({ level: 'warn', text: `„${blockTitle(b)}“ ist leer und wird nicht angezeigt.`, id: b.id, kind: 'empty' })
    if (att && b.t === 'bild' && b.d.att && !att.has(b.d.att)) out.push({ level: 'warn', text: `„${blockTitle(b)}“: Die Anlage gibt es nicht mehr.`, id: b.id })
    if (b.t === 'lesen') {
      ;(b.d.links ?? []).forEach((l, i) => {
        const e = l.url.trim() || l.title.trim() ? readingLinkError(l.url) : ''
        if (e) out.push({ level: 'error', text: `„${blockTitle(b)}“, Link ${i + 1}: ${e}`, id: b.id })
      })
      if (att && b.d.atts?.some(x => !att.has(x))) out.push({ level: 'warn', text: `„${blockTitle(b)}“: Mindestens eine Datei gibt es nicht mehr.`, id: b.id })
    }
    if (att && b.t === 'galerie' && b.d.atts?.some(x => !att.has(x))) out.push({ level: 'warn', text: `„${blockTitle(b)}“: Mindestens eine Anlage gibt es nicht mehr.`, id: b.id })
    if (b.t === 'fahrzeuge' && ctx.vehicles) {
      for (const x of b.d.vehicles ?? []) {
        const v = x.vid ? ctx.vehicles.find(y => y.id === x.vid) : null
        if (x.vid && !v) out.push({ level: 'warn', text: 'Ein Fahrzeug gibt es im Katalog nicht mehr.', id: b.id })
        else if (v?.dlc && ctx.missionDlcs && !ctx.missionDlcs.includes(v.dlc)) out.push({ level: 'warn', text: `${v.name} braucht DLC „${v.dlc}“, die Mission hat ihn nicht als Pflicht-DLC.`, id: b.id })
      }
    }
  }
  return out
}

/* ------------------------------------------------------------------ Ansicht: Abschnitte und Nummern */

export interface BlockSection {
  /** Nummer des Abschnitts auf seiner Ebene (1, 2, …); 0 = Bausteine vor dem ersten Abschnitt */
  n: number
  /** Ebene: 1 = „1.“, 2 = Unterabschnitt „1.1“ */
  lvl: 1 | 2
  /** Angezeigte Nummer: „1.“ bzw. „1.1“ (leer ohne Überschrift) */
  num: string
  head: BriefingBlock | null
  /** Bausteine mit Buchstaben a), b) … (nur unter einer Überschrift, je Überschrift neu ab a) */
  items: { b: BriefingBlock, letter: string }[]
}

/** Ebene eines Abschnitt-Bausteins */
export const sectionLevel = (b: Pick<BriefingBlock, 't' | 'd'>): 1 | 2 => (b.t === 'abschnitt' && b.d.depth === 2 ? 2 : 1)

/**
 * Nummern wie in Word: Ebene 1 zählt 1., 2., …; Ebene 2 darunter 1.1, 1.2, …
 * Eine Ebene 2 vor dem ersten Abschnitt der Ebene 1 zählt als Ebene 1.
 * Liefert je Abschnitt-ID Nummer und tatsächliche Ebene.
 */
export function sectionNumbers(heads: readonly Pick<BriefingBlock, 'id' | 't' | 'd'>[]): Map<string, { num: string, lvl: 1 | 2, n: number }> {
  const m = new Map<string, { num: string, lvl: 1 | 2, n: number }>()
  let n = 0
  let k = 0
  for (const b of heads) {
    if (b.t !== 'abschnitt') continue
    if (sectionLevel(b) === 2 && n > 0) m.set(b.id, { num: `${n}.${++k}`, lvl: 2, n: k })
    else {
      k = 0
      m.set(b.id, { num: `${++n}.`, lvl: 1, n })
    }
  }
  return m
}

/**
 * Sichtbare Bausteine in Abschnitte teilen; Abschnitte ohne Inhalt fallen weg, außer `keepEmpty` (Vorschau).
 * Ein Abschnitt der Ebene 1 ohne eigenen Inhalt bleibt, wenn ein Unterabschnitt darunter Inhalt hat.
 */
export function blockSections(blocks: readonly BriefingBlock[], keepEmpty = false): BlockSection[] {
  const out: BlockSection[] = []
  let cur: BlockSection = { n: 0, lvl: 1, num: '', head: null, items: [] }
  for (const b of blocks) {
    if (b.t === 'abschnitt') {
      if (cur.head || cur.items.length) out.push(cur)
      cur = { n: 0, lvl: sectionLevel(b), num: '', head: b, items: [] }
      continue
    }
    cur.items.push({ b, letter: '' })
  }
  if (cur.head || cur.items.length) out.push(cur)
  // tatsächliche Ebene vor dem Ausdünnen (Ebene 2 ganz vorn zählt als 1)
  const pre = sectionNumbers(out.flatMap(x => (x.head ? [x.head] : [])))
  for (const x of out) if (x.head) x.lvl = pre.get(x.head.id)?.lvl ?? 1
  const kept = out.filter((x, i) => {
    if (keepEmpty || x.items.length) return true
    if (!x.head || x.lvl !== 1) return false
    for (let j = i + 1; j < out.length && out[j]!.head && out[j]!.lvl === 2; j++) if (out[j]!.items.length) return true
    return false
  })
  // Nummern nach dem Ausdünnen neu vergeben, Buchstaben nur für Bausteine mit eigener Zeile/Überschrift
  const nums = sectionNumbers(kept.flatMap(x => (x.head ? [x.head] : [])))
  for (const x of kept) {
    const h = x.head ? nums.get(x.head.id) : undefined
    if (h) Object.assign(x, { n: h.n, num: h.num, lvl: h.lvl })
    let l = 0
    for (const it of x.items) it.letter = x.head && it.b.t !== 'trenner' && it.b.t !== 'funkspruch' && it.b.t !== 'hinweis' && it.b.t !== 'bild' ? `${String.fromCharCode(97 + l++)})` : ''
  }
  return kept
}

/* ------------------------------------------------------------------ Sichtbarkeit je Baustein */

/** Wer: alle Mitglieder, nur Teilnehmer, nur Führung, nur Zeus/Leitung */
export const BLOCK_VIS_WHO = ['alle', 'teilnehmer', 'fuehrung', 'zeus'] as const
export type BlockVisWho = typeof BLOCK_VIS_WHO[number]
/** Ab wann: sofort, ab 1st UP, ab 2nd UP, ab Missionsbeginn */
export const BLOCK_VIS_FROM = ['sofort', 'up1', 'up2', 'beginn'] as const
export type BlockVisFrom = typeof BLOCK_VIS_FROM[number]

export const BLOCK_VIS_WHO_LABEL: Record<BlockVisWho, string> = { alle: 'Alle', teilnehmer: 'Teilnehmer', fuehrung: 'Führung', zeus: 'Nur Zeus' }
export const BLOCK_VIS_FROM_LABEL: Record<BlockVisFrom, string> = { sofort: 'Sofort', up1: 'Ab 1st UP', up2: 'Ab 2nd UP', beginn: 'Ab Beginn' }

export interface BlockVis {
  who: BlockVisWho
  from: BlockVisFrom
  /** Nur diese Teams (Gruppen-Schlüssel der Slotliste); leer = alle */
  teams: string[]
  /** Auch in der öffentlichen Gastansicht */
  gast: boolean
}

/** Gliederung: folgt in der Gastansicht dem Inhalt darunter */
const STRUCTURE: readonly BriefingBlockType[] = ['abschnitt', 'trenner']

/** Bausteine, die die Gastansicht ohne Einstellung zeigt (wie bisher Lage, Auftrag, Absicht) */
const GUEST_DEFAULT: readonly BriefingBlockType[] = ['feind', 'auftrag', 'absicht']

export function defaultBlockVis(t: BriefingBlockType): BlockVis {
  return { who: 'alle', from: 'sofort', teams: [], gast: GUEST_DEFAULT.includes(t) }
}

/** Live-Bausteine zeigen Daten der Mission (Namen, Funk, Slots) und gehen nie an Gäste */
export function guestAllowed(t: BriefingBlockType): boolean {
  return !BLOCK_SPECS[t].live && t !== 'bild' && t !== 'galerie' && t !== 'fahrzeuge' && t !== 'lesen'
}

/** Sichtbarkeit eines Bausteins, immer vollständig */
export function blockVis(b: Pick<BriefingBlock, 't' | 'vis'>): BlockVis {
  return b.vis ?? defaultBlockVis(b.t)
}

/** Gespeichert wird `vis` nur, wenn es von der Vorgabe abweicht */
export function normalizeBlockVis(v: unknown, t: BriefingBlockType): BlockVis | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Record<string, unknown>
  const def = defaultBlockVis(t)
  const teams = [...new Set((Array.isArray(o.teams) ? o.teams : []).filter((x): x is string => typeof x === 'string' && /^[\w:-]{1,40}$/.test(x)))].slice(0, 30)
  const vis: BlockVis = {
    who: oneOf(o.who, BLOCK_VIS_WHO, def.who),
    from: oneOf(o.from, BLOCK_VIS_FROM, def.from),
    teams,
    gast: guestAllowed(t) && (typeof o.gast === 'boolean' ? o.gast : def.gast),
  }
  return vis.who === def.who && vis.from === def.from && !vis.teams.length && vis.gast === def.gast ? undefined : vis
}

export function isBlockVisDefault(b: Pick<BriefingBlock, 't' | 'vis'>): boolean {
  return !normalizeBlockVis(b.vis, b.t)
}

/** Kurzer Text für die Markierung, z. B. „Führung · ab 1st UP · 2 Teams“; leer = für alle sofort */
export function blockVisLabel(b: Pick<BriefingBlock, 't' | 'vis'>, teamName: (key: string) => string = k => k): string {
  const v = blockVis(b)
  const parts: string[] = []
  if (v.who !== 'alle') parts.push(BLOCK_VIS_WHO_LABEL[v.who])
  if (v.from !== 'sofort') parts.push(BLOCK_VIS_FROM_LABEL[v.from])
  if (v.teams.length) parts.push(v.teams.length === 1 ? teamName(v.teams[0]!) : `${v.teams.length} Teams`)
  return parts.join(' · ')
}

/** Wer schaut: Mitglied in der Einsatzseite oder Gast in der öffentlichen Ansicht */
export interface BlockViewer {
  guest: boolean
  /** Leitung der Mission (Zeus, Ersteller, „Alle Missionen verwalten“): sieht alles */
  all: boolean
  participant: boolean
  lead: boolean
  /** Team (Gruppen-Schlüssel) des eigenen Slots */
  team: string | null
  /** Führungsgruppe (Zugtrupp): sieht Bausteine aller Teams */
  allTeams: boolean
  now: Date
  ups: readonly (Date | null | undefined)[]
  startsAt: Date
}

/** Ab-Zeitpunkt erreicht? Fehlt der UP, gilt der Baustein sofort */
export function blockVisOpen(from: BlockVisFrom, now: Date, ups: readonly (Date | null | undefined)[], startsAt: Date): boolean {
  const at = from === 'up1' ? ups[0] : from === 'up2' ? ups[1] : from === 'beginn' ? startsAt : null
  return !at || now.getTime() >= at.getTime()
}

export function blockVisibleTo(b: Pick<BriefingBlock, 't' | 'vis'>, w: BlockViewer): boolean {
  const v = blockVis(b)
  if (w.guest && STRUCTURE.includes(b.t) && !b.vis) return true
  if (w.guest) return v.gast && guestAllowed(b.t) && v.who === 'alle' && !v.teams.length && blockVisOpen(v.from, w.now, w.ups, w.startsAt)
  if (w.all) return true
  if (v.who === 'zeus') return false
  if (v.who === 'fuehrung' && !w.lead) return false
  if (v.who === 'teilnehmer' && !w.participant && !w.lead) return false
  if (v.teams.length && !w.allTeams && !(w.team && v.teams.includes(w.team))) return false
  return blockVisOpen(v.from, w.now, w.ups, w.startsAt)
}

/**
 * Bausteine für einen Betrachter: Verborgenes fällt weg, Abschnitte ohne sichtbaren Inhalt danach ebenfalls.
 * `withheld` nennt die Arten, die der Betrachter nicht sieht (die Seitenspalte zeigt sie dann auch nicht).
 */
export function blocksForViewer(blocks: readonly BriefingBlock[], w: BlockViewer): { blocks: BriefingBlock[], withheld: BriefingBlockType[] } {
  const keep = blocks.filter(b => blockVisibleTo(b, w))
  const withheld = [...new Set(blocks.filter(b => b.on && !keep.includes(b) && !STRUCTURE.includes(b.t)).map(b => b.t))]
  const hadContent = (i: number, list: readonly BriefingBlock[]) => {
    for (let j = i + 1; j < list.length && list[j]!.t !== 'abschnitt'; j++) if (list[j]!.on) return true
    return false
  }
  // Abschnitt nur weglassen, wenn darunter im Original etwas stand und jetzt nichts mehr übrig ist
  const out = keep.filter((b) => {
    if (b.t !== 'abschnitt') return true
    const oi = blocks.indexOf(b)
    return (!w.guest && !hadContent(oi, blocks)) || hadContent(keep.indexOf(b), keep)
  })
  return { blocks: out, withheld }
}

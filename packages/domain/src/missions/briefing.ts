import { type BriefingBlock, type BriefingLayout, blockTexts, deriveLegacy, normalizeBlocks, normalizeLayoutDefaults, normalizeLayouts } from './briefing-blocks.ts'
import type { EventType } from './event.ts'
import type { RadioPlanNet } from './radio.ts'
import { type BriefingMap, normalizeBriefingMap, normalizeMapPhase } from './tacmap.ts'
import { type GroupDef, groupCategory, groupShortName } from './types.ts'

/*
 * Briefing / OPORD nach dem 5-Punkte-Befehl (ME-24 bis ME-26): Lage, Auftrag, Durchführung, Einsatzunterstützung,
 * Führung & Fernmeldewesen. Freitexte dürfen Platzhalter wie [Karte] enthalten; bekannte werden beim Anzeigen
 * ersetzt, unbekannte bleiben stehen und zählen im Entwurf als offen.
 */

/** `mapPhase`: Nummer der Phase in PLANOPS (Lagekarte), leer = Gesamtkarte */
export interface BriefingPhase { name: string, trigger: string, text: string, mapPhase?: number | null }

export interface Briefing {
  feind?: string
  zivil?: string
  gelaende?: string
  auftrag?: string
  absicht?: string
  sanitaet?: string
  versorgung?: string
  codes?: string
  phasen?: BriefingPhase[]
  /** Auftrag je Team (Gruppenkennung → Text) */
  tasks?: Record<string, string>
  /** Kanal/Frequenz je Netz */
  nets?: Record<string, string>
  /** Funkgerät je Netz */
  radio?: Record<string, string>
  /** Lagekarte aus PLANOPS */
  map?: BriefingMap
  /**
   * Briefing-Baukasten (WUN-62): Bausteine in eigener Reihenfolge. Wenn gesetzt, sind die Textfelder, Phasen und
   * Aufträge oben daraus abgeleitet (deriveLegacy) und werden beim Speichern überschrieben.
   */
  blocks?: BriefingBlock[]
  /** Further Reading (WUN-60): weiterführende Links, nur auf erlaubte Seiten */
  reading?: BriefingLink[]
}

/*
 * Further Reading (WUN-60): Links mit Titel unter dem Befehl, z. B. auf ein PDF in der EUDEF-Cloud oder ein Google-Dokument.
 * Erlaubt sind nur https-Adressen auf cloud.eudef.eu sowie google.com und seinen Unterdomains (docs., drive., …).
 */
export interface BriefingLink { title: string, url: string }

export const READING_MAX_LINKS = 20
export const READING_HOSTS_TEXT = 'cloud.eudef.eu oder *.google.com'

/** Darf der Host verlinkt werden? cloud.eudef.eu genau, google.com samt Unterdomains */
export function readingHostAllowed(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, '')
  return h === 'cloud.eudef.eu' || h === 'google.com' || h.endsWith('.google.com')
}

/** Fehlertext für eine Adresse, '' = in Ordnung */
export function readingLinkError(url: string): string {
  const raw = url.trim()
  if (!raw) return 'Bitte eine Adresse eintragen.'
  let u: URL
  try {
    u = new URL(raw)
  }
  catch {
    return 'Keine gültige Adresse (mit https:// beginnen).'
  }
  if (u.protocol !== 'https:') return 'Nur https-Adressen.'
  if (u.username || u.password) return 'Adressen mit Zugangsdaten sind nicht erlaubt.'
  if (!readingHostAllowed(u.hostname)) return `Nur Links auf ${READING_HOSTS_TEXT}.`
  return ''
}

/** Prüfung beim Speichern: Fehler je Zeile („Link 2: …“); ganz leere Zeilen zählen nicht */
export function briefingReadingErrors(v: unknown): string[] {
  if (v === undefined || v === null) return []
  if (!Array.isArray(v)) return ['Further Reading: ungültige Angaben.']
  const out: string[] = []
  if (v.length > READING_MAX_LINKS) out.push(`Further Reading: höchstens ${READING_MAX_LINKS} Links.`)
  v.slice(0, READING_MAX_LINKS).forEach((x, i) => {
    const o = (x ?? {}) as Record<string, unknown>
    const url = typeof o.url === 'string' ? o.url : ''
    const title = typeof o.title === 'string' ? o.title : ''
    if (!url.trim() && !title.trim()) return
    const e = readingLinkError(url)
    if (e) out.push(`Further Reading, Link ${i + 1}: ${e}`)
  })
  return out
}

/** Nur gültige Links behalten; ohne Titel gilt der Host als Titel */
function normalizeReading(v: unknown): BriefingLink[] {
  if (!Array.isArray(v)) return []
  const out: BriefingLink[] = []
  for (const x of v.slice(0, READING_MAX_LINKS)) {
    const o = (x ?? {}) as Record<string, unknown>
    const url = typeof o.url === 'string' ? o.url.trim().slice(0, 2000) : ''
    if (readingLinkError(url)) continue
    const u = new URL(url)
    const title = (typeof o.title === 'string' ? o.title.trim().slice(0, 200) : '') || u.hostname
    out.push({ title, url: u.href })
  }
  return out
}

export const BRIEFING_TEXT_FIELDS = ['feind', 'zivil', 'gelaende', 'auftrag', 'absicht', 'sanitaet', 'versorgung', 'codes'] as const

const str = (v: unknown, max = 4000) => typeof v === 'string' ? v.slice(0, max) : ''
const strMap = (v: unknown): Record<string, string> => {
  const out: Record<string, string> = {}
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v).slice(0, 60)) out[k.slice(0, 32)] = str(x, 2000)
  return out
}

/** Eingabe bereinigen (nur bekannte Felder, Längen begrenzt) */
export function normalizeBriefing(v: unknown): Briefing {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const b: Briefing = {}
  for (const k of BRIEFING_TEXT_FIELDS) if (str(o[k])) b[k] = str(o[k])
  const ph = Array.isArray(o.phasen) ? o.phasen.slice(0, 20) : []
  b.phasen = ph.map((p) => {
    const x = (p ?? {}) as Record<string, unknown>
    const mapPhase = normalizeMapPhase(x.mapPhase)
    return { name: str(x.name, 200), trigger: str(x.trigger, 200), text: str(x.text, 2000), ...(mapPhase !== null ? { mapPhase } : {}) }
  })
  b.tasks = strMap(o.tasks)
  b.nets = strMap(o.nets)
  b.radio = strMap(o.radio)
  const map = normalizeBriefingMap(o.map)
  if (map) b.map = map
  const reading = normalizeReading(o.reading)
  if (reading.length) b.reading = reading
  if (Array.isArray(o.blocks)) {
    const blocks = normalizeBlocks(o.blocks)
    const legacy = deriveLegacy(blocks)
    for (const k of BRIEFING_TEXT_FIELDS) {
      if (legacy[k]) b[k] = legacy[k]
      else delete b[k]
    }
    b.phasen = legacy.phasen
    b.tasks = legacy.tasks
    b.blocks = blocks
    // Baustein „Weiterführendes“ (WUN-60/62): seine gültigen Links sind das Further Reading; ohne Baustein bleibt das Feld
    const lesen = blocks.filter(x => x.t === 'lesen')
    if (lesen.length) {
      const links = normalizeReading(lesen.filter(x => x.on).flatMap(x => x.d.links ?? []))
      if (links.length) b.reading = links
      else delete b.reading
    }
  }
  return b
}

const TOKEN = /\[([^[\]\n]{1,40})\]/g

/** Platzhalter ersetzen; unbekannte oder leere bleiben stehen */
export function resolvePlaceholders(text: string, vars: ReadonlyMap<string, string>): string {
  return text.replace(TOKEN, (m, k: string) => vars.get(k.trim().toLowerCase()) || m)
}

export interface BriefingVarGroup { title: string, items: { name: string, value: string }[] }

export interface BriefingVarInput {
  title: string
  typeLabel: string
  map: string
  date: string
  start: string
  end: string
  up1: string
  up2: string
  loadout: string
  dlcs: string[]
  zeus: string[]
  builder: string
  platoonLead: string
  /** Führer je Gruppenkennung */
  leads: Record<string, string>
  ownForces: string
  yesCount: number
  groups: readonly GroupDef[]
  briefing: Briefing
  /** Funkplan aus der Slotliste; ohne ihn kommen die Frequenzen aus dem Briefing (alte Missionen) */
  radio?: readonly RadioPlanNet[] | null
}

export function briefingVars(i: BriefingVarInput): BriefingVarGroup[] {
  const nets = i.briefing.nets ?? {}
  const inf = i.groups.filter(g => g.mode !== 'off' && groupCategory(g) === 'inf')
  const infSup = i.groups.filter(g => g.mode !== 'off' && groupCategory(g) !== 'lead')
  return [
    { title: 'Mission', items: [['Mission', i.title], ['Typ', i.typeLabel], ['Karte', i.map], ['Datum', i.date], ['Beginn', i.start], ['Ende', i.end], ['1st UP', i.up1], ['2nd UP', i.up2], ['Loadout', i.loadout], ['DLC', i.dlcs.length ? i.dlcs.join(', ') : 'kein DLC']] },
    { title: 'Führung', items: [['Hauptzeus', i.zeus[0] ?? ''], ['Zeus', i.zeus.join(', ')], ['Missionsbauer', i.builder], ['Zugführer', i.platoonLead], ...inf.map(g => [`Führer ${groupShortName(g.name)}`, i.leads[g.key] ?? ''])] },
    {
      title: 'Funk',
      items: i.radio
        ? i.radio.map(n => [`Frequenz ${n.kind === 'lr' ? n.name : n.call}`, n.display])
        : [['Frequenz/Kanal Kommando', nets.cmd ?? ''], ['Frequenz/Kanal Zug', nets.zug ?? ''], ...infSup.map(g => [`Frequenz/Kanal ${groupShortName(g.name)}`, nets[g.key] ?? ''])],
    },
    { title: 'Lage', items: [['Eigene Kräfte', i.ownForces], ['Zusagen', i.yesCount ? `${i.yesCount} Spieler` : '']] },
  ].map(gr => ({ title: gr.title, items: (gr.items as string[][]).map(([name, value]) => ({ name: name!, value: value ?? '' })) }))
}

export function varMap(groups: readonly BriefingVarGroup[]): { values: Map<string, string>, known: Set<string> } {
  const values = new Map<string, string>()
  const known = new Set<string>()
  for (const g of groups) {
    for (const it of g.items) {
      const k = it.name.toLowerCase()
      known.add(k)
      if (it.value) values.set(k, it.value)
    }
  }
  return { values, known }
}

/** Alle Freitexte eines Briefings */
export function briefingTexts(b: Briefing): string[] {
  if (b.blocks) return blockTexts(b.blocks)
  const out: string[] = BRIEFING_TEXT_FIELDS.map(k => b[k] ?? '')
  for (const p of b.phasen ?? []) out.push(p.name, p.trigger, p.text)
  out.push(...Object.values(b.tasks ?? {}))
  return out.filter(Boolean)
}

/**
 * Offene Platzhalter: `manual` = unbekannt (muss man selbst ersetzen), `pending` = bekannt, aber noch leer
 * (füllt sich z. B. mit der Besetzung).
 */
export function openPlaceholders(b: Briefing, vars: { values: ReadonlyMap<string, string>, known: ReadonlySet<string> }): { manual: string[], pending: string[] } {
  const manual: string[] = []
  const pending: string[] = []
  for (const t of briefingTexts(b)) {
    for (const m of t.matchAll(TOKEN)) {
      const k = m[1]!.trim().toLowerCase()
      if (vars.values.has(k)) continue
      const list = vars.known.has(k) ? pending : manual
      if (!list.includes(m[0])) list.push(m[0])
    }
  }
  return { manual, pending }
}

export interface RadioNet { key: string, net: string, radio: string, channel: string, lead: string }

const SUP_NETS: Record<string, string> = { sierra: 'Truppnetz', lima: 'Fahrzeugnetz', papa: 'Fahrzeugnetz', oscar: 'Fahrzeugnetz', november: 'Luftnetz', echo: 'Luftnetz' }

/** Funknetze: Kommando, Zug, je Infanterie-Gruppe ein Gruppennetz, Unterstützung nach Art */
export function radioNets(groups: readonly GroupDef[], b: Briefing, defaultRadio: string, leads: { zeus?: string, platoon?: string, groups?: Record<string, string> } = {}): RadioNet[] {
  const active = groups.filter(g => g.mode !== 'off')
  const base = [
    { key: 'cmd', net: 'Kommandonetz', lead: leads.zeus || '—' },
    { key: 'zug', net: 'Zugnetz Foxtrott', lead: leads.platoon || 'offen' },
    ...active.filter(g => groupCategory(g) === 'inf').map(g => ({ key: g.key, net: `${groupShortName(g.name)} (Gruppennetz)`, lead: leads.groups?.[g.key] || 'offen' })),
    ...active.filter(g => groupCategory(g) === 'sup').map(g => ({ key: g.key, net: `${groupShortName(g.name)} (${SUP_NETS[g.key] ?? 'Gruppennetz'})`, lead: leads.groups?.[g.key] || 'offen' })),
  ]
  return base.map(n => ({ ...n, radio: b.radio?.[n.key] || defaultRadio, channel: b.nets?.[n.key] ?? '' }))
}

/*
 * Textbausteine und Phasen-Vorlagen im Briefing-Editor. Es gibt einen Satz „für alle“ (Adminpanel, ohne Eintrag
 * die Demo-Vorgaben unten) und je Mitglied einen eigenen Satz. Der Editor zeigt beide nebeneinander.
 */
export type BriefingTextField = typeof BRIEFING_TEXT_FIELDS[number]
export interface BriefingBlockTemplate { field: BriefingTextField, label: string, text: string }
export interface BriefingPhaseTemplate { name: string, phases: BriefingPhase[] }
export interface BriefingTemplates {
  blocks: BriefingBlockTemplate[]
  phases: BriefingPhaseTemplate[]
  /** Aufbau-Vorlagen des Baukastens (WUN-62), nur Aufbau ohne Texte */
  layouts?: BriefingLayout[]
  /** Nur im Satz „für alle“: Standard-Vorlage je Missionstyp („opord“ oder „global:<Name>“) */
  layoutDefaults?: Partial<Record<EventType, string>>
}

/** Feldnamen für Verwaltung und Editor */
export const BRIEFING_FIELD_LABELS: Record<BriefingTextField, string> = {
  feind: 'Feindlage',
  zivil: 'Zivile Lage',
  gelaende: 'Gelände, Zeit & Wetter',
  auftrag: 'Auftrag',
  absicht: 'Absicht der Führung',
  sanitaet: 'Sanitätsdienst',
  versorgung: 'Versorgung',
  codes: 'Codewörter & Erkennung',
}

export const BRIEFING_TEMPLATE_LIMITS = { blocks: 200, phaseTemplates: 50, phases: 20, label: 60 } as const

const isField = (v: unknown): v is BriefingTextField => (BRIEFING_TEXT_FIELDS as readonly unknown[]).includes(v)

/** Eingabe bereinigen: unbekannte Felder und leere Einträge fallen weg, Längen begrenzt */
export function normalizeBriefingTemplates(v: unknown): BriefingTemplates {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const L = BRIEFING_TEMPLATE_LIMITS
  const blocks: BriefingBlockTemplate[] = []
  for (const b of Array.isArray(o.blocks) ? o.blocks : []) {
    const x = (b ?? {}) as Record<string, unknown>
    const label = str(x.label, L.label).trim()
    const text = str(x.text)
    if (isField(x.field) && label && text.trim()) blocks.push({ field: x.field, label, text })
    if (blocks.length >= L.blocks) break
  }
  const phases: BriefingPhaseTemplate[] = []
  for (const t of Array.isArray(o.phases) ? o.phases : []) {
    const x = (t ?? {}) as Record<string, unknown>
    const name = str(x.name, L.label).trim()
    const list = (Array.isArray(x.phases) ? x.phases : []).slice(0, L.phases).map((p) => {
      const y = (p ?? {}) as Record<string, unknown>
      return { name: str(y.name, 200), trigger: str(y.trigger, 200), text: str(y.text, 2000) }
    }).filter(p => p.name.trim() || p.trigger.trim() || p.text.trim())
    if (name && list.length) phases.push({ name, phases: list })
    if (phases.length >= L.phaseTemplates) break
  }
  const layouts = normalizeLayouts(o.layouts)
  const layoutDefaults = normalizeLayoutDefaults(o.layoutDefaults)
  return { blocks, phases, ...(layouts.length ? { layouts } : {}), ...(Object.keys(layoutDefaults).length ? { layoutDefaults } : {}) }
}

/** Vorgaben aus der Demo, solange im Adminpanel nichts gespeichert ist */
export function defaultBriefingTemplates(): BriefingTemplates {
  return {
    blocks: Object.entries(BRIEFING_BLOCKS).filter(([f]) => isField(f))
      .flatMap(([field, list]) => list.map(([label, text]) => ({ field: field as BriefingTextField, label, text }))),
    phases: Object.entries(BRIEFING_PHASE_TEMPLATES).map(([name, list]) => ({ name, phases: list.map(([n, t, x]) => ({ name: n, trigger: t, text: x })) })),
  }
}

/** Phasen einer Vorlage als neue Liste (Kopie, damit Bearbeiten die Vorlage nicht verändert) */
export function phasesFromTemplate(t: BriefingPhaseTemplate | undefined): BriefingPhase[] {
  return (t?.phases ?? []).map(p => ({ name: p.name, trigger: p.trigger, text: p.text }))
}

/** Textbausteine je Feld (Demo) */
export const BRIEFING_BLOCKS: Record<string, [string, string][]> = {
  feind: [
    ['Gliederung', 'Stärke: [ca. Zugstärke]\nAusrüstung: [Handwaffen, technische Fahrzeuge, …]\nVerhalten: [hält Ortschaft, patrouilliert, …]\nWahrscheinliche Absicht: [...]'],
    ['Irreguläre', 'Irreguläre Kräfte in [Gruppen]stärke, leicht bewaffnet (Handwaffen, RPG, technische Fahrzeuge). Kämpfen aus Ortschaften heraus, nutzen Hinterhalte und Sprengfallen.'],
    ['Mechanisiert', 'Mechanisierte Kräfte in [Kompanie]stärke mit [Schützenpanzern/Kampfpanzern], Unterstützung durch Mörser möglich. Verteidigen [Raum], verzögern bei Druck.'],
  ],
  zivil: [['Zivilisten anwesend', 'Zivilbevölkerung in [Ortschaft] anwesend, Verhalten neutral. ROE: Feuer nur auf erkannte, bewaffnete Ziele.'], ['Evakuiert', 'Gebiet evakuiert – keine Zivilisten zu erwarten.']],
  gelaende: [['Zeit & Wetter', 'Beginn [Tag/Dämmerung/Nacht], Wetter [klar/Regen/Nebel], Sicht ca. [m]. Gelände [bewaldet/offen/urban].']],
  auftrag: [
    ['Angriff', 'Zug Foxtrott greift ab [Uhrzeit] [Objekt] an und nimmt es in Besitz, um [Zweck].'],
    ['Verteidigung', 'Zug Foxtrott verteidigt ab [Uhrzeit] [Raum/Objekt] und verhindert ein Durchbrechen des Feindes in Richtung [Richtung].'],
    ['Aufklärung', 'Zug Foxtrott klärt bis [Uhrzeit] im Raum [Gebiet] auf und meldet Feindkräfte, um [Zweck].'],
    ['Sicherung', 'Zug Foxtrott sichert ab [Uhrzeit] [Objekt/Konvoi] gegen Feindeinwirkung, um [Zweck].'],
  ],
  absicht: [['Absicht', 'Ich will [Objekt] durch [Vorgehen] nehmen. Schwerpunkt liegt bei [Gruppe]. Endzustand: [Objekt gesichert, Feind ausgeschaltet, Zug gesammelt in …].']],
  sanitaet: [['Standard', 'ACE Medical. Selbst- und Kameradenhilfe, dann Gruppensanitäter. CCP bei [Ort], Evakuierung per [Fahrzeug] auf Befehl ZgFhr.']],
  versorgung: [['Standard', 'Kampfbeladung bei Start. Nachversorgung an [Ort/Fahrzeug] auf Anforderung über Zugnetz.']],
  codes: [['Codewörter', '[WORT] – Objekt genommen\n[WORT] – Feindkontakt\n[WORT] – Abbruch / Exfil\nErkennungszeichen: [z. B. IR-Strobe, Armbinde]']],
  task: [
    ['Hauptanstrengung', 'Hauptanstrengung: greift [Objekt] an und nimmt es.'],
    ['Feuerunterstützung', 'Unterstützt den Angriff durch Feuer aus [Stellung] und hält den Feind nieder.'],
    ['Sicherung', 'Sichert [Flanke/Raum] gegen Feindeinwirkung aus [Richtung].'],
    ['Reserve', 'Reserve des Zugführers; folgt [Gruppe], Einsatz auf Befehl.'],
  ],
}

/** Phasen-Vorlagen (Demo) */
export const BRIEFING_PHASE_TEMPLATES: Record<string, [string, string, string][]> = {
  'Standard · 3 Phasen': [['Verlegen', 'ab [Beginn]', 'Aufsitzen und Verlegen in den Bereitstellungsraum [Ort].'], ['Durchführung', 'auf Befehl ZgFhr', '[Kern des Auftrags]'], ['Ausweichen / Exfil', 'nach Erfüllung', 'Sammeln bei [Ort], Exfil per [Fahrzeug/Heli].']],
  'Angriff · 4 Phasen': [['Verlegen', 'ab [Beginn]', 'Verlegen in den Bereitstellungsraum [Ort].'], ['Bereitstellen', 'bis [Uhrzeit]', 'Gruppen beziehen Ausgangsstellungen, Feuerunterstützung in Stellung.'], ['Angriff', 'auf Codewort [WORT]', 'Alpha greift [Objekt] an, Bravo unterstützt durch Feuer aus [Stellung].'], ['Konsolidieren', 'nach Einnahme', 'Rundumsicherung, Verwundetenversorgung, Munitionslage melden.']],
  'Verteidigung · 3 Phasen': [['Stellung beziehen', 'bis [Uhrzeit]', 'Gruppen beziehen Stellungen in [Raum], Hauptkampflinie [Linie].'], ['Verteidigung', 'ab Feindkontakt', 'Halten der Stellungen, Reserve bei [Ort].'], ['Ausweichen', 'auf Befehl ZgFhr', 'Ausweichen über [Route] nach [Ort].']],
}

/*
 * Briefing-Anlagen (ME-33, WUN-60): Bilder zeigt das Briefing direkt, Dokumente (PDF, Word, Excel, PowerPoint und die
 * OpenDocument-Gegenstücke) stehen als Datei zum Öffnen oder Herunterladen darunter. Der Server erkennt den Typ am Inhalt.
 */
export interface BriefingFileType { mime: string, ext: string, label: string, image: boolean }

export const BRIEFING_FILE_TYPES: readonly BriefingFileType[] = [
  { mime: 'image/png', ext: 'png', label: 'PNG', image: true },
  { mime: 'image/jpeg', ext: 'jpg', label: 'JPG', image: true },
  { mime: 'image/webp', ext: 'webp', label: 'WebP', image: true },
  { mime: 'image/gif', ext: 'gif', label: 'GIF', image: true },
  { mime: 'application/pdf', ext: 'pdf', label: 'PDF', image: false },
  { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: 'docx', label: 'Word', image: false },
  { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ext: 'xlsx', label: 'Excel', image: false },
  { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', ext: 'pptx', label: 'PowerPoint', image: false },
  { mime: 'application/msword', ext: 'doc', label: 'Word', image: false },
  { mime: 'application/vnd.ms-excel', ext: 'xls', label: 'Excel', image: false },
  { mime: 'application/vnd.ms-powerpoint', ext: 'ppt', label: 'PowerPoint', image: false },
  { mime: 'application/vnd.oasis.opendocument.text', ext: 'odt', label: 'Text (ODT)', image: false },
  { mime: 'application/vnd.oasis.opendocument.spreadsheet', ext: 'ods', label: 'Tabelle (ODS)', image: false },
  { mime: 'application/vnd.oasis.opendocument.presentation', ext: 'odp', label: 'Präsentation (ODP)', image: false },
]

/** Bilder bis 3 MB wie bisher, Dokumente bis 10 MB */
export const BRIEFING_IMAGE_MAX_BYTES = 3 * 1024 * 1024
export const BRIEFING_DOC_MAX_BYTES = 10 * 1024 * 1024

export function briefingFileType(mime: string): BriefingFileType | null {
  return BRIEFING_FILE_TYPES.find(t => t.mime === mime) ?? null
}

/** accept-Attribut fürs Dateifeld; ohne Dokumente nur Bilder */
export function briefingFileAccept(docs: boolean): string {
  return BRIEFING_FILE_TYPES.filter(t => docs || t.image).flatMap(t => [t.mime, `.${t.ext}`]).join(',')
}

/** Dateiname für den Download: Titel ohne Sonderzeichen + Endung des Typs */
export function briefingFileName(title: string, mime: string): string {
  const ext = briefingFileType(mime)?.ext ?? 'bin'
  const visible = [...title].filter(c => c.charCodeAt(0) >= 32).join('')
  const base = visible.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Anlage'
  return base.toLowerCase().endsWith(`.${ext}`) ? base : `${base}.${ext}`
}

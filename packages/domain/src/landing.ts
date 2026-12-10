/**
 * Landingpage-Baukasten (06.10 Landingpage): Die öffentliche Startseite besteht aus Bausteinen.
 * Jeder Baustein hat feste Layout-Varianten, Felder mit Höchstlänge und Listen mit Mindest- und Höchstzahl.
 * Farben, Schriften und Abstände kommen nur aus dem Design-System; es gibt kein freies HTML.
 *
 * Diese Datei kennt nur die Regeln: Katalog, Bereinigen (`normalizeLandingPage`), Prüfliste
 * (`landingIssues`), Sichtbarkeit (`visibleLandingBlocks`) und den Startstand (`defaultLandingPage`).
 */

/* ------------------------------------------------------------------ Katalog */

export type LandingFieldKind = 'text' | 'multi' | 'count' | 'img' | 'url' | 'icon' | 'choice' | 'offset'

export interface LandingFieldSpec {
  key: string
  label: string
  /** Höchstlänge in Zeichen (bei `count` die höchste Zahl) */
  max: number
  kind?: LandingFieldKind
  required?: boolean
  hint?: string
  /** Nur in diesen Layout-Varianten sichtbar und geprüft */
  variants?: readonly string[]
  /** Bei `choice`: die erlaubten Werte, der erste ist der Standard */
  options?: readonly { key: string, label: string }[]
}

export interface LandingListSpec {
  label: string
  /** Bezeichnung eines Eintrags für „+ …“ */
  add: string
  min: number
  max: number
  fields: readonly LandingFieldSpec[]
}

export interface LandingVariant {
  key: string
  label: string
  desc?: string
}

export type LandingGroup = 'Kopf' | 'Inhalt' | 'Medien' | 'Aktuelles' | 'Live aus dem Portal'

export interface LandingBlockSpec {
  name: string
  group: LandingGroup
  desc: string
  variants: readonly LandingVariant[]
  fields: readonly LandingFieldSpec[]
  list?: LandingListSpec
  /** Inhalt kommt live aus dem Portal; je Seite höchstens einmal */
  live?: string
  /** Genau einmal, immer oben, immer sichtbar (Kopfbereich) */
  fixed?: boolean
}

export const LANDING_ICONS = [
  { key: 'people', label: 'Gruppe' },
  { key: 'target', label: 'Zielkreuz' },
  { key: 'check', label: 'Haken' },
  { key: 'book', label: 'Buch' },
  { key: 'shield', label: 'Schild' },
  { key: 'radio', label: 'Funk' },
  { key: 'map', label: 'Karte' },
  { key: 'clock', label: 'Uhr' },
  { key: 'star', label: 'Stern' },
  { key: 'server', label: 'Server' },
] as const

export type LandingIcon = (typeof LANDING_ICONS)[number]['key']

const eyebrow: LandingFieldSpec = { key: 'eyebrow', label: 'Kennzeile', max: 50, hint: 'Kleine Zeile über der Überschrift, z. B. „04 / FRAGEN“.' }
const heading = (required = true): LandingFieldSpec => ({ key: 'title', label: 'Überschrift', max: 60, required })
const intro: LandingFieldSpec = { key: 'text', label: 'Einleitung', max: 400, kind: 'multi' }

export const LANDING_BLOCKS = {
  hero: {
    name: 'Kopfbereich', group: 'Kopf', desc: 'Titel, Einleitung und Buttons ganz oben', fixed: true,
    variants: [
      { key: 'video', label: 'Flagge (Video)', desc: 'Wehende Flagge, großer Titel' },
      { key: 'bild', label: 'Eigenes Bild', desc: 'Standbild statt Video' },
      { key: 'kompakt', label: 'Kompakt', desc: 'Ohne Bild, wenig Höhe' },
    ],
    fields: [
      { key: 'eyebrow', label: 'Kennzeile', max: 60 },
      { key: 'title', label: 'Titel', max: 40, required: true },
      { key: 'sub', label: 'Untertitel', max: 80 },
      { key: 'text', label: 'Einleitung', max: 260, kind: 'multi' },
      { key: 'cta2', label: 'Zweiter Button', max: 30, hint: 'Führt zu „Nächste Einsätze“. Leer = kein zweiter Button. Der erste Button ist immer „Jetzt auf Discord melden“.' },
      { key: 'img', label: 'Bild', max: 0, kind: 'img', variants: ['bild'], required: true, hint: 'Querformat, wird abgedunkelt hinter den Titel gelegt.' },
      { key: 'alt', label: 'Alternativtext', max: 120, variants: ['bild'], required: true, hint: 'Beschreibt das Bild für Screenreader.' },
    ],
  },
  facts: {
    name: 'Info-Leiste', group: 'Kopf', desc: '2–6 kurze Fakten, z. B. Spielzeiten',
    variants: [
      { key: 'leiste', label: 'Leiste', desc: 'Direkt unter dem Kopfbereich: im Bild' },
      { key: 'kacheln', label: 'Kacheln', desc: 'Eigener Abschnitt' },
    ],
    fields: [],
    list: { label: 'Fakten', add: 'Fakt', min: 2, max: 6, fields: [
      { key: 'label', label: 'Bezeichnung', max: 24, required: true },
      { key: 'value', label: 'Wert', max: 48, required: true },
    ] },
  },
  cards: {
    name: 'Karten', group: 'Inhalt', desc: 'Titel + Text, 2–8 Karten',
    variants: [
      { key: 'raster', label: 'Raster', desc: 'Kacheln nebeneinander' },
      { key: 'zwei', label: 'Zwei Spalten', desc: 'Mehr Platz für Text' },
      { key: 'liste', label: 'Liste', desc: 'Untereinander' },
    ],
    fields: [eyebrow, heading()],
    list: { label: 'Karten', add: 'Karte', min: 2, max: 8, fields: [
      { key: 'icon', label: 'Symbol', max: 0, kind: 'icon' },
      { key: 'title', label: 'Titel', max: 40, required: true },
      { key: 'text', label: 'Text', max: 260, kind: 'multi' },
      { key: 'href', label: 'Link (optional)', max: 200, kind: 'url', hint: 'https://… oder /portal/…' },
      { key: 'linkLabel', label: 'Linktext', max: 30 },
    ] },
  },
  textimg: {
    name: 'Text & Bild', group: 'Inhalt', desc: 'Freier Text mit einem Bild',
    variants: [
      { key: 'links', label: 'Bild links' },
      { key: 'rechts', label: 'Bild rechts' },
      { key: 'ohne', label: 'Nur Text', desc: 'Kein Bild' },
    ],
    fields: [
      eyebrow, heading(),
      { key: 'text', label: 'Text', max: 1500, kind: 'multi', required: true, hint: 'Absätze mit einer Leerzeile trennen.' },
      { key: 'img', label: 'Bild', max: 0, kind: 'img', variants: ['links', 'rechts'], required: true, hint: 'Wird im Format 4:3 gezeigt.' },
      { key: 'alt', label: 'Alternativtext', max: 120, variants: ['links', 'rechts'], required: true, hint: 'Beschreibt das Bild für Screenreader.' },
    ],
  },
  stats: {
    name: 'Kennzahlen', group: 'Inhalt', desc: '2–4 große Zahlen',
    variants: [{ key: 'kacheln', label: 'Kacheln' }, { key: 'zeile', label: 'Eine Zeile', desc: 'Ohne Rahmen' }],
    fields: [eyebrow, heading(false)],
    list: { label: 'Zahlen', add: 'Zahl', min: 2, max: 4, fields: [
      { key: 'value', label: 'Zahl', max: 10, required: true },
      { key: 'label', label: 'Beschriftung', max: 40, required: true },
    ] },
  },
  steps: {
    name: 'Ablauf in Schritten', group: 'Inhalt', desc: 'z. B. „So wirst du Mitglied“',
    variants: [{ key: 'reihe', label: 'Nebeneinander' }, { key: 'liste', label: 'Untereinander' }],
    fields: [eyebrow, heading()],
    list: { label: 'Schritte', add: 'Schritt', min: 2, max: 6, fields: [
      { key: 'title', label: 'Schritt', max: 40, required: true },
      { key: 'text', label: 'Erklärung', max: 200, kind: 'multi' },
    ] },
  },
  faq: {
    name: 'Häufige Fragen', group: 'Inhalt', desc: 'Fragen und Antworten, aufklappbar',
    variants: [{ key: 'eins', label: 'Eine Spalte' }, { key: 'zwei', label: 'Zwei Spalten', desc: 'Ab breiten Bildschirmen' }],
    fields: [eyebrow, heading()],
    list: { label: 'Fragen', add: 'Frage', min: 1, max: 15, fields: [
      { key: 'q', label: 'Frage', max: 140, required: true },
      { key: 'a', label: 'Antwort', max: 800, kind: 'multi', required: true },
    ] },
  },
  quotes: {
    name: 'Stimmen', group: 'Inhalt', desc: '1–3 Zitate aus der Truppe',
    variants: [{ key: 'reihe', label: 'Nebeneinander' }, { key: 'gross', label: 'Ein großes Zitat', desc: 'Nur das erste' }],
    fields: [eyebrow, heading(false)],
    list: { label: 'Zitate', add: 'Zitat', min: 1, max: 3, fields: [
      { key: 'quote', label: 'Zitat', max: 280, kind: 'multi', required: true },
      { key: 'name', label: 'Rufname', max: 40, required: true, hint: 'Nur mit Einverständnis, Rufname statt Klarname.' },
      { key: 'role', label: 'Zusatz', max: 40, hint: 'z. B. „seit 2024 dabei“' },
    ] },
  },
  gallery: {
    name: 'Galerie', group: 'Medien', desc: '2–9 Bilder aus Einsätzen',
    variants: [{ key: 'raster', label: 'Raster', desc: '3 Spalten' }, { key: 'reihe', label: 'Eine Reihe', desc: 'Seitlich scrollbar' },
      { key: 'diashow', label: 'Diashow', desc: 'Bilder wechseln mit Weichzeichner' }],
    fields: [eyebrow, heading(false),
      { key: 'interval', label: 'Bildwechsel', max: 0, kind: 'choice', variants: ['diashow'],
        options: [{ key: '6', label: 'alle 6 Sekunden' }, { key: '4', label: 'alle 4 Sekunden' }, { key: '8', label: 'alle 8 Sekunden' }, { key: '12', label: 'alle 12 Sekunden' }],
        hint: 'Die Diashow hält an, solange jemand mit der Maus auf dem Bild ist. Bei „Bewegung reduzieren“ wird nur überblendet.' },
      { key: 'format', label: 'Format', max: 0, kind: 'choice', variants: ['diashow'],
        options: [{ key: 'breit', label: 'Breitbild (flach, schneidet oben/unten ab)' }, { key: '16x9', label: '16:9 (ganzes Bild bei Screenshots)' }],
        hint: 'Breitbild: 21:9 am Desktop, 2:1 am Tablet. 16:9 zeigt Arma-Screenshots vollständig, wird bei voller Breite aber rund 770 px hoch. Am Handy immer 16:9.' }],
    list: { label: 'Bilder', add: 'Bild', min: 2, max: 9, fields: [
      { key: 'img', label: 'Bild', max: 0, kind: 'img', required: true },
      { key: 'alt', label: 'Alternativtext', max: 120, required: true },
    ] },
  },
  video: {
    name: 'Video', group: 'Medien', desc: 'YouTube, lädt erst nach Klick',
    variants: [{ key: 'breit', label: 'Breit' }, { key: 'text', label: 'Mit Text daneben' }],
    fields: [eyebrow, heading(false), { ...intro, variants: ['text'] },
      { key: 'url', label: 'YouTube-Link', max: 200, kind: 'url', required: true, hint: 'Nur youtube.com oder youtu.be. Das Video lädt erst, wenn jemand auf Abspielen klickt.' }],
  },
  notice: {
    name: 'Hinweis-Banner', group: 'Aktuelles', desc: 'Kurzer Hinweis, am besten mit Zeitraum',
    variants: [{ key: 'info', label: 'Info', desc: 'Blau' }, { key: 'wichtig', label: 'Wichtig', desc: 'Bernstein' }],
    fields: [
      { key: 'text', label: 'Hinweis', max: 200, kind: 'multi', required: true },
      { key: 'href', label: 'Link (optional)', max: 200, kind: 'url' },
      { key: 'linkLabel', label: 'Linktext', max: 30 },
    ],
  },
  cta: {
    name: 'Aufruf-Banner', group: 'Aktuelles', desc: 'Aufruf mit Button',
    variants: [{ key: 'discord', label: 'Zu Discord' }, { key: 'portal', label: 'Zum Portal', desc: 'Für Mitglieder' }, { key: 'termin', label: 'Termin buchen', desc: 'Kennenlernen & Techcheck' }],
    fields: [{ key: 'title', label: 'Text', max: 80, required: true }, { key: 'text', label: 'Zusatz', max: 200, kind: 'multi' }, { key: 'button', label: 'Button', max: 30, hint: 'Leer = Standardtext' }],
  },
  partners: {
    name: 'Partner & Freunde', group: 'Aktuelles', desc: 'Befreundete Clans, Server, Projekte',
    variants: [{ key: 'chips', label: 'Kompakt', desc: 'Nur Namen' }, { key: 'karten', label: 'Karten', desc: 'Mit Text' }],
    fields: [eyebrow, heading()],
    list: { label: 'Partner', add: 'Partner', min: 1, max: 12, fields: [
      { key: 'name', label: 'Name', max: 40, required: true },
      { key: 'href', label: 'Link', max: 200, kind: 'url' },
      { key: 'text', label: 'Text', max: 140, kind: 'multi' },
    ] },
  },
  missions: {
    name: 'Nächste Einsätze', group: 'Live aus dem Portal', desc: 'Kommende Missionen',
    live: 'Missionen kommen aus dem Einsatzportal: nur veröffentlichte, mit Termin, Karte, Zeus und Belegung. Gäste kommen über „Einsatz ansehen“ zur Gastansicht der Mission; Rufnamen und Ablauf dafür stellst du hier ein.',
    variants: [{ key: 'karten', label: 'Karten' }, { key: 'liste', label: 'Liste', desc: 'Kompakte Zeilen' }],
    fields: [eyebrow, heading(), { key: 'count', label: 'Anzahl', max: 6, kind: 'count' },
      { key: 'empty', label: 'Text ohne Missionen', max: 240, kind: 'multi', hint: 'Erscheint, wenn gerade keine Mission veröffentlicht ist.' },
      { key: 'names', label: 'Rufnamen in der Gastansicht', max: 0, kind: 'choice', options: [{ key: 'an', label: 'Zeigen' }, { key: 'aus', label: 'Ausblenden (nur Anzahlen)' }],
        hint: 'Gäste sehen je Mission eine eigene Seite mit Aufstellung und Auszug aus dem Briefing. Ausgeblendet erscheinen dort weder Rufnamen noch Zeus.' }],
    list: { label: 'Ablauf des Abends (Standard für alle Missionen)', add: 'Schritt', min: 0, max: 8, fields: [
      { key: 'at', label: 'Zeitpunkt', max: 12, kind: 'offset', required: true, hint: 'Minuten zum Missionsbeginn (-30, 0, +15) oder „Ende“ bzw. „Ende+10“. Je Mission in den Eckdaten änderbar.' },
      { key: 'title', label: 'Titel', max: 30, required: true },
      { key: 'text', label: 'Text', max: 90 },
    ] },
  },
  modset: {
    name: 'Technik & Mods', group: 'Live aus dem Portal', desc: 'Server, Modset, hervorgehobene Mods',
    live: 'Mods mit Haken „Landingpage“ aus dem Modset-Editor, mit Beschreibung aus dem Steam Workshop. Ohne Haken eine feste Liste.',
    variants: [{ key: 'mods', label: 'Mit Mods', desc: 'Chips, Klick zeigt Beschreibung' }, { key: 'technik', label: 'Nur Technik' }],
    fields: [eyebrow, { key: 'title', label: 'Überschrift', max: 60, kind: 'multi', required: true, hint: 'Zeilenumbruch erlaubt.' }, intro],
    list: { label: 'Technik-Punkte', add: 'Punkt', min: 0, max: 6, fields: [
      { key: 'code', label: 'Kürzel', max: 4, required: true },
      { key: 'text', label: 'Text', max: 60, required: true },
    ] },
  },
  org: {
    name: 'Unsere Struktur', group: 'Live aus dem Portal', desc: 'Einheiten mit Stärke',
    live: 'Einheiten und Stärke aus der Organisation, nur Anzahlen, keine Namen.',
    variants: [{ key: 'karten', label: 'Karten' }, { key: 'leiste', label: 'Leiste' }],
    fields: [eyebrow, heading(), intro],
  },
  weekly: {
    name: 'Bild der Woche', group: 'Live aus dem Portal', desc: 'Meistgewähltes Bild der Einsatz-Galerie',
    live: 'Das Bild der letzten Woche aus der Einsatz-Galerie. Es erscheint nur, wenn es im Adminpanel unter Portal & Rechte → Galerie für die Startseite freigegeben ist (Standard aus); sonst oder ohne Stimmen blendet sich der Baustein aus.',
    variants: [{ key: 'breit', label: 'Breit' }],
    fields: [eyebrow, heading(false)],
  },
  online: {
    name: 'Gerade online', group: 'Live aus dem Portal', desc: 'TeamSpeak-Zähler',
    live: 'Anzahl auf dem TeamSpeak und im Einsatz aus dem letzten Abgleich, ohne Namen. Ohne TeamSpeak-Abgleich blendet sich der Baustein aus.',
    variants: [{ key: 'leiste', label: 'Leiste' }],
    fields: [eyebrow, heading(false)],
  },
  donations: {
    name: 'Spendenziel', group: 'Live aus dem Portal', desc: 'Fortschritt des Spendenziels',
    live: 'Ziel und Summe des laufenden Zeitraums aus Adminpanel › Shop › Spenden, ohne Namen. Erscheint nur, wenn Spenden eingeschaltet sind, „Startseite“ als Ort gewählt und die Summe öffentlich ist und der Schalter shop.donations für alle gilt. Spenden können nur Mitglieder; der Button führt ins Portal.',
    variants: [{ key: 'leiste', label: 'Fortschritt' }],
    fields: [eyebrow, heading(false), intro, { key: 'button', label: 'Button', max: 30, hint: 'Leer = „Im Portal spenden“' }],
  },
} as const satisfies Record<string, LandingBlockSpec>

export type LandingBlockType = keyof typeof LANDING_BLOCKS
export const LANDING_BLOCK_TYPES = Object.keys(LANDING_BLOCKS) as LandingBlockType[]
export const LANDING_GROUPS: readonly LandingGroup[] = ['Kopf', 'Inhalt', 'Medien', 'Aktuelles', 'Live aus dem Portal']

export function landingSpec(type: LandingBlockType): LandingBlockSpec {
  return LANDING_BLOCKS[type]
}

export function isLandingBlockType(value: unknown): value is LandingBlockType {
  return typeof value === 'string' && Object.hasOwn(LANDING_BLOCKS, value)
}

/** Höchstzahl Bausteine je Seite */
export const LANDING_MAX_BLOCKS = 20
/** Höchstlänge des Menütextes in der Kopfzeile */
export const LANDING_MENU_MAX = 20
/** Mehr Menüeinträge passen am Handy nicht in eine Zeile */
export const LANDING_MENU_WARN = 5

export type LandingAudience = 'all' | 'guest' | 'member'
export const LANDING_AUDIENCES: readonly { key: LandingAudience, label: string }[] = [
  { key: 'all', label: 'Alle' },
  { key: 'guest', label: 'Nur Gäste' },
  { key: 'member', label: 'Nur Mitglieder' },
]

export interface LandingBlock {
  /** Kurzname, zugleich Sprungmarke (#id) */
  id: string
  type: LandingBlockType
  on: boolean
  variant: string
  /** Hintergrund: Standard oder abgesetzt (surface-100) */
  bg: 'std' | 'alt'
  aud: LandingAudience
  /** Sichtbar ab/bis (JJJJ-MM-TT, Europe/Berlin), leer = unbegrenzt */
  from: string
  to: string
  /** Menütext in der Kopfzeile; leer = nicht im Menü */
  menu: string
  f: Record<string, string>
  items: Record<string, string>[]
}

/* ------------------------------------------------------------------ Seitenhintergrund */

/** Effekt hinter der ganzen Seite unterhalb des Kopfbereichs (Mockup 10.12.2026) */
export const LANDING_BACKGROUNDS = [
  { key: 'none', label: 'Ohne', desc: 'Flache dunkle Fläche wie bisher' },
  { key: 'raster', label: 'Raster', desc: 'Raster aus dem Kopfbereich läuft weiter, Maus-Licht' },
  { key: 'topo', label: 'Lagekarte', desc: 'Höhenlinien, Planquadrate und Lageleiste' },
  { key: 'licht', label: 'Lichtkegel', desc: 'Blau und Gold, wandern je Abschnitt' },
  { key: 'flagge', label: 'Flagge', desc: 'Flagge bleibt weichgezeichnet stehen' },
  { key: 'sterne', label: 'Sternenfeld', desc: 'Treibende Lichtpunkte, goldene Sterne' },
] as const

export type LandingBackgroundFx = (typeof LANDING_BACKGROUNDS)[number]['key']

export const LANDING_BG_STRENGTHS = [
  { key: 1, label: 'Dezent' },
  { key: 2, label: 'Normal' },
  { key: 3, label: 'Kräftig' },
] as const

export interface LandingBackground {
  fx: LandingBackgroundFx
  /** Stärke 1 dezent, 2 normal, 3 kräftig */
  k: 1 | 2 | 3
  /** Abschnitte beim Scrollen einblenden */
  reveal: boolean
  /** Karten leicht durchsichtig, damit der Effekt durchscheint */
  glass: boolean
}

export function defaultLandingBackground(): LandingBackground {
  return { fx: 'none', k: 2, reveal: false, glass: false }
}

export function normalizeLandingBackground(raw: unknown): LandingBackground {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const fx = LANDING_BACKGROUNDS.find(b => b.key === r.fx)?.key ?? 'none'
  const k = r.k === 1 || r.k === 3 ? r.k : 2
  return { fx, k, reveal: r.reveal === true, glass: r.glass === true }
}

export interface LandingPage {
  v: 1
  blocks: LandingBlock[]
  /** Fehlt in Ständen vor dem 10.12.2026; `normalizeLandingPage` ergänzt „Ohne“ */
  bg: LandingBackground
}

/* ------------------------------------------------------------------ Bereinigen */

const ID_RE = /^[a-z][a-z0-9-]{0,31}$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const IMG_RE = /^\d{1,10}$/

function str(v: unknown, max: number): string {
  if (typeof v !== 'string') return typeof v === 'number' ? String(v).slice(0, max) : ''
  return v.replace(/\r\n?/g, '\n').slice(0, max)
}

function fieldValue(spec: LandingFieldSpec, v: unknown): string {
  switch (spec.kind) {
    case 'count': {
      const n = Math.round(Number(v))
      return Number.isFinite(n) && n >= 1 ? String(Math.min(n, spec.max)) : '3'
    }
    case 'img': return typeof v === 'string' && IMG_RE.test(v) ? v : ''
    case 'icon': return LANDING_ICONS.some(i => i.key === v) ? String(v) : ''
    case 'choice': return spec.options?.some(o => o.key === v) ? String(v) : spec.options?.[0]?.key ?? ''
    case 'offset': return str(v, spec.max).replace(/\s+/g, '')
    default: return str(v, spec.max)
  }
}

/** Neue, kurze Sprungmarke: Buchstabe + Ziffern, eindeutig auf der Seite */
export function newLandingBlockId(taken: Iterable<string>, rand: () => number = Math.random): string {
  const have = new Set(taken)
  for (;;) {
    const id = `b${Math.floor(rand() * 36 ** 5).toString(36).padStart(5, '0')}`
    if (!have.has(id)) return id
  }
}

/** Leerer Baustein einer Art mit der Mindestzahl Listeneinträge */
export function newLandingBlock(type: LandingBlockType, taken: Iterable<string>, rand?: () => number): LandingBlock {
  const spec = landingSpec(type)
  const f: Record<string, string> = {}
  for (const field of spec.fields) f[field.key] = field.kind === 'count' ? '3' : field.kind === 'choice' ? field.options?.[0]?.key ?? '' : ''
  const items = spec.list ? Array.from({ length: spec.list.min }, () => emptyItem(spec.list!)) : []
  return { id: newLandingBlockId(taken, rand), type, on: true, variant: spec.variants[0]!.key, bg: 'std', aud: 'all', from: '', to: '', menu: '', f, items }
}

export function emptyItem(list: LandingListSpec): Record<string, string> {
  return Object.fromEntries(list.fields.map(f => [f.key, '']))
}

function normalizeBlock(raw: unknown, taken: Set<string>): LandingBlock | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!isLandingBlockType(r.type)) return null
  const type = r.type
  const spec = landingSpec(type)
  let id = typeof r.id === 'string' && ID_RE.test(r.id) && !taken.has(r.id) ? r.id : newLandingBlockId(taken)
  if (taken.has(id)) id = newLandingBlockId(taken)
  taken.add(id)
  const rf = (r.f && typeof r.f === 'object' ? r.f : {}) as Record<string, unknown>
  const f: Record<string, string> = {}
  for (const field of spec.fields) f[field.key] = fieldValue(field, rf[field.key])
  const items = spec.list && Array.isArray(r.items)
    ? r.items.slice(0, spec.list.max).map((it) => {
        const ri = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>
        return Object.fromEntries(spec.list!.fields.map(field => [field.key, fieldValue(field, ri[field.key])]))
      })
    : []
  const variant = spec.variants.some(v => v.key === r.variant) ? String(r.variant) : spec.variants[0]!.key
  const aud: LandingAudience = r.aud === 'guest' || r.aud === 'member' ? r.aud : 'all'
  const date = (v: unknown) => (typeof v === 'string' && DATE_RE.test(v) ? v : '')
  return {
    id, type, on: r.on !== false, variant, bg: r.bg === 'alt' ? 'alt' : 'std', aud,
    from: date(r.from), to: date(r.to), menu: str(r.menu, LANDING_MENU_MAX).replace(/\n/g, ' '), f, items,
  }
}

/**
 * Bringt einen gespeicherten oder gesendeten Stand in Form: unbekannte Bausteine und Felder fallen weg,
 * Texte werden auf ihre Höchstlänge gekürzt, Listen auf ihre Höchstzahl. Der Kopfbereich steht genau einmal
 * ganz oben und ist immer sichtbar; Live-Bausteine gibt es je einmal; höchstens 20 Bausteine.
 * Inhaltliche Fehler (Pflichtfeld leer, zu wenige Einträge) bleiben stehen, die meldet `landingIssues`.
 */
export function normalizeLandingPage(raw: unknown): LandingPage {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { blocks?: unknown }).blocks) ? (raw as { blocks: unknown[] }).blocks : []
  const taken = new Set<string>()
  const seenLive = new Set<string>()
  let hero: LandingBlock | null = null
  const rest: LandingBlock[] = []
  for (const r of list) {
    const b = normalizeBlock(r, taken)
    if (!b) continue
    const spec = landingSpec(b.type)
    if (spec.fixed) {
      if (!hero) hero = b
      continue
    }
    if (spec.live) {
      if (seenLive.has(b.type)) continue
      seenLive.add(b.type)
    }
    rest.push(b)
  }
  hero ??= defaultLandingPage().blocks[0]!
  hero = { ...hero, on: true, aud: 'all', from: '', to: '' }
  const bg = normalizeLandingBackground(raw && typeof raw === 'object' ? (raw as { bg?: unknown }).bg : undefined)
  return { v: 1, blocks: [hero, ...rest].slice(0, LANDING_MAX_BLOCKS), bg }
}

/* ------------------------------------------------------------------ Prüfliste */

export interface LandingIssue {
  level: 'error' | 'warn'
  blockId: string
  text: string
}

/** Erlaubte Links: https://…, Pfade auf der eigenen Seite (/…) und Sprungmarken (#…) */
export function safeLandingHref(v: string): string | null {
  const s = v.trim()
  if (!s) return null
  if (/^#[\w-]{1,64}$/.test(s)) return s
  if (/^\/(?!\/)[^\s]*$/.test(s)) return s
  try {
    const u = new URL(s)
    return u.protocol === 'https:' && !u.username && !u.password ? u.toString() : null
  }
  catch {
    return null
  }
}

/**
 * Zeitpunkt eines Schritts im „Ablauf des Abends“: Minuten relativ zum Missionsbeginn („-30“, „0“, „+15“)
 * oder zum Ende („Ende“, „Ende+10“, „Ende-5“). Höchstens 12 Stunden Abstand.
 */
export function parseLandingOffset(v: string): { anchor: 'start' | 'end', minutes: number } | null {
  const m = /^(ende)?([+-]?\d{1,3})?$/i.exec(v.replace(/\s+/g, ''))
  if (!m || (!m[1] && m[2] === undefined)) return null
  const minutes = Number(m[2] ?? 0)
  if (Math.abs(minutes) > 720) return null
  return { anchor: m[1] ? 'end' : 'start', minutes }
}

/** YouTube-Video-ID aus youtube.com/watch?v=…, youtu.be/…, youtube.com/embed/… oder /shorts/… */
export function youtubeId(v: string): string | null {
  let u: URL
  try {
    u = new URL(v.trim())
  }
  catch {
    return null
  }
  if (u.protocol !== 'https:') return null
  const host = u.hostname.replace(/^www\.|^m\./, '')
  let id: string | null = null
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0] ?? null
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v')
    else id = u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ?? null
  }
  return id && /^[\w-]{6,20}$/.test(id) ? id : null
}

function fieldActive(field: LandingFieldSpec, variant: string): boolean {
  return !field.variants || field.variants.includes(variant)
}

/** Felder eines Bausteins, die in seiner gewählten Variante gelten */
export function landingFields(block: Pick<LandingBlock, 'type' | 'variant'>): LandingFieldSpec[] {
  return landingSpec(block.type).fields.filter(f => fieldActive(f, block.variant))
}

/** Titel für Listen und Meldungen: Überschrift, sonst Name der Bausteinart */
export function landingBlockTitle(b: LandingBlock): string {
  const t = (b.f.title ?? '').replace(/\s+/g, ' ').trim()
  return t || landingSpec(b.type).name
}

/** Steht der Baustein heute auf der Seite (an, im Zeitraum)? Zielgruppe zählt hier nicht. */
export function landingBlockActive(b: LandingBlock, today: string): boolean {
  return b.on && (!b.from || b.from <= today) && (!b.to || b.to >= today)
}

const PLACEHOLDER_RE = /\[[A-ZÄÖÜ0-9 _-]{3,}\]/

/**
 * Prüfliste vor dem Veröffentlichen. Fehler sperren „Veröffentlichen“, Hinweise nicht.
 * `today` = Datum in Europe/Berlin (JJJJ-MM-TT).
 */
export function landingIssues(page: LandingPage, today: string): LandingIssue[] {
  const out: LandingIssue[] = []
  const blocks = page.blocks
  blocks.forEach((b, i) => {
    const spec = landingSpec(b.type)
    const title = landingBlockTitle(b)
    const err = (text: string) => out.push({ level: 'error', blockId: b.id, text: `${title}: ${text}` })
    const warn = (text: string) => out.push({ level: 'warn', blockId: b.id, text: `${title}: ${text}` })
    const checkField = (field: LandingFieldSpec, value: string, where = '') => {
      const v = value.trim()
      if (field.required && !v) {
        err(`${field.label}${where} fehlt.`)
        return
      }
      if (!v) return
      if (field.kind === 'url' && !safeLandingHref(v)) err(`${field.label}${where} ist kein erlaubter Link (nur https://…, /… oder #…).`)
      if (field.kind === 'offset' && !parseLandingOffset(v)) err(`${field.label}${where} „${v}“ verstehe ich nicht (z. B. -30, 0, +15, Ende oder Ende+10).`)
      if (PLACEHOLDER_RE.test(v)) warn(`Platzhalter in „${field.label}“${where}.`)
    }
    for (const field of landingFields(b)) checkField(field, b.f[field.key] ?? '')
    if (b.type === 'video' && b.f.url?.trim() && !youtubeId(b.f.url)) err('nur Links zu einem YouTube-Video sind erlaubt.')
    if (spec.list) {
      if (b.items.length < spec.list.min) err(`mindestens ${spec.list.min} ${spec.list.label} nötig, da sind ${b.items.length}.`)
      b.items.forEach((it, j) => {
        for (const field of spec.list!.fields) checkField(field, it[field.key] ?? '', ` (Nr. ${j + 1})`)
      })
    }
    if (b.from && b.to && b.from > b.to) err('„Sichtbar ab“ liegt nach „Sichtbar bis“.')
    else if (b.on && b.to && b.to < today) warn('Zeitraum ist abgelaufen, der Baustein wird nicht mehr gezeigt.')
    if (b.type === 'cta' && landingBlockActive(b, today)) {
      const next = blocks.slice(i + 1).find(x => landingBlockActive(x, today) && (x.aud === 'all' || b.aud === 'all' || x.aud === b.aud))
      if (next?.type === 'cta') warn('zwei Aufruf-Banner direkt hintereinander.')
    }
    if (b.type === 'facts' && b.variant === 'leiste' && i !== 1) warn('die Leiste sitzt nur direkt unter dem Kopfbereich im Bild, hier erscheint sie als eigener Abschnitt.')
  })
  const menu = blocks.filter(b => b.menu.trim() && landingBlockActive(b, today))
  if (menu.length > LANDING_MENU_WARN) out.push({ level: 'warn', blockId: menu[LANDING_MENU_WARN]!.id, text: `Menü: ${menu.length} Einträge, am Handy passen höchstens ${LANDING_MENU_WARN}.` })
  const labels = new Map<string, string>()
  for (const b of menu) {
    const key = b.menu.trim().toLowerCase()
    if (labels.has(key)) out.push({ level: 'warn', blockId: b.id, text: `Menü: „${b.menu.trim()}“ steht zweimal im Menü.` })
    labels.set(key, b.id)
  }
  return out
}

export function landingHasErrors(page: LandingPage, today: string): boolean {
  return landingIssues(page, today).some(i => i.level === 'error')
}

/** Bausteine, die eine Person heute sieht: an, im Zeitraum, passende Zielgruppe */
export function visibleLandingBlocks(page: LandingPage, opts: { member: boolean, today: string }): LandingBlock[] {
  return page.blocks.filter(b => landingBlockActive(b, opts.today) && (b.aud === 'all' || (b.aud === 'member') === opts.member))
}

/** Bild-IDs, auf die ein Stand verweist (zum Aufräumen nicht mehr genutzter Bilder) */
export function landingImageIds(page: LandingPage): number[] {
  const ids = new Set<number>()
  for (const b of page.blocks) {
    if (b.f.img) ids.add(Number(b.f.img))
    for (const it of b.items) if (it.img) ids.add(Number(it.img))
  }
  return [...ids].filter(n => Number.isSafeInteger(n) && n > 0)
}

/* ------------------------------------------------------------------ Startstand */

/**
 * Die Landingpage, wie sie vor dem Baukasten fest im Code stand (index.vue, 06.12.2026).
 * Gilt, solange niemand eine eigene Fassung veröffentlicht hat.
 */
export function defaultLandingPage(): LandingPage {
  const block = (b: Partial<LandingBlock> & Pick<LandingBlock, 'id' | 'type' | 'variant'>): LandingBlock => ({ on: true, bg: 'std', aud: 'all', from: '', to: '', menu: '', f: {}, items: [], ...b })
  return {
    v: 1,
    bg: defaultLandingBackground(),
    blocks: [
      block({ id: 'top', type: 'hero', variant: 'video', f: {
        eyebrow: '// ARMA 3 · MILSIM-CLAN · GEGRÜNDET 11/2023',
        title: 'European Defence Force',
        sub: 'Taktisches MilSim mit Fokus auf Spielspaß.',
        text: 'Fiktive Kampagnen weltweit. Dynamische Zeus-Missionen. Keine schriftliche Bewerbung – werde Teil einer eingespielten Gemeinschaft.',
        cta2: 'Nächste Missionen ansehen', img: '', alt: '',
      } }),
      block({ id: 'fakten', type: 'facts', variant: 'leiste', items: [
        { label: 'Spielzeiten', value: 'Fr & Sa ab 19:00 Uhr' },
        { label: 'Stärke', value: '20–25 aktive Spieler' },
        { label: 'Voraussetzung', value: 'Keine DLCs nötig' },
        { label: 'Einstieg', value: 'Direktes Kennenlernen & Techcheck' },
      ] }),
      block({ id: 'einsaetze', type: 'missions', variant: 'karten', menu: 'Einsätze', f: {
        eyebrow: '01 / NÄCHSTE EINSÄTZE', title: 'Live aus dem Einsatzportal', count: '3',
        empty: 'Gerade ist keine Mission veröffentlicht. Gespielt wird freitags und samstags ab 19:00 Uhr – schau auf unserem Discord vorbei.',
        names: 'an',
      }, items: [
        { at: '-30', title: 'Joinen', text: 'Auf TeamSpeak und den Server, Funk einstellen.' },
        { at: '0', title: 'Briefing', text: 'Zugführung erklärt Lage und Auftrag.' },
        { at: '+30', title: 'Einsatz', text: 'Die Mission läuft, live gesteuert vom Zeus.' },
        { at: 'Ende', title: 'AAR', text: 'Nachbesprechung und Feedback.' },
      ] }),
      block({ id: 'ueber', type: 'cards', variant: 'raster', menu: 'Über uns', f: { eyebrow: '02 / ÜBER EUDEF', title: 'Unser Konzept' }, items: [
        { icon: 'people', title: 'Erfahrene Gemeinschaft', text: 'Gegründet im November 2023 aus zwei etablierten Clans, die seit 2020 bzw. 2021 bestehen. Strukturierte Gruppen und Trupps bei 20–25 aktiven Mitgliedern.', href: '', linkLabel: '' },
        { icon: 'target', title: 'Dynamisches MilSim', text: 'Eigene Missionen aus dem 3DEN-Editor, live gesteuert durch einen eventleitenden Zeus. Realistischer Simulationsgrad gepaart mit echtem Spielspaß.', href: '', linkLabel: '' },
        { icon: 'check', title: 'Unkomplizierter Einstieg', text: 'Keine Bewerbungsschreiben. Erstes Gespräch & Techcheck auf dem TeamSpeak – den Termin wählst du nach dem Discord-Login selbst. Erstmal mitspielen, danach entscheiden.', href: '', linkLabel: '' },
        { icon: 'book', title: 'Anfänger & Veteranen', text: 'Umfangreiches eigenes Lexikon mit Guides zu ACE, ACRE und Performance-Optimierung – für einen reibungslosen Start.', href: '/portal/lexikon', linkLabel: 'Zum Lexikon →' },
      ] }),
      block({ id: 'technik', type: 'modset', variant: 'mods', menu: 'Modset & Technik', f: {
        eyebrow: '03 / MODSET & TECHNIK', title: 'Flüssige Events,\nschlankes Modset',
        text: 'Unsere Einsätze laufen auf einem eigenen dedizierten Gameserver. Bei Hauptevents setzen wir keine DLCs voraus – das Modset bekommst du als Preset direkt aus dem Missions-Briefing.',
      }, items: [
        { code: 'SRV', text: 'Eigener dedizierter Gameserver' },
        { code: 'DLC', text: 'Keine Pflicht-DLCs bei Hauptevents' },
        { code: 'SYN', text: 'Modset-Preset & Sync-Anleitung im Panel' },
      ] }),
    ],
  }
}

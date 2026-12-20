/**
 * Alle Discord-Nachrichten des Portals an einer Stelle (Adminpanel → Verbindungen → Discord → Nachrichten):
 * je Nachricht an/aus, Format (normale Nachricht mit Text und optionaler Einbettung oder Components V2), Vorlage mit
 * Platzhaltern und bei personenbezogenen Nachrichten das Ziel (Direktnachricht, Channel oder Missions-Channel).
 * Hier liegen nur reine Regeln (Katalog, Standard, Normalisieren, Füllen, Grenzen); Versand und Speichern im Server.
 */
import {
  type AnyVars, type DcTopLevel, DISCORD_MAX_TEXT, fillPlaceholders, fillText, MESSAGE_PLACEHOLDERS, messageProblems, renderMessageComponents,
} from './discord-message.ts'

/** Werte für Platzhalter: {schluessel} → Text */
export type TemplateVars = AnyVars

export const MESSAGE_FORMATS = ['text', 'v2'] as const
export type MessageFormat = typeof MESSAGE_FORMATS[number]
export const MESSAGE_FORMAT_LABELS: Record<MessageFormat, string> = { text: 'Normale Nachricht', v2: 'Components V2' }

/** Ziel personenbezogener Nachrichten: Direktnachricht, fester Channel oder der Channel der Mission (mit Erwähnung) */
export const MESSAGE_DELIVERIES = ['dm', 'channel', 'mission'] as const
export type MessageDelivery = typeof MESSAGE_DELIVERIES[number]
export const MESSAGE_DELIVERY_LABELS: Record<MessageDelivery, string> = { dm: 'Direktnachricht', channel: 'Channel', mission: 'Missions-Channel' }

/**
 * Ping einer Nachricht im Channel (in Direktnachrichten nie): wie in den Einstellungen (nur wo es dort eine Ping-Rolle
 * gibt), keiner, @everyone oder eine gewählte Rolle. Die betroffene Person selbst erwähnt {erwaehnung} im Text.
 */
export const MESSAGE_PINGS = ['default', 'none', 'everyone', 'role'] as const
export type MessagePing = typeof MESSAGE_PINGS[number]
export const MESSAGE_PING_LABELS: Record<MessagePing, string> = { default: 'Wie in den Einstellungen', none: 'Kein Ping', everyone: '@everyone', role: 'Rolle' }

/** Höchste Wartezeit in Tagen (Sanktionen nach dem Einsatz) */
export const MESSAGE_MAX_DELAY_DAYS = 60
/** Höchster Abstand gesammelter Nachrichten in Minuten */
export const MESSAGE_MAX_INTERVAL_MINUTES = 24 * 60

/** Einbettung einer normalen Nachricht; leere Felder fallen weg, ohne Titel und Text gibt es keine Einbettung */
export interface EmbedTemplate {
  title: string
  description: string
  url: string
  /** null = automatisch (EUDEF-Blau, bei der Abschlussstatistik die Farbe des Ergebnisses) */
  color: number | null
  image: string
  footer: string
}

export interface MessageConfig {
  enabled: boolean
  format: MessageFormat
  /** Normale Nachricht: Text (höchstens 2000 Zeichen nach dem Füllen) */
  text: string
  embed: EmbedTemplate | null
  /** Components V2 */
  components: DcTopLevel[]
  /** Nur personenbezogen */
  delivery: MessageDelivery
  /** Nur personenbezogen mit Ziel „Channel“ */
  channelId: string
  /** Ping im Channel */
  ping: MessagePing
  /** Nur bei ping = 'role' */
  pingRoleId: string
  /** Nur Nachrichten mit Wartezeit (MessageDef.delay): Tage nach dem Einsatz */
  delayDays: number
  /** Nur gesammelte Nachrichten (MessageDef.interval): höchstens alle so viele Minuten */
  intervalMinutes: number
  /** Nur Nachrichten mit MessageDef.split: eigene Nachricht (split.key) für den zweiten Fall, z. B. 2nd UP */
  split: boolean
}

export const MESSAGE_GROUPS = [
  { key: 'mission', label: 'Missionen' },
  { key: 'personnel', label: 'Personal' },
  { key: 'person', label: 'Persönlich' },
  { key: 'candidate', label: 'Anwärter' },
  { key: 'portal', label: 'Portal' },
] as const
export type MessageGroup = typeof MESSAGE_GROUPS[number]['key']

export const MESSAGE_KEYS = [
  'mission.intro', 'mission.signup', 'mission.uptier', 'mission.uptier2', 'mission.slotsOpened', 'mission.serverOpen', 'mission.archive', 'mission.stats', 'mission.feedbackResult', 'mission.bingo',
  'person.slotChanged', 'person.slotRemoved', 'person.slotAssigned', 'person.slotRandom', 'person.personnel',
  'personnel.takeover', 'personnel.unit', 'personnel.career', 'personnel.unlock', 'personnel.unlockRule',
  'person.sanction', 'person.specialTime', 'person.leave', 'person.reserve', 'person.feedbackOpen', 'person.inactive', 'person.shop',
  'candidate.interviewScheduled', 'candidate.interviewDeclined', 'candidate.interviewCancelled', 'candidate.interviewCancelledByCandidate',
  'candidate.interviewRequested', 'candidate.interviewNoSlots',
  'portal.changelog', 'portal.statusStart', 'portal.statusEnd', 'portal.clanWish',
] as const
export type MessageKey = typeof MESSAGE_KEYS[number]

export interface Placeholder { key: string, label: string }

/**
 * {ping}: Stelle für den gewählten Ping (@everyone bzw. Rolle). Ohne den Platzhalter steht der Ping vorne. Leer ohne Ping
 * (die Zeile fällt dann weg, wenn sonst nichts drinsteht). Bei Components V2 zeigt er den Ping nur an, gepingt wird mit
 * der eigenen Ping-Nachricht davor.
 */
export const PING_PLACEHOLDER: Placeholder = { key: 'ping', label: 'Gewählter Ping (@everyone oder Rolle); ohne Platzhalter steht er vorne' }

export interface MessageDef {
  key: MessageKey
  group: MessageGroup
  label: string
  /** Wann und wohin, für die Hilfe im Editor */
  description: string
  /** Personenbezogen: Ziel wählbar */
  personal: boolean
  /** Erlaubte Ziele (nur personenbezogen) */
  deliveries: readonly MessageDelivery[]
  /** Wo der Channel eingestellt wird, wenn er nicht in der Nachricht selbst steht */
  channelHint: string
  /**
   * Channel in der Nachricht wählbar; ohne Auswahl dieser Channel aus den Einstellungen (Beschreibung).
   * Personenbezogen nur beim Ziel „Channel“ (ohne Angabe dort Pflicht), sonst immer.
   */
  channelFallback?: string
  /** Die Einstellungen kennen eine Ping-Rolle für diese Nachricht (Ping „Wie in den Einstellungen“) */
  settingsPing?: boolean
  /** Wartezeit in Tagen einstellbar (delayDays) mit dieser Erklärung */
  delay?: string
  /** Abstand in Minuten einstellbar (intervalMinutes) mit dieser Erklärung */
  interval?: string
  /**
   * Haken „eigener Text“: an = für den zweiten Fall gilt die Nachricht `key` (eigener Text, eigener Schalter), aus =
   * diese Nachricht für beide. `own`/`other` benennen die beiden Fälle im Editor.
   */
  split?: { key: MessageKey, label: string, own: string, other: string }
  /** Gehört zu dieser Nachricht (deren split) und steht nicht selbst in der Liste */
  splitOf?: MessageKey
  placeholders: readonly Placeholder[]
  /** Beispielwerte für die Vorschau (Missionswerte kommen vom Server dazu) */
  sample: Record<string, string>
  defaults: MessageConfig
}

/* ------------------------------------------------------------------ Bausteine für die Standards */

export const EUDEF_ACCENT = 0x8DB8E8

const NO_EMBED = null
/** Components-V2-Standard aus einem Text: ein Container mit Akzentlinie */
function v2Of(text: string, link?: { label: string, url: string }): DcTopLevel[] {
  return [{
    type: 17,
    accent_color: EUDEF_ACCENT,
    components: [
      { type: 10, content: text },
      ...(link ? [{ type: 1 as const, components: [{ type: 2 as const, style: 5 as const, label: link.label, url: link.url }] }] : []),
    ],
  }]
}

function cfg(enabled: boolean, text: string, extra: Partial<MessageConfig> = {}): MessageConfig {
  return { enabled, format: 'text', text, embed: NO_EMBED, components: v2Of(text), delivery: 'channel', channelId: '', ping: 'none', pingRoleId: '', delayDays: 0, intervalMinutes: 0, split: false, ...extra }
}
/** Wie cfg, Ping aus den Einstellungen */
function cfgS(enabled: boolean, text: string, extra: Partial<MessageConfig> = {}): MessageConfig {
  return cfg(enabled, text, { ping: 'default', ...extra })
}

const MISSION_PH: readonly Placeholder[] = MESSAGE_PLACEHOLDERS.filter(p => p.key !== 'status')
const ARCHIVE_PH: readonly Placeholder[] = MESSAGE_PLACEHOLDERS
const PERSON_PH: readonly Placeholder[] = [
  { key: 'name', label: 'Rufname der Person' },
  { key: 'erwaehnung', label: 'Erwähnung @Person (nur im Channel; in der Direktnachricht leer)' },
]

const missionText = '## {titel}\n{typ} {nummer}\n**Beginn:** {beginn} ({beginn_relativ})\n**Ende:** {ende}\n**Karte:** {karte}\n**Modset:** {modset}\n**Anmeldung ab:** {anmeldung_ab}\n{ups}\n{link}'
const missionV2 = (head: string, note = ''): DcTopLevel[] => [{
  type: 17,
  accent_color: EUDEF_ACCENT,
  components: [
    { type: 10, content: `${head}## {titel}\n{typ} {nummer}` },
    { type: 14, divider: true, spacing: 1 },
    { type: 10, content: '**Beginn:** {beginn} ({beginn_relativ})\n**Ende:** {ende}\n**Karte:** {karte}\n**Modset:** {modset}\n**Anmeldung ab:** {anmeldung_ab}\n{ups}' },
    ...(note ? [{ type: 10 as const, content: note }] : []),
    { type: 1, components: [{ type: 2, style: 5, label: 'Anmeldung & Briefing', url: '{link}' }] },
  ],
}]

const UPTIER_TEXT = '**{up}:** Slots mit Freigabe „{up}“ sind ab jetzt offen.\n{erinnerung}'

const STATS_LINES = '**Ergebnis:** {ergebnis}\n**Dauer:** {dauer}\n**Anwesend:** {anwesend_anzahl}\n**Einsatzzeit je Person:** {einsatzzeit}\n**Stunden gesamt:** {stunden_gesamt}\n**Fehlen:** {fehlen}\n**Zeus:** {zeus}\n**Abgebrochen:** {abbruch}'

/* ------------------------------------------------------------------ Katalog */

export const MESSAGE_CATALOG: readonly MessageDef[] = [
  {
    key: 'mission.intro',
    group: 'mission',
    label: 'Missions-Channel: erste Nachricht',
    description: 'Erste Nachricht im Channel jeder veröffentlichten Mission. Ändern sich Mission oder Vorlage, bearbeitet der Bot sie beim nächsten Takt.',
    personal: false,
    deliveries: [],
    channelHint: 'eigener Channel der jeweiligen Mission (Kategorie unter Einstellungen → Missions-Channels)',
    placeholders: MISSION_PH,
    sample: {},
    defaults: cfg(true, missionText.replace('\n{link}', '\n{hinweis}\n{link}'), { format: 'v2', components: missionV2('', '{hinweis}') }),
  },
  {
    key: 'mission.signup',
    group: 'mission',
    label: 'Anmeldung offen',
    description: 'Sobald die Anmeldung öffnet, im Missions-Channel.',
    personal: false,
    deliveries: [],
    channelHint: 'eigener Channel der jeweiligen Mission, Ping-Rolle unter Einstellungen → Missions-Channels',
    settingsPing: true,
    placeholders: MISSION_PH,
    sample: {},
    defaults: cfgS(true, '**Die Anmeldung ist offen.**\n{hinweis}\nSlots wählen: {link}', { components: v2Of('**Die Anmeldung ist offen.**\n{hinweis}', { label: 'Slots wählen', url: '{link}' }) }),
  },
  {
    key: 'mission.uptier',
    group: 'mission',
    label: '1st UP / 2nd UP',
    description: 'Zum Zeitpunkt des UPs im Missions-Channel (nicht nachgeholt, wenn der Takt mehr als eine Stunde zu spät kommt). Mit „Eigener Text für 2nd UP“ gilt diese Vorlage nur für den 1st UP.',
    personal: false,
    deliveries: [],
    channelHint: 'eigener Channel der jeweiligen Mission, Ping-Rolle unter Einstellungen → Missions-Channels',
    settingsPing: true,
    split: { key: 'mission.uptier2', label: 'Eigener Text für 2nd UP', own: '1st UP', other: '2nd UP' },
    placeholders: [...MISSION_PH, { key: 'up', label: 'Welcher UP, z. B. 1st UP' }],
    sample: { up: '1st UP' },
    defaults: cfgS(true, UPTIER_TEXT),
  },
  {
    key: 'mission.uptier2',
    group: 'mission',
    label: '2nd UP',
    description: 'Zum Zeitpunkt des 2nd UPs im Missions-Channel, nur mit „Eigener Text für 2nd UP“ bei 1st UP / 2nd UP. Aus = beim 2nd UP keine Nachricht.',
    personal: false,
    deliveries: [],
    channelHint: 'eigener Channel der jeweiligen Mission, Ping-Rolle unter Einstellungen → Missions-Channels',
    settingsPing: true,
    splitOf: 'mission.uptier',
    placeholders: [...MISSION_PH, { key: 'up', label: 'Welcher UP, hier 2nd UP' }],
    sample: { up: '2nd UP' },
    defaults: cfgS(true, UPTIER_TEXT),
  },
  {
    key: 'mission.slotsOpened',
    group: 'mission',
    label: 'Slots geöffnet',
    description: 'Wenn Zeus oder Missionsleitung eine Gruppe „Bei Bedarf“ freigibt oder nachträglich Slots anlegt (veröffentlichte Missionen), im Missions-Channel. Gesammelt: höchstens eine Nachricht im eingestellten Abstand.',
    personal: false,
    deliveries: [],
    channelHint: 'eigener Channel der jeweiligen Mission, Ping-Rolle unter Einstellungen → Missions-Channels',
    settingsPing: true,
    interval: 'Höchstens alle so viele Minuten eine Nachricht je Mission; was dazwischen geöffnet wird, kommt gesammelt in die nächste.',
    placeholders: [...MISSION_PH, { key: 'slots', label: 'Geöffnete Slots je Team, je Zeile' }, { key: 'anzahl', label: 'Anzahl geöffneter Slots' }],
    sample: { slots: '• Bravo: 4 Slots (Schütze, Sanitäter, MG-Schütze, Truppführer)', anzahl: '4' },
    defaults: cfg(true, '**Neue Slots offen:**\n{slots}\nJetzt slotten: {link}', { ping: 'none', intervalMinutes: 30 }),
  },
  {
    key: 'mission.serverOpen',
    group: 'mission',
    label: 'Server offen',
    description: 'Knopf „Server offen“ für Zeus und Missionsleitung auf der Missionsseite; Post in den Missions-Channel. Aus = der Knopf verschwindet.',
    personal: false,
    deliveries: [],
    channelHint: 'eigener Channel der jeweiligen Mission, Ping-Rolle unter Einstellungen → Missions-Channels',
    settingsPing: true,
    placeholders: [...MISSION_PH, { key: 'notiz', label: 'Zusatztext aus dem Knopf' }, { key: 'von', label: 'Wer den Knopf gedrückt hat' }],
    sample: { notiz: 'Passwort wie immer.', von: 'Muster' },
    defaults: cfgS(true, '**Server ist offen, ihr könnt joinen.**\n{notiz}\n— {von}'),
  },
  {
    key: 'mission.archive',
    group: 'mission',
    label: 'Archiv: Zusammenfassung',
    description: 'Nach AAR, Absage oder 24 h nach dem Ende: im Archiv-Channel als Nachricht, im Forum als neuer Beitrag. Aus = keine Zusammenfassung (im Forum entsteht dann auch kein Beitrag).',
    personal: false,
    deliveries: [],
    channelHint: 'Archiv (Einstellungen → Missions-Channels)',
    channelFallback: 'Archiv-Channel aus den Einstellungen',
    placeholders: ARCHIVE_PH,
    sample: {},
    defaults: cfg(true, `**{status}**\n${missionText}`, { format: 'v2', components: missionV2('**{status}**\n') }),
  },
  {
    key: 'mission.stats',
    group: 'mission',
    label: 'Archiv: Abschlussstatistik',
    description: 'Sobald der AAR steht, unter der Zusammenfassung im Archiv (im Forum im Beitrag der Mission), bis 7 Tage nach dem Abschluss.',
    personal: false,
    deliveries: [],
    channelHint: 'Archiv (Einstellungen → Missions-Channels)',
    channelFallback: 'Archiv bzw. Beitrag der Mission im Archiv',
    placeholders: [
      ...MISSION_PH,
      { key: 'ergebnis', label: 'Ergebnis aus dem AAR' },
      { key: 'dauer', label: 'Dauer der Mission' },
      { key: 'anwesend_anzahl', label: 'Anzahl Anwesende' },
      { key: 'anwesende', label: 'Anwesende mit Rolle und Stunden, je Zeile' },
      { key: 'einsatzzeit', label: 'Gutgeschriebene Einsatzzeit je Person' },
      { key: 'stunden_gesamt', label: 'Stunden gesamt (Einsatz, Ausbildung)' },
      { key: 'fehlen', label: 'Fehlen (unentschuldigt, entschuldigt, offen)' },
      { key: 'zeus', label: 'Zeus' },
      { key: 'abbruch', label: 'Abbruch mit Grund (leer, wenn nicht abgebrochen)' },
      { key: 'zusammenfassung', label: 'Zusammenfassung aus dem AAR' },
      { key: 'einsatz_link', label: 'Link zum Einsatz im Portal' },
    ],
    sample: {
      ergebnis: 'Erfolg', dauer: '3 h', anwesend_anzahl: '2', anwesende: '• **Muster** · Truppführer · 3 h\n• **Probe** · Sanitäter · 3 h',
      einsatzzeit: '3 h', stunden_gesamt: '6 h Einsatz', fehlen: '0 unentschuldigt, 1 entschuldigt', zeus: 'Beispiel', abbruch: '',
      zusammenfassung: 'Ziel gesichert, keine Verluste.', einsatz_link: 'https://portal.example/portal/einsaetze/1',
    },
    defaults: cfg(true, '', {
      embed: { title: 'Abschlussstatistik: {titel}', description: `{typ}\n\n**Anwesende**\n{anwesende}\n\n${STATS_LINES}\n\n**Zusammenfassung**\n{zusammenfassung}`, url: '{einsatz_link}', color: null, image: '', footer: '' },
      components: [{ type: 17, accent_color: EUDEF_ACCENT, components: [
        { type: 10, content: '## Abschlussstatistik: {titel}\n{typ}' },
        { type: 14, divider: true, spacing: 1 },
        { type: 10, content: '**Anwesende**\n{anwesende}' },
        { type: 10, content: STATS_LINES },
        { type: 10, content: '**Zusammenfassung**\n{zusammenfassung}' },
        { type: 1, components: [{ type: 2, style: 5, label: 'Zum Einsatz', url: '{einsatz_link}' }] },
      ] }],
    }),
  },
  {
    key: 'mission.feedbackResult',
    group: 'mission',
    label: 'Archiv: Feedback-Ergebnis',
    description: 'Wenn die erste Feedback-Frist (volle Zeit) vorbei ist, bzw. 7 Tage nach dem AAR ohne Staffel: Bewertungen aus dem Feedback mit Vergleich zur letzten Mission derselben Art, im Archiv (im Forum im Beitrag der Mission). Nur Fragen „in der Statistik“, nicht vertrauliche, ab 3 Bewertungen.',
    personal: false,
    deliveries: [],
    channelHint: 'Archiv (Einstellungen → Missions-Channels)',
    channelFallback: 'Archiv bzw. Beitrag der Mission im Archiv',
    placeholders: [
      ...MISSION_PH,
      { key: 'gesamt', label: 'Gesamtbewertung (Mittel der Sterne-Fragen) mit Vergleich, z. B. 3,5 (Vorherige Mission: 4,0)' },
      { key: 'bewertungen', label: 'Jede Frage mit Wert und Vergleich, je Zeile' },
      { key: 'abgaben', label: 'Abgegebene Bögen, z. B. 18 von 24' },
      { key: 'vorher', label: 'Titel der Vergleichsmission (leer ohne)' },
      { key: 'einsatz_link', label: 'Link zum Einsatz im Portal' },
    ],
    sample: {
      gesamt: '3,5 (European Defence 3: 4,0)', bewertungen: '• Mission insgesamt: 3,5 /5 (European Defence 3: 4,0)\n• Zeus: 4,2 /5 (European Defence 3: 4,1)\n• Ausrüstung passend: 92 %',
      abgaben: '18 von 24', vorher: 'European Defence 3', einsatz_link: 'https://portal.example/portal/einsaetze/1',
    },
    defaults: cfg(true, '', {
      embed: { title: 'Feedback: {titel}', description: '**Gesamtbewertung:** {gesamt}\n**Abgegeben:** {abgaben}\n\n{bewertungen}', url: '{einsatz_link}', color: null, image: '', footer: '' },
      components: [{ type: 17, accent_color: EUDEF_ACCENT, components: [
        { type: 10, content: '## Feedback: {titel}\n**Gesamtbewertung:** {gesamt}\n**Abgegeben:** {abgaben}' },
        { type: 14, divider: true, spacing: 1 },
        { type: 10, content: '{bewertungen}' },
      ] }],
    }),
  },
  {
    key: 'mission.bingo',
    group: 'mission',
    label: 'Bingo: Ergebnis',
    description: 'Nach dem Ende einer Bingo-Runde mit Mitspielern.',
    personal: false,
    deliveries: [],
    channelHint: 'Bingo-Channel (Einstellungen → Missions-Bingo)',
    channelFallback: 'Bingo-Channel aus den Einstellungen',
    settingsPing: true,
    placeholders: [
      { key: 'titel', label: 'Titel der Mission' },
      { key: 'sieger', label: 'Platz 1–3 mit Uhrzeit (sonst „Kein Bingo diesmal.“)' },
      { key: 'ereignisse', label: 'Anzahl Ereignisse' },
      { key: 'mitspieler', label: 'Anzahl Mitspieler' },
      { key: 'link', label: 'Link zum Bingo der Mission' },
    ],
    sample: { titel: 'Unternehmen Beispiel', sieger: '1. **Muster** (20:41 Uhr) · 2. **Probe** (20:55 Uhr)', ereignisse: '12', mitspieler: '9', link: 'https://portal.example/portal/missionen/1?tab=bingo' },
    defaults: cfgS(true, '**Bingo · {titel}**\n{sieger}\n{ereignisse} Ereignisse · {mitspieler} Mitspieler\n{link}'),
  },
  {
    key: 'person.slotChanged',
    group: 'person',
    label: 'Slot geändert',
    description: 'Beim Speichern der Slotliste mit „Betroffene benachrichtigen“: an jede Person, deren besetzter Slot geändert, gelöscht oder ausgeschaltet wurde.',
    personal: true,
    deliveries: ['dm', 'mission', 'channel'],
    channelHint: '',
    placeholders: [...MISSION_PH, ...PERSON_PH, { key: 'slot', label: 'Slot (Team · Rolle) vor der Änderung' }, { key: 'aenderung', label: 'Was sich geändert hat' }, { key: 'von', label: 'Wer gespeichert hat' }],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', slot: 'Alpha · Truppführer', aenderung: 'Rolle Truppführer → Gruppenführer, du bleibst eingetragen', von: 'Probe' },
    defaults: cfg(true, '{erwaehnung} **{titel}** ({datum}): Dein Slot {slot} wurde geändert.\n{aenderung}\n{link}', { delivery: 'dm' }),
  },
  {
    key: 'person.slotRemoved',
    group: 'person',
    label: 'Aus dem Slot genommen',
    description: 'Wenn Zeus oder Missionsleitung jemanden austrägt oder durch eine andere Person ersetzt.',
    personal: true,
    deliveries: ['dm', 'mission', 'channel'],
    channelHint: '',
    placeholders: [...MISSION_PH, ...PERSON_PH, { key: 'slot', label: 'Slot (Team · Rolle)' }, { key: 'von', label: 'Wer ausgetragen hat' }],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', slot: 'Alpha · Truppführer', von: 'Probe' },
    defaults: cfg(false, '{erwaehnung} **{titel}** ({datum}): {von} hat dich aus dem Slot {slot} genommen. Bitte such dir einen neuen Slot: {link}', { delivery: 'dm' }),
  },
  {
    key: 'person.slotAssigned',
    group: 'person',
    label: 'In einen Slot eingeteilt',
    description: 'Wenn Zeus oder Missionsleitung jemanden auf einen Slot setzt (auch als fester Inhaber).',
    personal: true,
    deliveries: ['dm', 'mission', 'channel'],
    channelHint: '',
    placeholders: [...MISSION_PH, ...PERSON_PH, { key: 'slot', label: 'Slot (Team · Rolle)' }, { key: 'von', label: 'Wer eingeteilt hat' }],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', slot: 'Alpha · Truppführer', von: 'Probe' },
    defaults: cfg(false, '{erwaehnung} **{titel}** ({datum}): {von} hat dich als {slot} eingeteilt.\n{link}', { delivery: 'dm' }),
  },
  {
    key: 'person.slotRandom',
    group: 'person',
    label: 'Per Zufall eingeteilt',
    description: 'Wenn jemand per Zufall auf einen Slot kommt: „Zufälliger Slot“, „Jetzt verteilen“ der Missionsleitung oder die Verteilung zum Missionsbeginn.',
    personal: true,
    deliveries: ['dm', 'mission', 'channel'],
    channelHint: '',
    placeholders: [
      ...MISSION_PH,
      ...PERSON_PH,
      { key: 'slot', label: 'Slot (Team · Rolle)' },
      { key: 'team', label: 'Team' },
      { key: 'rolle', label: 'Rolle' },
      { key: 'art', label: '„Zufälliger Slot“, „Verteilung durch …“ oder „Verteilung zum Missionsbeginn“' },
    ],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', slot: 'Alpha – Sanitäter', team: 'Alpha', rolle: 'Sanitäter', art: 'Verteilung zum Missionsbeginn' },
    defaults: cfg(true, '{erwaehnung} **{titel}** ({datum}): Du wurdest per Zufall als **{slot}** eingeteilt ({art}).\n{link}', { delivery: 'dm' }),
  },
  {
    key: 'person.personnel',
    group: 'personnel',
    label: 'Personalankündigung',
    description: 'Beförderungen und Degradierungen. Im Channel gehen alle fälligen als eine Nachricht raus ({liste}); als Direktnachricht bekommt jede Person ihre eigene.',
    personal: true,
    deliveries: ['channel', 'dm'],
    channelHint: 'Channel und Ping unter Einstellungen → Personalankündigung',
    channelFallback: 'Channel der Personalankündigung',
    settingsPing: true,
    placeholders: [
      { key: 'liste', label: 'Alle Rangänderungen, je Zeile (in der Direktnachricht nur die eigene)' },
      ...PERSON_PH,
      { key: 'rang_alt', label: 'Bisheriger Rang (nur Direktnachricht)' },
      { key: 'rang_neu', label: 'Neuer Rang (nur Direktnachricht)' },
      { key: 'art', label: 'befördert, degradiert oder Degradierung zurückgenommen (nur Direktnachricht)' },
      { key: 'grund', label: 'Begründung der Beförderung mit Verfasser, z. B. „Grund – von X“ (nur Direktnachricht; in {liste} steht sie in der Zeile)' },
      { key: 'grund_text', label: 'Nur die Begründung (nur Direktnachricht)' },
      { key: 'grund_von', label: 'Wer die Begründung eingetragen hat (nur Direktnachricht)' },
    ],
    sample: { liste: '• **Muster** (<@100000000000000001>) wurde zum **Gefreiter** befördert (Herausragende Leistung als Gruppenführer – von Probe) (bisher Jäger).', name: '', erwaehnung: '', rang_alt: '', rang_neu: '', art: '', grund: '', grund_text: '', grund_von: '' },
    defaults: cfg(true, '**Personalankündigung**\n{liste}', { delivery: 'channel', ping: 'everyone' }),
  },
  {
    key: 'personnel.takeover',
    group: 'personnel',
    label: 'Aufnahme in die Mannschaft',
    description: 'Wenn ein Anwärter übernommen wird (Mitglieder › „In die Mannschaft übernehmen“).',
    personal: true,
    deliveries: ['channel', 'dm'],
    channelHint: '',
    channelFallback: 'Channel der Personalankündigung',
    placeholders: [...PERSON_PH, { key: 'rang', label: 'Rang nach der Übernahme' }, { key: 'laufbahn', label: 'Laufbahn' }, { key: 'oe', label: 'OE (leer ohne Zuordnung)' }, { key: 'von', label: 'Wer übernommen hat' }],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', rang: 'Jäger', laufbahn: 'Mannschaft', oe: '2. OE', von: 'Probe' },
    defaults: cfg(true, '**Willkommen in der Mannschaft!**\n{erwaehnung} **{name}** wurde aufgenommen und ist jetzt **{rang}**.', { ping: 'everyone' }),
  },
  {
    key: 'personnel.unit',
    group: 'personnel',
    label: 'OE-Wechsel',
    description: 'Wenn jemand in eine andere OE versetzt wird (Akte › Verwaltung › Laufbahn, Dienstposten, OE).',
    personal: true,
    deliveries: ['channel', 'dm'],
    channelHint: '',
    channelFallback: 'Channel der Personalankündigung',
    placeholders: [...PERSON_PH, { key: 'oe_alt', label: 'Bisherige OE' }, { key: 'oe_neu', label: 'Neue OE' }, { key: 'von', label: 'Wer versetzt hat' }],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', oe_alt: '1. OE', oe_neu: '2. OE', von: 'Probe' },
    defaults: cfg(true, '{erwaehnung} **{name}** wechselt von {oe_alt} zur **{oe_neu}**.'),
  },
  {
    key: 'personnel.career',
    group: 'personnel',
    label: 'Laufbahn und Dienstposten',
    description: 'Wenn sich Laufbahn oder Dienstposten ändern (Akte › Verwaltung). Eine Nachricht je Speichern.',
    personal: true,
    deliveries: ['channel', 'dm'],
    channelHint: '',
    channelFallback: 'Channel der Personalankündigung',
    placeholders: [
      ...PERSON_PH,
      { key: 'aenderung', label: 'Alle Änderungen, je Zeile' },
      { key: 'laufbahn_alt', label: 'Bisherige Laufbahn (leer, wenn gleich)' },
      { key: 'laufbahn_neu', label: 'Neue Laufbahn (leer, wenn gleich)' },
      { key: 'posten_neu', label: 'Übernommene Dienstposten' },
      { key: 'posten_weg', label: 'Abgegebene Dienstposten' },
      { key: 'von', label: 'Wer geändert hat' },
    ],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', aenderung: '• Laufbahn: Mannschaft → Unteroffiziere\n• Neuer Dienstposten: Truppführer', laufbahn_alt: 'Mannschaft', laufbahn_neu: 'Unteroffiziere', posten_neu: 'Truppführer', posten_weg: '', von: 'Probe' },
    defaults: cfg(true, '{erwaehnung} **{name}**\n{aenderung}'),
  },
  {
    key: 'personnel.unlock',
    group: 'personnel',
    label: 'Slotfreigabe erteilt',
    description: 'Wenn jemand für eine Rolle freigeschaltet wird oder ein UP bekommt (Akte › Slotfreigaben). Nur Verbesserungen, keine Entzüge.',
    personal: true,
    deliveries: ['channel', 'dm'],
    channelHint: '',
    channelFallback: 'Channel der Personalankündigung',
    placeholders: [...PERSON_PH, { key: 'freigaben', label: 'Rolle und Stufe, je Zeile' }, { key: 'rollen', label: 'Nur die Rollen, mit Komma' }, { key: 'von', label: 'Wer freigegeben hat' }],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', freigaben: '• Truppführer: Freigeschaltet\n• Sanitäter: Fest ab 1st UP', rollen: 'Truppführer, Sanitäter', von: 'Probe' },
    defaults: cfg(true, '{erwaehnung} **{name}** hat neue Slotfreigaben:\n{freigaben}'),
  },
  {
    key: 'personnel.unlockRule',
    group: 'personnel',
    label: 'Slotfreigabe durch Regel',
    description: 'Wenn eine bedingte Freigabe (Rollen & Bereiche › Regeln) oder das Ausbildungscenter jemandem eine bessere Stufe gibt: nach dem Speichern der Regeln, einer Rangänderung, einer Freigabe der Bedingungsrolle oder erfüllten Ausbildungsbedingungen. Nur Verbesserungen. Eine neue Regel kann viele Mitglieder auf einmal betreffen, dann kommt je Person eine Nachricht.',
    personal: true,
    deliveries: ['channel', 'dm'],
    channelHint: '',
    channelFallback: 'Channel der Personalankündigung',
    placeholders: [
      ...PERSON_PH,
      { key: 'freigaben', label: 'Rolle und Stufe, je Zeile' },
      { key: 'freigaben_regel', label: 'Rolle, Stufe und Bedingung der Regel, je Zeile' },
      { key: 'rollen', label: 'Nur die Rollen, mit Komma' },
      { key: 'regeln', label: 'Bedingungen der Regeln, mit Semikolon' },
      { key: 'von', label: 'Wer es ausgelöst hat (bzw. „Ausbildungscenter“)' },
    ],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', freigaben: '• Truppführer: Fest ab 1st UP', freigaben_regel: '• Truppführer: Fest ab 1st UP (Gruppenführer mindestens Freigeschaltet)', rollen: 'Truppführer', regeln: 'Gruppenführer mindestens Freigeschaltet', von: 'Probe' },
    defaults: cfg(true, '{erwaehnung} **{name}** hat durch eine Regel neue Slotfreigaben:\n{freigaben_regel}'),
  },
  {
    key: 'person.sanction',
    group: 'person',
    label: 'Sanktion',
    description: 'An die Person mit der Mitteilung aus der Sanktion. Von Hand verhängt: sofort. Automatisch (unentschuldigt gefehlt): frühestens mit dem Abschluss des AARs und nach der Wartezeit ab Einsatzende; wird sie vorher zurückgenommen, geht nichts raus.',
    personal: true,
    deliveries: ['dm', 'channel'],
    channelHint: '',
    delay: 'Automatische Sanktionen erst so viele Tage nach dem Ende des Einsatzes senden (0 = gleich mit dem AAR). Bis dahin lassen sich Fehler in der Nachbearbeitung korrigieren.',
    placeholders: [
      ...PERSON_PH,
      { key: 'mitteilung', label: 'Mitteilung wie beim Verhängen (Vergehen, Stufe, Strafen, Begründung)' },
      { key: 'vergehen', label: 'Vergehen' },
      { key: 'stufe', label: 'Stufe' },
      { key: 'art', label: '„automatisch“ oder „durch …“' },
    ],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', mitteilung: 'Hallo Muster,\ndu hast beim Manöver unentschuldigt gefehlt (Stufe 1). Strafe: Verwarnung.', vergehen: 'Unentschuldigtes Fehlen', stufe: '1', art: 'automatisch' },
    defaults: cfg(true, '{erwaehnung} {mitteilung}', { delivery: 'dm', delayDays: 2 }),
  },
  {
    key: 'person.specialTime',
    group: 'person',
    label: 'Zeit gutgeschrieben',
    description: 'Wenn jemand von Hand Einsatz- oder Ausbildungszeit gutschreibt oder abzieht (Akte › Stunden › Besondere Zeit). Abzüge aus Sanktionen stehen in der Sanktion.',
    personal: true,
    deliveries: ['dm', 'channel'],
    channelHint: '',
    placeholders: [...PERSON_PH, { key: 'stunden', label: 'Stunden mit Vorzeichen, z. B. +4 h' }, { key: 'art', label: 'Einsatzzeit oder Ausbildungszeit' }, { key: 'bereich', label: 'Bereich (Kürzel)' }, { key: 'grund', label: 'Grund' }, { key: 'von', label: 'Wer gebucht hat' }],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', stunden: '+4 h', art: 'Einsatzzeit', bereich: 'INF', grund: 'Nachtrag Ausbildung', von: 'Probe' },
    defaults: cfg(true, '{erwaehnung} {von} hat dir **{stunden} {art}** ({bereich}) gebucht.\nGrund: {grund}', { delivery: 'dm' }),
  },
  {
    key: 'person.leave',
    group: 'person',
    label: 'Urlaub',
    description: 'Wenn ein Urlaubsantrag bestätigt oder abgelehnt wird oder jemand anderes den Urlaub zurücknimmt oder vorzeitig beendet.',
    personal: true,
    deliveries: ['dm', 'channel'],
    channelHint: '',
    placeholders: [...PERSON_PH, { key: 'status', label: 'bestätigt, abgelehnt, zurückgenommen oder vorzeitig beendet' }, { key: 'zeitraum', label: 'Zeitraum des Urlaubs' }, { key: 'zurueck', label: '„Wieder da ab …“ (nur beim vorzeitigen Ende)' }, { key: 'von', label: 'Wer entschieden hat' }],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', status: 'bestätigt', zeitraum: 'vom 20.12.2026 bis 06.01.2027', zurueck: '', von: 'Probe' },
    defaults: cfg(true, '{erwaehnung} Dein Urlaub {zeitraum} wurde von {von} **{status}**.\n{zurueck}', { delivery: 'dm' }),
  },
  {
    key: 'person.reserve',
    group: 'person',
    label: 'Reserve',
    description: 'Wenn jemand in die Reserve (OE der Art Reserve) versetzt wird oder aus ihr zurückkommt.',
    personal: true,
    deliveries: ['dm', 'channel'],
    channelHint: '',
    placeholders: [...PERSON_PH, { key: 'aenderung', label: '„in die Reserve versetzt“ oder „aus der Reserve zurück (…)“' }, { key: 'oe', label: 'Neue OE' }, { key: 'von', label: 'Wer versetzt hat' }],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', aenderung: 'in die Reserve versetzt', oe: 'Reserve', von: 'Probe' },
    defaults: cfg(true, '{erwaehnung} Du wurdest von {von} {aenderung}.', { delivery: 'dm' }),
  },
  {
    key: 'person.inactive',
    group: 'person',
    label: 'Inaktive anschreiben',
    description: 'Von Hand unter Mitglieder › Inaktive (Recht „Inaktive anschreiben & als aktiv markieren“), einzeln oder an alle Inaktiven. Beim Senden lässt sich ein Zusatz schreiben ({zusatz}).',
    personal: true,
    deliveries: ['dm', 'channel'],
    channelHint: '',
    placeholders: [
      ...PERSON_PH,
      { key: 'zuletzt', label: 'Zuletzt aktiv (Datum, „nie“ ohne Eintrag)' },
      { key: 'tage', label: 'Tage seit zuletzt aktiv (leer ohne Eintrag)' },
      { key: 'zusatz', label: 'Zusatz, der beim Senden geschrieben wird (leer ohne)' },
      { key: 'von', label: 'Wer die Nachricht schickt' },
      { key: 'link', label: 'Link zu den Missionen im Portal' },
    ],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', zuletzt: '20.10.2026', tage: '50', zusatz: 'Am Samstag ist Kampagnenstart, wir würden uns freuen!', von: 'Probe', link: 'https://portal.example/portal/missionen' },
    defaults: cfg(true, '{erwaehnung} Hallo {name}, wir haben dich seit dem {zuletzt} nicht mehr bei uns gesehen. Ist alles in Ordnung? Schau gern wieder vorbei oder gib uns kurz Bescheid, wenn du gerade keine Zeit hast.\n{zusatz}\nNächste Einsätze: {link}\n– {von}', { delivery: 'dm' }),
  },
  {
    key: 'person.shop',
    group: 'person',
    label: 'Shop',
    description: 'Zusätzlich zur Glocke bei allem, was den eigenen Shop betrifft: Kauf bestätigt oder abgelehnt, Abo verlängert, pausiert oder abgelaufen, Erstattung, jeder Schritt einer Anfrage (individuelle Items, Dienstleistungen) und bald ablaufende Fristen. Standard aus.',
    personal: true,
    deliveries: ['dm', 'channel'],
    channelHint: '',
    placeholders: [
      ...PERSON_PH,
      { key: 'titel', label: 'Kurztitel wie in der Glocke, z. B. „Kauf bestätigt“' },
      { key: 'text', label: 'Text wie in der Glocke' },
      { key: 'link', label: 'Link ins Portal (Bibliothek oder Anfrage)' },
    ],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', titel: 'Neues Angebot', text: '„Uniform-Reskin“: 400 Credits, etwa 2 Wochen.', link: 'https://portal.example/portal/bibliothek?reiter=anfragen' },
    defaults: cfg(false, '{erwaehnung} **{titel}**\n{text}\n{link}', { delivery: 'dm' }),
  },
  {
    key: 'person.feedbackOpen',
    group: 'person',
    label: 'Feedback offen',
    description: 'An alle Teilnehmer und Zeus, sobald der AAR veröffentlicht ist: das Feedback kann ausgefüllt werden, mit Frist und Staffel (Missionen › AAR-Gutschrift).',
    personal: true,
    deliveries: ['dm', 'mission', 'channel'],
    channelHint: '',
    placeholders: [
      ...MISSION_PH,
      ...PERSON_PH,
      { key: 'frist', label: 'Satz mit Frist und Prozent, z. B. „Bitte bis … ausfüllen, dann bekommst du 100 % deiner Zeit.“ (bzw. Pflicht/freiwillig)' },
      { key: 'frist_datum', label: 'Ende der ersten Stufe (leer ohne Staffel)' },
      { key: 'staffel', label: 'Alle Stufen, z. B. bis … 100 % · bis … 75 % · danach 0 % (leer ohne Staffel)' },
      { key: 'pflicht', label: 'Pflicht oder freiwillig' },
      { key: 'feedback_link', label: 'Link direkt zum Feedbackbogen' },
    ],
    sample: { name: 'Muster', erwaehnung: '<@100000000000000001>', frist: 'Bitte bis <t:1765922399:f> ausfüllen, dann bekommst du 100 % deiner Zeit.', frist_datum: '<t:1765922399:f>', staffel: 'bis <t:1765922399:f>: 100 % · bis <t:1766527199:f>: 75 % · danach 0 %', pflicht: 'Pflicht', feedback_link: 'https://portal.example/portal/einsaetze/1?feedback=1' },
    defaults: cfg(true, '{erwaehnung} Der AAR zu **{titel}** ({datum}) ist da, du kannst jetzt dein Feedback abgeben.\n{frist}\nStaffel: {staffel}\n{feedback_link}', { delivery: 'dm' }),
  },
  {
    key: 'candidate.interviewScheduled',
    group: 'candidate',
    label: 'Gesprächstermin bestätigt',
    description: 'An den Anwärter, wenn ein Prüfer einen Wunschtermin bestätigt.',
    personal: true,
    deliveries: ['dm', 'channel'],
    channelHint: '',
    placeholders: [
      { key: 'name', label: 'Discord-Name des Anwärters' },
      { key: 'erwaehnung', label: 'Erwähnung @Anwärter (nur im Channel)' },
      { key: 'termin', label: 'Termin (Datum und Uhrzeit)' },
      { key: 'pruefer', label: 'Prüfer' },
    ],
    sample: { name: 'neuling', erwaehnung: '<@100000000000000002>', termin: 'Fr, 11.12. 19:30 Uhr', pruefer: 'Muster' },
    defaults: cfg(true, '{erwaehnung} Dein Gesprächstermin (Kennenlernen & Techcheck) bei der EUDEF steht: {termin} mit {pruefer} auf dem TeamSpeak. Absagen kannst du auf deiner Profilseite im Portal.', { delivery: 'dm' }),
  },
  {
    key: 'candidate.interviewDeclined',
    group: 'candidate',
    label: 'Terminanfrage abgelehnt',
    description: 'An den Anwärter, wenn ein Prüfer die offene Anfrage ablehnt.',
    personal: true,
    deliveries: ['dm', 'channel'],
    channelHint: '',
    placeholders: [
      { key: 'name', label: 'Discord-Name des Anwärters' },
      { key: 'erwaehnung', label: 'Erwähnung @Anwärter (nur im Channel)' },
      { key: 'grund', label: 'Begründung des Prüfers' },
    ],
    sample: { name: 'neuling', erwaehnung: '<@100000000000000002>', grund: 'Diese Woche ist niemand da.' },
    defaults: cfg(true, '{erwaehnung} Deine Terminanfrage bei der EUDEF wurde abgelehnt: {grund} Du kannst im Portal neue Wunschtermine wählen.', { delivery: 'dm' }),
  },
  {
    key: 'candidate.interviewCancelled',
    group: 'candidate',
    label: 'Gesprächstermin abgesagt (vom Prüfer)',
    description: 'An den Anwärter, wenn ein Prüfer den bestätigten Termin absagt.',
    personal: true,
    deliveries: ['dm', 'channel'],
    channelHint: '',
    placeholders: [
      { key: 'name', label: 'Discord-Name des Anwärters' },
      { key: 'erwaehnung', label: 'Erwähnung @Anwärter (nur im Channel)' },
      { key: 'termin', label: 'Termin (Datum und Uhrzeit)' },
      { key: 'grund', label: 'Begründung' },
    ],
    sample: { name: 'neuling', erwaehnung: '<@100000000000000002>', termin: 'Fr, 11.12. 19:30 Uhr', grund: 'Prüfer krank.' },
    defaults: cfg(true, '{erwaehnung} Dein Gesprächstermin bei der EUDEF am {termin} wurde abgesagt: {grund} Bitte wähle im Portal neue Wunschtermine.', { delivery: 'dm' }),
  },
  {
    key: 'candidate.interviewCancelledByCandidate',
    group: 'candidate',
    label: 'Gesprächstermin abgesagt (vom Anwärter)',
    description: 'An den Prüfer, wenn der Anwärter den bestätigten Termin absagt.',
    personal: true,
    deliveries: ['dm', 'channel'],
    channelHint: '',
    placeholders: [
      { key: 'name', label: 'Discord-Name des Anwärters' },
      { key: 'erwaehnung', label: 'Erwähnung @Prüfer (nur im Channel)' },
      { key: 'pruefer', label: 'Prüfer' },
      { key: 'termin', label: 'Termin (Datum und Uhrzeit)' },
      { key: 'grund', label: 'Grund des Anwärters (kann leer sein)' },
    ],
    sample: { name: 'neuling', erwaehnung: '<@100000000000000001>', pruefer: 'Muster', termin: 'Fr, 11.12. 19:30 Uhr', grund: 'Kurzfristig verhindert.' },
    defaults: cfg(true, '{erwaehnung} Der Gesprächstermin mit {name} am {termin} wurde vom Anwärter abgesagt.\nGrund: {grund}', { delivery: 'dm' }),
  },
  {
    key: 'candidate.interviewRequested',
    group: 'candidate',
    label: 'Neue Terminanfrage (an Prüfer)',
    description: 'An jeden Prüfer, der laut Anwesenheit an mindestens einem der Wunschtermine Zeit hat, sobald ein Anwärter Termine für Kennenlernen & Techcheck anfragt.',
    personal: true,
    deliveries: ['dm', 'channel'],
    channelHint: '',
    placeholders: [
      { key: 'name', label: 'Discord-Name des Anwärters' },
      { key: 'erwaehnung', label: 'Erwähnung @Prüfer (nur im Channel)' },
      { key: 'pruefer', label: 'Rufname des Prüfers' },
      { key: 'termine', label: 'Wunschtermine, an denen dieser Prüfer Zeit hat' },
      { key: 'alle_termine', label: 'Alle Wunschtermine' },
      { key: 'hinweis', label: 'Hinweis des Anwärters (kann leer sein)' },
      { key: 'link', label: 'Link zur Anwesenheit im Profil (dort bestätigen)' },
    ],
    sample: { name: 'neuling', erwaehnung: '<@100000000000000001>', pruefer: 'Muster', termine: 'Fr. 11.12., 19:30 Uhr', alle_termine: 'Fr. 11.12., 19:00 Uhr · Fr. 11.12., 19:30 Uhr', hinweis: 'Ab 19 Uhr Zeit.', link: 'https://portal.example/portal/profil?tab=anw' },
    defaults: cfg(true, '{erwaehnung} Neue Terminanfrage für Kennenlernen & Techcheck von {name}.\nDu hast Zeit: {termine}\nHinweis: {hinweis}\nBestätigen: {link}', { delivery: 'dm' }),
  },
  {
    key: 'candidate.interviewNoSlots',
    group: 'candidate',
    label: 'Keine Termine frei (an Prüfer)',
    description: 'An alle Prüfer, wenn ein Anwärter einen Termin buchen will, aber gerade kein Termin frei ist. Höchstens einmal am Tag je Anwärter.',
    personal: true,
    deliveries: ['dm', 'channel'],
    channelHint: '',
    placeholders: [
      { key: 'name', label: 'Discord-Name des Anwärters' },
      { key: 'erwaehnung', label: 'Erwähnung @Prüfer (nur im Channel)' },
      { key: 'pruefer', label: 'Rufname des Prüfers' },
      { key: 'link', label: 'Link zur Anwesenheit im Profil' },
    ],
    sample: { name: 'neuling', erwaehnung: '<@100000000000000001>', pruefer: 'Muster', link: 'https://portal.example/portal/profil?tab=anw' },
    defaults: cfg(true, '{erwaehnung} {name} möchte einen Termin für Kennenlernen & Techcheck buchen, aber gerade ist kein Termin frei. Bitte trag deine Anwesenheit ein: {link}', { delivery: 'dm' }),
  },
  {
    key: 'portal.changelog',
    group: 'portal',
    label: 'Changelog',
    description: 'Beim Veröffentlichen einer Ausgabe oder per „Auf Discord posten“ in der Redaktion. Nur Punkte „für alle“.',
    personal: false,
    deliveries: [],
    channelHint: 'Channel und Ping unter Einstellungen → Changelog',
    channelFallback: 'Changelog-Channel aus den Einstellungen',
    settingsPing: true,
    placeholders: [
      { key: 'titel', label: 'Titel der Ausgabe' },
      { key: 'inhalt', label: 'Zusammenfassung und Punkte nach Art' },
      { key: 'ausgabe', label: 'Ausgabe, z. B. „Ausgabe 12“ (leer ohne Nummer)' },
      { key: 'datum', label: 'Datum der Ausgabe' },
      { key: 'fusszeile', label: 'Ausgabe und Datum, z. B. „Ausgabe 12 · 09.12.2026“' },
      { key: 'bild', label: 'Titelbild (Adresse)' },
      { key: 'link', label: 'Link zum Changelog im Portal' },
    ],
    sample: { titel: 'Dezember-Update', inhalt: 'Viele kleine Verbesserungen.\n\n**Neu**\n• Missionen: Slot-Rotation', ausgabe: 'Ausgabe 12', datum: '09.12.2026', fusszeile: 'Ausgabe 12 · 09.12.2026', bild: '', link: 'https://portal.example/portal/changelog' },
    defaults: cfgS(true, '', {
      embed: { title: '{titel}', description: '{inhalt}', url: '{link}', color: null, image: '{bild}', footer: '{fusszeile}' },
      components: [{ type: 17, accent_color: EUDEF_ACCENT, components: [
        { type: 10, content: '## {titel}\n{inhalt}' },
        { type: 12, items: [{ media: { url: '{bild}' } }] },
        { type: 10, content: '-# {fusszeile}' },
        { type: 1, components: [{ type: 2, style: 5, label: 'Zum Changelog', url: '{link}' }] },
      ] }],
    }),
  },
  {
    key: 'portal.statusStart',
    group: 'portal',
    label: 'Status: Störung, Wartung, Info',
    description: 'Sobald eine Meldung der Statusseite mit „In Discord posten“ beginnt. Bei Info ohne Ping.',
    personal: false,
    deliveries: [],
    channelHint: 'Channel und Ping unter Verbindungen → Status',
    channelFallback: 'Status-Channel aus Verbindungen → Status',
    settingsPing: true,
    placeholders: [
      { key: 'kopf', label: 'Symbol und Art mit Titel, z. B. 🔴 Störung: TeamSpeak' },
      { key: 'art', label: 'Störung, Wartung oder Info' },
      { key: 'titel', label: 'Titel der Meldung' },
      { key: 'dienste', label: 'Betroffene Dienste' },
      { key: 'seit', label: 'Beginn' },
      { key: 'bis', label: '„bis …“ bei Wartung und Info mit Ende, sonst leer' },
      { key: 'text', label: 'Text der Meldung' },
      { key: 'link', label: 'Link zur Statusseite' },
    ],
    sample: { kopf: '🔧 Wartung: Gameserver-Update', art: 'Wartung', titel: 'Gameserver-Update', dienste: 'Gameserver', seit: '<t:1765306800:f>', bis: ' bis <t:1765314000:f>', text: 'Neues Modset wird aufgespielt.', link: 'https://portal.example/portal/status' },
    defaults: cfgS(true, '**{kopf}**\nBetrifft: {dienste} · seit {seit}{bis}\n{text}\n{link}'),
  },
  {
    key: 'portal.statusEnd',
    group: 'portal',
    label: 'Status: Entwarnung',
    description: 'Wenn eine gepostete Meldung vorbei ist.',
    personal: false,
    deliveries: [],
    channelHint: 'Channel unter Verbindungen → Status',
    channelFallback: 'Channel der Störungsmeldung',
    placeholders: [
      { key: 'kopf', label: 'Symbol und Art mit Titel, z. B. 🟢 Behoben: TeamSpeak' },
      { key: 'titel', label: 'Titel der Meldung' },
      { key: 'dienste', label: 'Betroffene Dienste' },
      { key: 'dauer', label: 'Dauer' },
      { key: 'link', label: 'Link zur Statusseite' },
    ],
    sample: { kopf: '🟢 Wartung beendet: Gameserver-Update', titel: 'Gameserver-Update', dienste: 'Gameserver', dauer: '1 h 55 min', link: 'https://portal.example/portal/status' },
    defaults: cfg(true, '**{kopf}**\nBetrifft: {dienste} · Dauer {dauer}'),
  },
  {
    key: 'portal.clanWish',
    group: 'portal',
    label: 'Wunschwand: neuer Wunsch',
    description: 'Wenn jemand einen Wunsch auf die Wunschwand schreibt. Bei „ohne meinen Namen“ steht „Anonym“ statt des Namens. Ohne Channel kein Post.',
    personal: false,
    deliveries: [],
    channelHint: 'Channel hier in der Nachricht wählen',
    channelFallback: 'kein Post',
    placeholders: [
      { key: 'text', label: 'Text des Wunsches' },
      { key: 'thema', label: 'Thema mit Trenner, z. B. „ · Ausbildung“ (leer ohne Thema)' },
      { key: 'von', label: 'Rufname oder „Anonym“' },
      { key: 'link', label: 'Link zum Wunsch im Portal' },
    ],
    sample: { text: 'Einmal im Monat eine Nachtmission mit NVG-Pflicht.', thema: ' · Missionen & Kampagnen', von: 'Muster', link: 'https://portal.example/portal/wunschwand#wunsch-12' },
    defaults: cfg(false, '💡 **Neuer Wunsch auf der Wunschwand**{thema}\n> {text}\n— {von} · +1 geben: {link}'),
  },
]

/** Ping einer Nachricht im Channel: Rolle, @everyone oder keiner (`settingsRoleId` = Ping-Rolle aus den Einstellungen) */
export function resolvePing(c: Pick<MessageConfig, 'ping' | 'pingRoleId'>, settingsRoleId?: string): { everyone?: true, roleId?: string } {
  if (c.ping === 'everyone') return { everyone: true }
  if (c.ping === 'role') return c.pingRoleId ? { roleId: c.pingRoleId } : {}
  if (c.ping === 'default' && settingsRoleId) return { roleId: settingsRoleId }
  return {}
}

export const MESSAGE_DEFS: Readonly<Record<MessageKey, MessageDef>> = Object.fromEntries(MESSAGE_CATALOG.map(d => [d.key, d])) as Record<MessageKey, MessageDef>

export type MessageConfigs = Record<MessageKey, MessageConfig>

/**
 * Welche Nachricht für einen Fall gilt: bei Nachrichten mit „eigenem Text“ (split) und gesetztem Haken die zweite
 * (z. B. 2nd UP), sonst die Nachricht selbst. `null`, wenn die geltende ausgeschaltet ist.
 */
export function splitMessage(configs: MessageConfigs, key: MessageKey, second: boolean): MessageConfig | null {
  const def = MESSAGE_DEFS[key]
  const c = second && def.split && configs[key].split ? configs[def.split.key] : configs[key]
  return c.enabled ? c : null
}

export function defaultMessageConfigs(): MessageConfigs {
  return Object.fromEntries(MESSAGE_CATALOG.map(d => [d.key, structuredClone(d.defaults)])) as MessageConfigs
}

/* ------------------------------------------------------------------ Füllen */

export interface RenderedEmbed {
  title?: string
  description?: string
  url?: string
  color?: number
  image?: { url: string }
  footer?: { text: string }
}

/** Fertige Nachricht: entweder Components V2 oder Text mit Einbettungen */
export interface RenderedMessage {
  components?: DcTopLevel[]
  content?: string
  embeds?: RenderedEmbed[]
}

const isUrl = (u: string) => /^https?:\/\/\S+$/.test(u)

/** Einbettung füllen; ohne Titel und Text keine */
export function renderEmbed(t: EmbedTemplate, vars: TemplateVars, autoColor = EUDEF_ACCENT): RenderedEmbed | null {
  const title = fillText(t.title, vars).trim().slice(0, 256)
  const description = fillText(t.description, vars).trim()
  if (!title && !description) return null
  const url = fillPlaceholders(t.url, vars).trim()
  const image = fillPlaceholders(t.image, vars).trim()
  const footer = fillText(t.footer, vars).trim().slice(0, 2048)
  return {
    ...(title ? { title } : {}),
    ...(description ? { description: description.length > 4096 ? `${description.slice(0, 4090)}\n…` : description } : {}),
    ...(isUrl(url) ? { url } : {}),
    color: t.color ?? autoColor,
    ...(isUrl(image) ? { image: { url: image } } : {}),
    ...(footer ? { footer: { text: footer } } : {}),
  }
}

/** Vorlage mit Werten füllen; das Format der Nachricht entscheidet, was entsteht */
export function renderMessage(c: MessageConfig, vars: TemplateVars, opts: { autoColor?: number } = {}): RenderedMessage {
  if (c.format === 'v2') return { components: renderMessageComponents(c.components, vars) }
  const content = fillText(c.text, vars).trim()
  const embed = c.embed ? renderEmbed(c.embed, vars, opts.autoColor) : null
  return { ...(content ? { content } : {}), ...(embed ? { embeds: [embed] } : {}) }
}

/** Verstöße gegen Discord-Grenzen einer gefüllten Nachricht; leer = sendbar */
export function renderedProblems(m: RenderedMessage): string[] {
  if (m.components) return messageProblems(m.components)
  const p: string[] = []
  if (!m.content && !m.embeds?.length) p.push('Die Nachricht ist leer.')
  if ((m.content?.length ?? 0) > 2000) p.push(`Zu viel Text: ${m.content!.length} von höchstens 2000 Zeichen.`)
  const e = m.embeds?.[0]
  if (e && (e.title?.length ?? 0) + (e.description?.length ?? 0) + (e.footer?.text.length ?? 0) > 6000) p.push('Die Einbettung ist zu lang (höchstens 6000 Zeichen).')
  return p
}

/* ------------------------------------------------------------------ Normalisieren (gespeicherter Wert) */

/** Grobe Formprüfung der Bausteine; die genaue Prüfung macht der Server beim Speichern */
function looksLikeComponents(x: unknown): x is DcTopLevel[] {
  return Array.isArray(x) && x.length > 0 && x.every(c => c && typeof c === 'object' && typeof (c as { type?: unknown }).type === 'number')
}

function normalizeEmbed(x: unknown): EmbedTemplate | null {
  if (!x || typeof x !== 'object') return null
  const e = x as Partial<Record<keyof EmbedTemplate, unknown>>
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
  const color = typeof e.color === 'number' && Number.isInteger(e.color) && e.color >= 0 && e.color <= 0xFFFFFF ? e.color : null
  return { title: str(e.title, 256), description: str(e.description, DISCORD_MAX_TEXT), url: str(e.url, 512), color, image: str(e.image, 512), footer: str(e.footer, 512) }
}

/** Werte, aus denen der Schalter einer Nachricht stammt, solange sie im Reiter „Nachrichten“ noch nie gespeichert wurde */
export type LegacySwitches = Partial<Record<MessageKey, boolean>>

/**
 * Gespeicherten Wert lesen. Altbestand ({ mission, archive } nur mit Bausteinen) wird übernommen; fehlende oder kaputte
 * Nachrichten bekommen den Standard, ihr Schalter kommt dann aus den alten Einstellungen (`legacy`).
 */
export function normalizeMessageConfigs(value: unknown, legacy: LegacySwitches = {}): MessageConfigs {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const stored = (v.messages && typeof v.messages === 'object' ? v.messages : {}) as Record<string, unknown>
  const out = defaultMessageConfigs()
  for (const def of MESSAGE_CATALOG) {
    const c = out[def.key]
    if (legacy[def.key] !== undefined) c.enabled = legacy[def.key]!
    const raw = stored[def.key]
    if (raw && typeof raw === 'object') {
      const r = raw as Partial<Record<keyof MessageConfig, unknown>>
      if (typeof r.enabled === 'boolean') c.enabled = r.enabled
      if ((MESSAGE_FORMATS as readonly unknown[]).includes(r.format)) c.format = r.format as MessageFormat
      if (typeof r.text === 'string') c.text = r.text.slice(0, DISCORD_MAX_TEXT)
      if ('embed' in r) c.embed = normalizeEmbed(r.embed)
      if (looksLikeComponents(r.components)) c.components = r.components
      if (def.deliveries.includes(r.delivery as MessageDelivery)) c.delivery = r.delivery as MessageDelivery
      if (typeof r.channelId === 'string' && /^\d{0,32}$/.test(r.channelId)) c.channelId = r.channelId
      if ((MESSAGE_PINGS as readonly unknown[]).includes(r.ping)) c.ping = r.ping as MessagePing
      if (typeof r.pingRoleId === 'string' && /^\d{0,32}$/.test(r.pingRoleId)) c.pingRoleId = r.pingRoleId
      if (typeof r.delayDays === 'number' && Number.isFinite(r.delayDays)) c.delayDays = Math.min(MESSAGE_MAX_DELAY_DAYS, Math.max(0, Math.round(r.delayDays)))
      if (typeof r.intervalMinutes === 'number' && Number.isFinite(r.intervalMinutes)) c.intervalMinutes = Math.min(MESSAGE_MAX_INTERVAL_MINUTES, Math.max(0, Math.round(r.intervalMinutes)))
      if (typeof r.split === 'boolean') c.split = r.split
    }
    if (!def.split) c.split = false
    if (c.ping === 'default' && !def.settingsPing) c.ping = 'none'
    if (c.ping !== 'role') c.pingRoleId = ''
    if (!def.delay) c.delayDays = 0
    if (!def.interval) c.intervalMinutes = 0
    if (!def.personal) {
      c.delivery = 'channel'
      // Eigener Channel nur, wo die Nachricht einen Ersatz aus den Einstellungen kennt (nicht die Missions-Channels)
      if (!def.channelFallback) c.channelId = ''
    }
  }
  // Altbestand aus PR #101: nur die Bausteine von Missions-Channel und Archiv
  if (!v.messages) {
    if (looksLikeComponents(v.mission)) out['mission.intro'].components = v.mission
    if (looksLikeComponents(v.archive)) out['mission.archive'].components = v.archive
  }
  return out
}

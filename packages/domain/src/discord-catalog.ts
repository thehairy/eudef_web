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
}

export const MESSAGE_GROUPS = [
  { key: 'mission', label: 'Missionen' },
  { key: 'person', label: 'Persönlich' },
  { key: 'candidate', label: 'Anwärter' },
  { key: 'portal', label: 'Portal' },
] as const
export type MessageGroup = typeof MESSAGE_GROUPS[number]['key']

export const MESSAGE_KEYS = [
  'mission.intro', 'mission.signup', 'mission.uptier', 'mission.serverOpen', 'mission.archive', 'mission.stats', 'mission.bingo',
  'person.slotChanged', 'person.slotRemoved', 'person.slotAssigned', 'person.personnel',
  'candidate.interviewScheduled', 'candidate.interviewDeclined', 'candidate.interviewCancelled', 'candidate.interviewCancelledByCandidate',
  'portal.changelog', 'portal.statusStart', 'portal.statusEnd',
] as const
export type MessageKey = typeof MESSAGE_KEYS[number]

export interface Placeholder { key: string, label: string }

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
  return { enabled, format: 'text', text, embed: NO_EMBED, components: v2Of(text), delivery: 'channel', channelId: '', ...extra }
}

const MISSION_PH: readonly Placeholder[] = MESSAGE_PLACEHOLDERS.filter(p => p.key !== 'status')
const ARCHIVE_PH: readonly Placeholder[] = MESSAGE_PLACEHOLDERS
const PERSON_PH: readonly Placeholder[] = [
  { key: 'name', label: 'Rufname der Person' },
  { key: 'erwaehnung', label: 'Erwähnung @Person (nur im Channel; in der Direktnachricht leer)' },
]

const missionText = '## {titel}\n{typ} {nummer}\n**Beginn:** {beginn} ({beginn_relativ})\n**Ende:** {ende}\n**Karte:** {karte}\n**Modset:** {modset}\n**Anmeldung ab:** {anmeldung_ab}\n{ups}\n{link}'
const missionV2 = (head: string): DcTopLevel[] => [{
  type: 17,
  accent_color: EUDEF_ACCENT,
  components: [
    { type: 10, content: `${head}## {titel}\n{typ} {nummer}` },
    { type: 14, divider: true, spacing: 1 },
    { type: 10, content: '**Beginn:** {beginn} ({beginn_relativ})\n**Ende:** {ende}\n**Karte:** {karte}\n**Modset:** {modset}\n**Anmeldung ab:** {anmeldung_ab}\n{ups}' },
    { type: 1, components: [{ type: 2, style: 5, label: 'Anmeldung & Briefing', url: '{link}' }] },
  ],
}]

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
    channelHint: 'Missions-Channel (Kategorie unter Einstellungen → Missions-Channels)',
    placeholders: MISSION_PH,
    sample: {},
    defaults: cfg(true, missionText, { format: 'v2', components: missionV2('') }),
  },
  {
    key: 'mission.signup',
    group: 'mission',
    label: 'Anmeldung offen',
    description: 'Sobald die Anmeldung öffnet, im Missions-Channel.',
    personal: false,
    deliveries: [],
    channelHint: 'Missions-Channel, Ping-Rolle der Missions-Channels',
    placeholders: MISSION_PH,
    sample: {},
    defaults: cfg(true, '**Die Anmeldung ist offen.**\nSlots wählen: {link}', { components: v2Of('**Die Anmeldung ist offen.**', { label: 'Slots wählen', url: '{link}' }) }),
  },
  {
    key: 'mission.uptier',
    group: 'mission',
    label: '1st UP / 2nd UP',
    description: 'Zum Zeitpunkt des UPs im Missions-Channel (nicht nachgeholt, wenn der Takt mehr als eine Stunde zu spät kommt).',
    personal: false,
    deliveries: [],
    channelHint: 'Missions-Channel, Ping-Rolle der Missions-Channels',
    placeholders: [...MISSION_PH, { key: 'up', label: 'Welcher UP, z. B. 1st UP' }],
    sample: { up: '1st UP' },
    defaults: cfg(true, '**{up}:** Slots mit Freigabe „{up}“ sind ab jetzt offen.'),
  },
  {
    key: 'mission.serverOpen',
    group: 'mission',
    label: 'Server offen',
    description: 'Knopf „Server offen“ für Zeus und Missionsleitung auf der Missionsseite; Post in den Missions-Channel. Aus = der Knopf verschwindet.',
    personal: false,
    deliveries: [],
    channelHint: 'Missions-Channel, Ping-Rolle der Missions-Channels',
    placeholders: [...MISSION_PH, { key: 'notiz', label: 'Zusatztext aus dem Knopf' }, { key: 'von', label: 'Wer den Knopf gedrückt hat' }],
    sample: { notiz: 'Passwort wie immer.', von: 'Muster' },
    defaults: cfg(true, '**Server ist offen, ihr könnt joinen.**\n{notiz}\n— {von}'),
  },
  {
    key: 'mission.archive',
    group: 'mission',
    label: 'Archiv: Zusammenfassung',
    description: 'Nach AAR, Absage oder 24 h nach dem Ende: im Archiv-Channel als Nachricht, im Forum als neuer Beitrag. Aus = keine Zusammenfassung (im Forum entsteht dann auch kein Beitrag).',
    personal: false,
    deliveries: [],
    channelHint: 'Archiv (Einstellungen → Missions-Channels)',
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
    key: 'mission.bingo',
    group: 'mission',
    label: 'Bingo: Ergebnis',
    description: 'Nach dem Ende einer Bingo-Runde mit Mitspielern.',
    personal: false,
    deliveries: [],
    channelHint: 'Bingo-Channel (Einstellungen → Missions-Bingo)',
    placeholders: [
      { key: 'titel', label: 'Titel der Mission' },
      { key: 'sieger', label: 'Platz 1–3 mit Uhrzeit (sonst „Kein Bingo diesmal.“)' },
      { key: 'ereignisse', label: 'Anzahl Ereignisse' },
      { key: 'mitspieler', label: 'Anzahl Mitspieler' },
      { key: 'link', label: 'Link zum Bingo der Mission' },
    ],
    sample: { titel: 'Unternehmen Beispiel', sieger: '1. **Muster** (20:41 Uhr) · 2. **Probe** (20:55 Uhr)', ereignisse: '12', mitspieler: '9', link: 'https://portal.example/portal/missionen/1?tab=bingo' },
    defaults: cfg(true, '**Bingo · {titel}**\n{sieger}\n{ereignisse} Ereignisse · {mitspieler} Mitspieler\n{link}'),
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
    key: 'person.personnel',
    group: 'person',
    label: 'Personalankündigung',
    description: 'Beförderungen und Degradierungen. Im Channel gehen alle fälligen als eine Nachricht raus ({liste}); als Direktnachricht bekommt jede Person ihre eigene.',
    personal: true,
    deliveries: ['channel', 'dm'],
    channelHint: 'Channel und Ping unter Einstellungen → Personalankündigung',
    placeholders: [
      { key: 'liste', label: 'Alle Rangänderungen, je Zeile (in der Direktnachricht nur die eigene)' },
      ...PERSON_PH,
      { key: 'rang_alt', label: 'Bisheriger Rang (nur Direktnachricht)' },
      { key: 'rang_neu', label: 'Neuer Rang (nur Direktnachricht)' },
      { key: 'art', label: 'befördert, degradiert oder Degradierung zurückgenommen (nur Direktnachricht)' },
    ],
    sample: { liste: '• **Muster** (<@100000000000000001>) wurde zum **Gefreiter** befördert (bisher Jäger).', name: '', erwaehnung: '', rang_alt: '', rang_neu: '', art: '' },
    defaults: cfg(true, '**Personalankündigung**\n{liste}', { delivery: 'channel' }),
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
    key: 'portal.changelog',
    group: 'portal',
    label: 'Changelog',
    description: 'Beim Veröffentlichen einer Ausgabe oder per „Auf Discord posten“ in der Redaktion. Nur Punkte „für alle“.',
    personal: false,
    deliveries: [],
    channelHint: 'Channel und Ping unter Einstellungen → Changelog',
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
    defaults: cfg(true, '', {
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
    defaults: cfg(true, '**{kopf}**\nBetrifft: {dienste} · seit {seit}{bis}\n{text}\n{link}'),
  },
  {
    key: 'portal.statusEnd',
    group: 'portal',
    label: 'Status: Entwarnung',
    description: 'Wenn eine gepostete Meldung vorbei ist.',
    personal: false,
    deliveries: [],
    channelHint: 'Channel unter Verbindungen → Status',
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
]

export const MESSAGE_DEFS: Readonly<Record<MessageKey, MessageDef>> = Object.fromEntries(MESSAGE_CATALOG.map(d => [d.key, d])) as Record<MessageKey, MessageDef>

export type MessageConfigs = Record<MessageKey, MessageConfig>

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
    }
    if (!def.personal) {
      c.delivery = 'channel'
      c.channelId = ''
    }
  }
  // Altbestand aus PR #101: nur die Bausteine von Missions-Channel und Archiv
  if (!v.messages) {
    if (looksLikeComponents(v.mission)) out['mission.intro'].components = v.mission
    if (looksLikeComponents(v.archive)) out['mission.archive'].components = v.archive
  }
  return out
}

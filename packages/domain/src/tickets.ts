/**
 * Tickets wie Jira (Entwicklerportal › 09 Tickets): Konfiguration (setting 'tickets') mit eigenen Feldern je Art,
 * Standardfeldern an/aus, Komponenten, Labels, Ständen (Board-Spalten), Regeln, Vorlagen, Schnellantworten, Presets
 * und gespeicherten Filtern. Dazu die Regeln für Werte, Checklisten und Verknüpfungen. Reine Regeln, ohne Datenbank.
 *
 * Stände: Jede Board-Spalte (Stage) hat einen Grundstand (`base`, einer der fünf Stände aus wishes.ts). Der Grundstand
 * ist das, was die einreichende Person sieht, und entscheidet über offen/geschlossen und die Benachrichtigung. So bleibt
 * z. B. „Im Test“ für die Person „In Arbeit“, und ein Wechsel In Arbeit → Im Test schickt keine Nachricht.
 *
 * Workflows (wie Jira): je Art ein Workflow mit benannten Übergängen (von → nach, Nachricht an die Person Pflicht,
 * „mir zuweisen“), optional streng (nur diese Wechsel). Dazu der Rückfragen-Flow: Stände mit „wartet auf die Person“,
 * Antwort der Person → anderer Stand, Erinnerung und Schließen ohne Antwort.
 */
import { WISH_KINDS, WISH_PRIORITIES, WISH_STATUSES, type WishKind, type WishPriority, type WishStatus } from './wishes.ts'

export const TICKET_SETTING = 'tickets'

/* ---------- Felder ---------- */

export const TICKET_FIELD_TYPES = ['text', 'long', 'number', 'select', 'multi', 'person', 'date', 'bool', 'link'] as const
export type TicketFieldType = (typeof TICKET_FIELD_TYPES)[number]
export const TICKET_FIELD_TYPE_LABEL: Record<TicketFieldType, string> = {
  text: 'Text', long: 'Langer Text', number: 'Zahl', select: 'Auswahl', multi: 'Mehrfachauswahl', person: 'Person (Superuser)',
  date: 'Datum', bool: 'Ja/Nein', link: 'Link',
}

/** Sichtbarkeit für die einreichende Person: nur intern, sieht den Wert, füllt ihn beim Einreichen aus */
export const TICKET_VISIBILITIES = ['none', 'see', 'edit'] as const
export type TicketVisibility = (typeof TICKET_VISIBILITIES)[number]
export const TICKET_VISIBILITY_LABEL: Record<TicketVisibility, string> = { none: 'Nur intern', see: 'Person sieht', edit: 'Person füllt aus' }

export interface TicketField {
  /** feste Kennung (Werte hängen daran), z. B. 'device' oder 'f1734…' */
  id: string
  name: string
  type: TicketFieldType
  /** nur bei Auswahl/Mehrfachauswahl */
  options: string[]
  kinds: WishKind[]
  required: boolean
  member: TicketVisibility
  help: string
}

export type TicketFieldValue = string | number | boolean | string[]

/** Standardfelder, die sich abschalten lassen (Art, Stand, Priorität, Zuständig, PRs, Dateien gibt es immer) */
export const TICKET_SYS_FIELDS = ['component', 'labels', 'epic', 'release', 'due', 'points', 'watchers', 'subtasks', 'links'] as const
export type TicketSysField = (typeof TICKET_SYS_FIELDS)[number]
export const TICKET_SYS_LABEL: Record<TicketSysField, [string, string]> = {
  component: ['Komponente', 'Bereich des Portals; Standard-Zuständige je Komponente'],
  labels: ['Labels', 'freie Schlagworte'],
  epic: ['Epic', 'Sammelticket für größere Vorhaben (EPC-n)'],
  release: ['Release', 'mit welchem Deploy es live geht'],
  due: ['Fälligkeit', 'Datum, Erinnerung am Vortag'],
  points: ['Schätzung (Punkte)', 'Story Points; für ein kleines Team eher Ballast'],
  watchers: ['Beobachter', 'Superuser, die bei Änderungen eine Glocke bekommen'],
  subtasks: ['Checkliste', 'Unteraufgaben und Preset-Punkte im Ticket'],
  links: ['Verknüpfungen', 'blockiert, hängt zusammen, Duplikat'],
}
/** Nur diese Standardfelder können die Person etwas angehen */
export const TICKET_SYS_MEMBER: Partial<Record<TicketSysField, readonly TicketVisibility[]>> = {
  component: ['none', 'see', 'edit'],
  release: ['none', 'see'],
}
export interface TicketSysSetting { on: boolean, member: TicketVisibility }

/* ---------- Stände ---------- */

export interface TicketStage {
  /** feste Kennung; die eingebauten heißen wie ihr Grundstand, dazu 'test' */
  id: string
  name: string
  /** was die Person sieht und ob das Ticket offen ist */
  base: WishStatus
  /** WIP-Grenze (0 = keine) */
  wip: number
  /** als Spalte im Board */
  on: boolean
  /** wartet auf die einreichende Person (Rückfrage): Person sieht „Wartet auf deine Antwort“, Fristen laufen */
  wait: boolean
}

export type TicketCategory = 'open' | 'active' | 'closed'
export const ticketCategory = (base: WishStatus): TicketCategory => (base === 'done' || base === 'declined' ? 'closed' : base === 'progress' ? 'active' : 'open')

/* ---------- Komponenten, Regeln, Presets ---------- */

export interface TicketComponent {
  id: string
  name: string
  color: string
  /** Standard-Zuständige (Superuser) */
  leads: number[]
  desc: string
}

export const TICKET_RULES = ['deploy_work', 'merged_test', 'live_done', 'crit_all', 'component_leads', 'reminder', 'due', 'duplicate'] as const
export type TicketRule = (typeof TICKET_RULES)[number]
export const TICKET_RULE_TEXT: Record<TicketRule, { when: string, then: string }> = {
  deploy_work: { when: 'PR wird im Deploy-Dialog unter „Bearbeitet“ verknüpft', then: 'Stand → In Arbeit' },
  merged_test: { when: 'Alle verknüpften PRs sind gemergt, aber noch nicht live', then: 'Stand → Im Test (keine Nachricht an die Person)' },
  live_done: { when: 'Alle verknüpften PRs sind live und „automatisch umsetzen“ ist an', then: 'Stand → Umgesetzt, Release = dieser Deploy, eine Nachricht an die Person' },
  crit_all: { when: 'Neuer Fehler mit Priorität Kritisch', then: 'Glocke an alle Superuser (sonst nur an Zuständige)' },
  component_leads: { when: 'Komponente wird gesetzt und noch niemand ist zuständig', then: 'Standard-Zuständige der Komponente eintragen' },
  reminder: { when: 'Rückfrage an die Person ist unbeantwortet (Tage je Workflow, Standard 14)', then: 'Erinnerung an die Person; nach weiteren gleich vielen Tagen Hinweis an die Zuständigen' },
  due: { when: 'Fälligkeit ist morgen und das Ticket ist nicht erledigt', then: 'Glocke an die Zuständigen' },
  duplicate: { when: 'Ticket wird als Duplikat verknüpft', then: 'Stand → Abgelehnt mit Hinweis auf das andere Ticket (eine Nachricht an die Person)' },
}
export const TICKET_REMINDER_DAYS = 14

export const TICKET_PRESET_AUTO = ['none', 'create', 'progress'] as const
export type TicketPresetAuto = (typeof TICKET_PRESET_AUTO)[number]
export const TICKET_PRESET_AUTO_LABEL: Record<TicketPresetAuto, string> = { none: 'nur von Hand', create: 'beim Anlegen', progress: 'beim Wechsel nach „In Arbeit“' }

export interface TicketPresetItem {
  t: string
  /** Pflichtpunkt: offen → Nachfrage beim Wechsel nach Im Test/Umgesetzt (sperrt nicht) */
  req: boolean
  /** zählt erst für „Umgesetzt“ (nach dem Deploy) */
  after: boolean
  /** Seite im Entwicklerportal, z. B. '/entwickler/fehler' */
  link: string
}
export interface TicketPreset {
  id: string
  name: string
  kinds: WishKind[]
  /** leer = alle Komponenten; sonst nur Tickets dieser Komponenten (auch für „automatisch“) */
  components: string[]
  auto: TicketPresetAuto
  /** '' = Priorität nicht ändern */
  priority: WishPriority | ''
  labels: string[]
  /** Fälligkeit in Tagen ab Anwenden (0 = keine) */
  dueDays: number
  /** Beschreibungs-Vorlage beim Anlegen */
  body: string
  note: string
  items: TicketPresetItem[]
}

export interface TicketCanned { id: string, name: string, text: string }

/** Filter im Board/der Liste (auch gespeichert) */
export interface TicketFilter {
  mine?: boolean
  unassigned?: boolean
  open?: boolean
  kind?: WishKind[]
  stage?: string[]
  priority?: WishPriority[]
  component?: string[]
  labels?: string[]
  epic?: number[]
  release?: number[]
  assignee?: number[]
}
export interface TicketSavedFilter {
  id: string
  name: string
  /** null = für alle Superuser */
  ownerId: number | null
  filter: TicketFilter
}

/* ---------- Workflows ---------- */

export interface TicketTransition {
  id: string
  /** Knopf in der Schublade, z. B. „Rückfrage stellen“ */
  name: string
  /** aus diesen Ständen; leer = aus jedem Stand */
  from: string[]
  to: string
  /** Nachricht an die Person ist Pflicht (z. B. die Frage bei einer Rückfrage) */
  comment: boolean
  /** wer den Übergang auslöst, wird zuständig */
  assignMe: boolean
}

/** Antwort der Person verschiebt das Ticket: nur aus Warte-Ständen oder aus jedem offenen Stand */
export const TICKET_REPLY_FROM = ['wait', 'open'] as const
export type TicketReplyFrom = (typeof TICKET_REPLY_FROM)[number]
export const TICKET_REPLY_FROM_LABEL: Record<TicketReplyFrom, string> = { wait: 'aus einem Warte-Stand', open: 'aus jedem offenen Stand' }

export interface TicketWorkflow {
  id: string
  name: string
  /** Arten, für die er gilt; Arten ohne eigenen Workflow nutzen den ersten */
  kinds: WishKind[]
  /** nur die Übergänge sind erlaubt (sonst frei wie bisher, Übergänge sind dann Abkürzungen mit ihren Pflichten) */
  strict: boolean
  transitions: TicketTransition[]
  /** Antwort der Person → dieser Stand ('' = Stand bleibt) */
  replyTo: string
  replyFrom: TicketReplyFrom
  /** Erinnerung an die Person nach so vielen Tagen im Warte-Stand (Regel „Erinnerung“; 0 = 14) */
  remindDays: number
  /** nach so vielen Tagen im Warte-Stand ohne Antwort nach `closeTo` (0 = aus) */
  closeDays: number
  closeTo: string
}

export interface TicketConfig {
  stages: TicketStage[]
  workflows: TicketWorkflow[]
  sys: Record<TicketSysField, TicketSysSetting>
  fields: TicketField[]
  components: TicketComponent[]
  labels: string[]
  rules: Record<TicketRule, boolean>
  templates: Record<WishKind, string>
  canned: TicketCanned[]
  presets: TicketPreset[]
  filters: TicketSavedFilter[]
}

export const TICKET_LIMITS = {
  stages: 12, fields: 40, options: 30, components: 30, labels: 60, presets: 30, presetItems: 30, canned: 30, filters: 60,
  checklist: 60, links: 30, watchers: 10, name: 60, text: 2000, workflows: 6, transitions: 30,
} as const

/** Kennzeichen der eingebauten Seiten im Entwicklerportal, auf die Preset-Punkte verweisen können */
export const TICKET_LINK_TARGETS: { path: string, label: string }[] = [
  { path: '/entwickler/deploy', label: '02 Deploy' },
  { path: '/entwickler/github', label: '03 GitHub' },
  { path: '/entwickler/jobs', label: '04 Jobs' },
  { path: '/entwickler/fehler', label: '05 Fehlerprotokoll' },
  { path: '/entwickler/datenbank', label: '06 Datenbank' },
  { path: '/entwickler/schalter', label: '07 Feature-Schalter' },
  { path: '/entwickler/ansicht', label: '08 Als Mitglied' },
  { path: '/portal/changelog/redaktion', label: '07.2 Redaktion' },
]

/** Feld „Für Patchnotes“ (Ja/Nein): Tickets damit landen im Patchnotes-Entwurf eines Releases */
export const TICKET_PATCHNOTES_FIELD = 'patchnotes'

/** Rückfragen-Flow: wartet auf die Person / Person hat geantwortet */
export const TICKET_WAIT_STAGE = 'waiting'
export const TICKET_REPLIED_STAGE = 'replied'
function defaultReplyStages(): TicketStage[] {
  return [
    { id: TICKET_WAIT_STAGE, name: 'Rückfrage', base: 'progress', wip: 0, on: true, wait: true },
    { id: TICKET_REPLIED_STAGE, name: 'Antwort erhalten', base: 'progress', wip: 0, on: true, wait: false },
  ]
}

export function defaultWorkflow(): TicketWorkflow {
  return {
    id: 'standard',
    name: 'Standard',
    kinds: [...WISH_KINDS],
    strict: false,
    transitions: [
      { id: 'plan', name: 'Einplanen', from: ['new'], to: 'planned', comment: false, assignMe: false },
      { id: 'start', name: 'Bearbeiten', from: ['new', 'planned', TICKET_REPLIED_STAGE], to: 'progress', comment: false, assignMe: false },
      { id: 'ask', name: 'Rückfrage stellen', from: ['new', 'planned', 'progress', TICKET_REPLIED_STAGE, 'test'], to: TICKET_WAIT_STAGE, comment: true, assignMe: false },
      { id: 'test', name: 'Zum Test', from: ['progress', TICKET_REPLIED_STAGE], to: 'test', comment: false, assignMe: false },
      { id: 'done', name: 'Erledigt', from: ['progress', 'test', TICKET_REPLIED_STAGE], to: 'done', comment: false, assignMe: false },
      { id: 'decline', name: 'Ablehnen', from: ['new', 'planned', 'progress', TICKET_WAIT_STAGE, TICKET_REPLIED_STAGE, 'test'], to: 'declined', comment: false, assignMe: false },
      { id: 'reopen', name: 'Wieder öffnen', from: ['done', 'declined'], to: 'progress', comment: false, assignMe: false },
    ],
    replyTo: TICKET_REPLIED_STAGE,
    replyFrom: 'wait',
    remindDays: 14,
    closeDays: 0,
    closeTo: 'declined',
  }
}

export function defaultTicketConfig(): TicketConfig {
  const all = [...WISH_KINDS]
  return {
    stages: [
      { id: 'new', name: 'Neu', base: 'new', wip: 0, on: true, wait: false },
      { id: 'planned', name: 'Eingeplant', base: 'planned', wip: 0, on: true, wait: false },
      { id: 'progress', name: 'In Arbeit', base: 'progress', wip: 0, on: true, wait: false },
      ...defaultReplyStages(),
      { id: 'test', name: 'Im Test', base: 'progress', wip: 0, on: true, wait: false },
      { id: 'done', name: 'Umgesetzt', base: 'done', wip: 0, on: true, wait: false },
      { id: 'declined', name: 'Abgelehnt', base: 'declined', wip: 0, on: true, wait: false },
    ],
    workflows: [defaultWorkflow()],
    sys: {
      component: { on: true, member: 'edit' }, labels: { on: true, member: 'none' }, epic: { on: true, member: 'none' },
      release: { on: true, member: 'see' }, due: { on: true, member: 'none' }, points: { on: false, member: 'none' },
      watchers: { on: true, member: 'none' }, subtasks: { on: true, member: 'none' }, links: { on: true, member: 'none' },
    },
    fields: [
      { id: 'often', name: 'Wie oft passiert es?', type: 'select', options: ['Immer', 'Manchmal', 'Einmal'], kinds: ['bug'], required: false, member: 'edit', help: 'Hilft beim Nachstellen.' },
      { id: 'device', name: 'Gerät', type: 'select', options: ['PC', 'Handy', 'Tablet'], kinds: ['bug'], required: false, member: 'edit', help: 'Aus dem Browser vorbelegt.' },
      { id: 'helps', name: 'Wem hilft es?', type: 'multi', options: ['Allen Mitgliedern', 'Führung', 'Zeus', 'Ausbildern', 'Superusern'], kinds: ['wish'], required: false, member: 'edit', help: '' },
      { id: 'effort', name: 'Aufwand', type: 'select', options: ['S · ein Abend', 'M · 2–3 Abende', 'L · ein Wochenende', 'XL · mehrere Wochen'], kinds: ['wish', 'bug'], required: false, member: 'none', help: '' },
      { id: TICKET_PATCHNOTES_FIELD, name: 'Für Patchnotes', type: 'bool', options: [], kinds: ['wish', 'bug'], required: false, member: 'none', help: 'Landet im Patchnotes-Entwurf des Releases (07.2 Redaktion).' },
      { id: 'testnotes', name: 'Test-Hinweise', type: 'long', options: [], kinds: ['wish', 'bug'], required: false, member: 'none', help: '' },
      { id: 'discord', name: 'Discord-Link', type: 'link', options: [], kinds: all, required: false, member: 'none', help: 'Falls es im Discord angefangen hat.' },
    ],
    components: [
      { id: 'missions', name: 'Missionen & Slotting', color: '#4a86c5', leads: [], desc: 'Einsatzseite, Slotliste, Briefing, Funkplan' },
      { id: 'aar', name: 'AAR & Feedback', color: '#b4a5f8', leads: [], desc: 'AAR, Fragenkatalog, Statistik' },
      { id: 'profile', name: 'Profil & Akte', color: '#7fd1ae', leads: [], desc: 'Profil, Dienstakte, Ausbildungen' },
      { id: 'dashboard', name: 'Dashboard & Galerie', color: '#f0c36a', leads: [], desc: 'Dashboard, Rückblick, Galerie' },
      { id: 'dev', name: 'Entwicklerportal', color: '#f59e0b', leads: [], desc: 'Deploy, Tickets, Datenbank' },
      { id: 'sync', name: 'Discord & TeamSpeak', color: '#5865f2', leads: [], desc: 'Sync, Statusseite' },
      { id: 'app', name: 'Handy & App', color: '#00b4d2', leads: [], desc: 'PWA, Push, Handy-Ansicht' },
    ],
    labels: ['ui', 'performance', 'mobil', 'datenschutz', 'schnell-erledigt', 'braucht-info'],
    rules: { deploy_work: true, merged_test: true, live_done: true, crit_all: true, component_leads: true, reminder: false, due: true, duplicate: false },
    templates: {
      bug: 'Was hast du gemacht?\n\nWas ist passiert?\n\nWas hättest du erwartet?',
      wish: 'Was möchtest du tun können?\n\nWarum hilft das (dir oder anderen)?',
      feedback: '',
    },
    canned: [
      { id: 'planned', name: 'Eingeplant', text: 'Danke! Ist eingeplant und kommt voraussichtlich mit einem der nächsten Updates.' },
      { id: 'info', name: 'Mehr Infos', text: 'Danke für die Meldung. Kannst du noch beschreiben, auf welcher Seite das passiert und was du davor geklickt hast?' },
      { id: 'dup', name: 'Doppelt', text: 'Das haben wir schon als eigenes Ticket, wir schließen dieses hier deshalb. Den Stand siehst du dort.' },
    ],
    presets: [
      { id: 'bugfix', name: 'Bugfix', kinds: ['bug'], components: [], auto: 'progress', priority: '', labels: [], dueDays: 0, body: '', note: 'Checkliste kommt beim Wechsel nach „In Arbeit“', items: [
        { t: 'Nachgestellt (Schritte im Ticket)', req: true, after: false, link: '' },
        { t: 'Ursache gefunden und im Ticket notiert', req: true, after: false, link: '' },
        { t: 'Fehlerprotokoll geprüft: gleiche Gruppe?', req: false, after: false, link: '/entwickler/fehler' },
        { t: 'Test ergänzt, der den Fehler zeigt (Unit oder E2E)', req: true, after: false, link: '' },
        { t: 'Auch in der Handy-Ansicht geprüft', req: false, after: false, link: '' },
        { t: 'Nach dem Deploy: keine neuen Vorkommen', req: true, after: true, link: '/entwickler/fehler' },
      ] },
      { id: 'feature', name: 'Neue Funktion', kinds: ['wish'], components: [], auto: 'none', priority: '', labels: [], dueDays: 0, body: '', note: '', items: [
        { t: 'Mockup gezeigt, Go vom Team', req: true, after: false, link: '' },
        { t: 'Migration nötig? Nummer frei, lokal getestet', req: false, after: false, link: '/entwickler/datenbank' },
        { t: 'Recht oder Feature-Schalter festgelegt', req: false, after: false, link: '/entwickler/schalter' },
        { t: 'Tests (Unit + E2E)', req: true, after: false, link: '' },
        { t: 'Handy-Ansicht geprüft', req: false, after: false, link: '' },
        { t: 'Patchnotes-Text für Mitglieder', req: false, after: false, link: '/portal/changelog/redaktion' },
      ] },
      { id: 'quick', name: 'Schnelle Änderung', kinds: ['wish', 'feedback'], components: [], auto: 'none', priority: 'low', labels: ['schnell-erledigt'], dueDays: 0, body: '', note: 'Für Texte, Farben, Kleinkram', items: [
        { t: 'Geändert', req: true, after: false, link: '' },
        { t: 'Kurz im Browser angesehen', req: false, after: false, link: '' },
      ] },
      { id: 'migration', name: 'Datenbank-Migration', kinds: ['wish', 'bug'], components: [], auto: 'none', priority: 'high', labels: [], dueDays: 0, body: '', note: '', items: [
        { t: 'Migrationsnummer frei (kein Konflikt mit offenen PRs)', req: true, after: false, link: '' },
        { t: 'Lokal auf Kopie der Live-Daten getestet', req: true, after: false, link: '' },
        { t: 'Rückweg überlegt (was, wenn sie scheitert?)', req: false, after: false, link: '' },
        { t: 'Vor dem Deploy: Sicherung heruntergeladen', req: true, after: true, link: '/entwickler/deploy' },
        { t: 'Nach dem Deploy: Migration in 06 Datenbank als eingespielt', req: true, after: true, link: '/entwickler/datenbank' },
      ] },
      { id: 'privacy', name: 'Datenschutz-Anfrage', kinds: ['feedback', 'wish'], components: [], auto: 'none', priority: 'high', labels: ['datenschutz'], dueDays: 30, body: 'Wer fragt was an (Auskunft, Löschung, Berichtigung)?\n\nEingegangen am:', note: 'Fälligkeit +30 Tage (gesetzliche Frist)', items: [
        { t: 'Person eindeutig zugeordnet (Discord-Konto)', req: true, after: false, link: '' },
        { t: 'Daten zusammengestellt bzw. gelöscht', req: true, after: false, link: '/entwickler/ansicht' },
        { t: 'Antwort an die Person geschickt', req: true, after: false, link: '' },
      ] },
    ],
    filters: [
      { id: 'mine', name: 'Meine offenen', ownerId: null, filter: { mine: true, open: true } },
      { id: 'hot', name: 'Kritisch & Hoch', ownerId: null, filter: { priority: ['crit', 'high'], open: true } },
      { id: 'nobody', name: 'Ohne Zuständige', ownerId: null, filter: { unassigned: true, open: true } },
    ],
  }
}

/* ---------- Normalisieren (gespeicherter Wert → vollständige, gültige Konfiguration) ---------- */

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown, max: number = TICKET_LIMITS.name) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const bool = (v: unknown, d = false) => (typeof v === 'boolean' ? v : d)
const ids = (v: unknown, max = 50): number[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is number => Number.isInteger(x) && x > 0))].slice(0, max) : [])
const strs = (v: unknown, max: number, len: number = TICKET_LIMITS.name) => (Array.isArray(v) ? [...new Set(v.map(x => str(x, len)).filter(Boolean))].slice(0, max) : [])
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? v as T : d)
const kinds = (v: unknown): WishKind[] => (Array.isArray(v) ? WISH_KINDS.filter(k => v.includes(k)) : [])
const idOk = (v: unknown) => typeof v === 'string' && /^[a-z0-9_-]{1,32}$/i.test(v)
const color = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d)
/** Label: klein, ohne Leerzeichen, z. B. „braucht-info“ */
export const cleanLabel = (v: string) => v.trim().toLowerCase().replace(/^#/, '').replace(/\s+/g, '-').replace(/[^\p{L}\d_-]/gu, '').slice(0, 32)

function uniqById<T extends { id: string }>(list: T[]): T[] {
  const seen = new Set<string>()
  return list.filter(x => !seen.has(x.id) && seen.add(x.id))
}

function normField(v: unknown): TicketField | null {
  if (!isObj(v) || !idOk(v.id)) return null
  const type = oneOf(v.type, TICKET_FIELD_TYPES, 'text')
  const name = str(v.name)
  if (!name) return null
  const options = type === 'select' || type === 'multi' ? strs(v.options, TICKET_LIMITS.options, 80) : []
  return {
    id: v.id as string, name, type, options, kinds: kinds(v.kinds), required: bool(v.required),
    member: type === 'person' ? (v.member === 'none' ? 'none' : 'see') : oneOf(v.member, TICKET_VISIBILITIES, 'none'),
    help: str(v.help, 200),
  }
}

function normItem(v: unknown): TicketPresetItem | null {
  if (!isObj(v)) return null
  const t = str(v.t, 200)
  if (!t) return null
  const link = typeof v.link === 'string' && /^\/(entwickler|portal)(\/[\w\-/]*)?$/.test(v.link) ? v.link : ''
  return { t, req: bool(v.req), after: bool(v.after), link }
}

function normPreset(v: unknown): TicketPreset | null {
  if (!isObj(v) || !idOk(v.id)) return null
  const name = str(v.name)
  if (!name) return null
  return {
    id: v.id as string, name, kinds: kinds(v.kinds), components: strs(v.components, TICKET_LIMITS.components, 32),
    auto: oneOf(v.auto, TICKET_PRESET_AUTO, 'none'),
    priority: v.priority === '' ? '' : oneOf(v.priority, ['', ...WISH_PRIORITIES] as const, ''),
    labels: strs(v.labels, 10, 32).map(cleanLabel).filter(Boolean),
    dueDays: Number.isInteger(v.dueDays) && (v.dueDays as number) >= 0 && (v.dueDays as number) <= 365 ? v.dueDays as number : 0,
    body: str(v.body, TICKET_LIMITS.text), note: str(v.note, 200),
    items: (Array.isArray(v.items) ? v.items.map(normItem).filter((x): x is TicketPresetItem => !!x) : []).slice(0, TICKET_LIMITS.presetItems),
  }
}

function normFilter(v: unknown): TicketFilter {
  if (!isObj(v)) return {}
  const f: TicketFilter = {}
  if (v.mine === true) f.mine = true
  if (v.unassigned === true) f.unassigned = true
  if (v.open === true) f.open = true
  const k = kinds(v.kind)
  if (k.length) f.kind = k
  const stage = strs(v.stage, 20, 32)
  if (stage.length) f.stage = stage
  const prio = Array.isArray(v.priority) ? WISH_PRIORITIES.filter(p => (v.priority as unknown[]).includes(p)) : []
  if (prio.length) f.priority = prio
  for (const key of ['component', 'labels'] as const) {
    const l = strs(v[key], 30, 32)
    if (l.length) f[key] = l
  }
  for (const key of ['epic', 'release', 'assignee'] as const) {
    const l = ids(v[key], 30)
    if (l.length) f[key] = l
  }
  return f
}

const days = (v: unknown, max = 365) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max ? v as number : 0)

function normWorkflow(v: unknown, stages: readonly TicketStage[]): TicketWorkflow | null {
  if (!isObj(v) || !idOk(v.id)) return null
  const name = str(v.name, 40)
  if (!name) return null
  const known = (id: unknown): id is string => typeof id === 'string' && stages.some(s => s.id === id)
  const transitions = uniqById((Array.isArray(v.transitions) ? v.transitions : []).filter(isObj).filter(t => idOk(t.id) && str(t.name, 40) && known(t.to)).map(t => ({
    id: t.id as string,
    name: str(t.name, 40),
    from: Array.isArray(t.from) ? [...new Set(t.from.filter(known))].filter(f => f !== t.to) : [],
    to: t.to as string,
    comment: bool(t.comment),
    assignMe: bool(t.assignMe),
  }))).slice(0, TICKET_LIMITS.transitions)
  const replyTo = known(v.replyTo) ? v.replyTo : ''
  const closeTo = known(v.closeTo) && ticketCategory(stages.find(s => s.id === v.closeTo)!.base) === 'closed' ? v.closeTo : ''
  return {
    id: v.id as string, name, kinds: kinds(v.kinds), strict: bool(v.strict), transitions,
    replyTo, replyFrom: oneOf(v.replyFrom, TICKET_REPLY_FROM, 'wait'),
    remindDays: days(v.remindDays, 90), closeDays: closeTo ? days(v.closeDays, 365) : 0, closeTo,
  }
}

/**
 * Gespeicherten Wert prüfen und mit dem Standard auffüllen. Fehlt der Wert, gilt der Standard. Kaputte Einträge fallen
 * weg; die eingebauten Stände (Grundstände) sind immer da, damit jedes Ticket eine Spalte hat.
 */
export function normalizeTicketConfig(raw: unknown): TicketConfig {
  const def = defaultTicketConfig()
  if (!isObj(raw)) return def
  const out: TicketConfig = { ...def }

  if (Array.isArray(raw.stages)) {
    const stages = uniqById(raw.stages.filter(isObj).filter(s => idOk(s.id) && str(s.name)).map(s => ({
      id: s.id as string,
      name: str(s.name, 32),
      base: oneOf(s.base, WISH_STATUSES, 'progress'),
      wip: Number.isInteger(s.wip) && (s.wip as number) >= 0 && (s.wip as number) <= 99 ? s.wip as number : 0,
      on: bool(s.on, true),
      wait: bool(s.wait),
    }))).slice(0, TICKET_LIMITS.stages)
    // Konfiguration von vor den Workflows: Rückfrage-Stände einmalig vor „Im Test“ bzw. die erste geschlossene Spalte
    if (!('workflows' in raw)) {
      const add = defaultReplyStages().filter(r => !stages.some(x => x.id === r.id))
      let at = stages.findIndex(x => x.id === 'test')
      if (at < 0) at = stages.findIndex(x => ticketCategory(x.base) === 'closed')
      stages.splice(at < 0 ? stages.length : at, 0, ...add)
      stages.splice(TICKET_LIMITS.stages)
    }
    // Grundstände nie verlieren: fehlende eingebaute anhängen (wieder sichtbar)
    for (const b of WISH_STATUSES) {
      if (!stages.some(s => s.id === b)) stages.push({ ...def.stages.find(x => x.id === b)! })
      const own = stages.find(s => s.id === b)!
      own.base = b
      // Grundstände warten nie (sonst stünde jedes neue Ticket in „Rückfrage“)
      own.wait = false
    }
    for (const st of stages) if (ticketCategory(st.base) === 'closed') st.wait = false
    out.stages = stages
  }
  if (Array.isArray(raw.workflows)) {
    const wfs = uniqById(raw.workflows.map(w => normWorkflow(w, out.stages)).filter((x): x is TicketWorkflow => !!x)).slice(0, TICKET_LIMITS.workflows)
    // jede Art gehört höchstens einem Workflow (der erste gewinnt)
    const taken = new Set<WishKind>()
    for (const w of wfs) {
      w.kinds = w.kinds.filter(k => !taken.has(k))
      for (const k of w.kinds) taken.add(k)
    }
    out.workflows = wfs.length ? wfs : [normWorkflow(defaultWorkflow(), out.stages)!]
  }
  else out.workflows = [normWorkflow(defaultWorkflow(), out.stages)!]
  if (isObj(raw.sys)) {
    const sys = { ...def.sys }
    for (const k of TICKET_SYS_FIELDS) {
      const v = raw.sys[k]
      if (!isObj(v)) continue
      const allowed = TICKET_SYS_MEMBER[k] ?? ['none']
      sys[k] = { on: bool(v.on, def.sys[k].on), member: oneOf(v.member, allowed, allowed.includes(def.sys[k].member) ? def.sys[k].member : 'none') }
    }
    out.sys = sys
  }
  if (Array.isArray(raw.fields)) out.fields = uniqById(raw.fields.map(normField).filter((x): x is TicketField => !!x)).slice(0, TICKET_LIMITS.fields)
  if (Array.isArray(raw.components)) {
    out.components = uniqById(raw.components.filter(isObj).filter(c => idOk(c.id) && str(c.name)).map(c => ({
      id: c.id as string, name: str(c.name), color: color(c.color, '#9aa3b2'), leads: ids(c.leads, 10), desc: str(c.desc, 200),
    }))).slice(0, TICKET_LIMITS.components)
  }
  if (Array.isArray(raw.labels)) out.labels = [...new Set(strs(raw.labels, TICKET_LIMITS.labels, 32).map(cleanLabel).filter(Boolean))]
  if (isObj(raw.rules)) {
    const r = { ...def.rules }
    for (const k of TICKET_RULES) r[k] = bool(raw.rules[k], def.rules[k])
    out.rules = r
  }
  if (isObj(raw.templates)) {
    const t = { ...def.templates }
    for (const k of WISH_KINDS) if (typeof raw.templates[k] === 'string') t[k] = str(raw.templates[k], TICKET_LIMITS.text)
    out.templates = t
  }
  if (Array.isArray(raw.canned)) {
    out.canned = uniqById(raw.canned.filter(isObj).filter(c => idOk(c.id) && str(c.name) && str(c.text, TICKET_LIMITS.text)).map(c => ({
      id: c.id as string, name: str(c.name), text: str(c.text, TICKET_LIMITS.text),
    }))).slice(0, TICKET_LIMITS.canned)
  }
  if (Array.isArray(raw.presets)) out.presets = uniqById(raw.presets.map(normPreset).filter((x): x is TicketPreset => !!x)).slice(0, TICKET_LIMITS.presets)
  if (Array.isArray(raw.filters)) {
    out.filters = uniqById(raw.filters.filter(isObj).filter(f => idOk(f.id) && str(f.name)).map(f => ({
      id: f.id as string, name: str(f.name), ownerId: Number.isInteger(f.ownerId) ? f.ownerId as number : null, filter: normFilter(f.filter),
    }))).slice(0, TICKET_LIMITS.filters)
  }
  return out
}

/** Fehler, die das Speichern der Konfiguration verhindern (leer = in Ordnung) */
export function ticketConfigErrors(c: TicketConfig): string[] {
  const out: string[] = []
  for (const f of c.fields) {
    if (!f.kinds.length) out.push(`Feld „${f.name}“: mindestens eine Art wählen.`)
    if ((f.type === 'select' || f.type === 'multi') && f.options.length < 2) out.push(`Feld „${f.name}“: mindestens zwei Optionen.`)
  }
  if (!c.stages.some(s => s.on)) out.push('Mindestens ein Stand muss als Spalte sichtbar sein.')
  for (const p of c.presets) if (!p.kinds.length) out.push(`Preset „${p.name}“: mindestens eine Art wählen.`)
  if (!c.workflows.length) out.push('Mindestens ein Workflow.')
  for (const w of c.workflows) {
    const to = c.stages.find(s => s.id === w.replyTo)
    if (to?.wait) out.push(`Workflow „${w.name}“: Antwort der Person darf nicht in einen Warte-Stand führen.`)
  }
  return out
}

/* ---------- Stände: Spalte ↔ Grundstand ---------- */

/** Spalte eines Tickets: gespeicherte Stage, wenn es sie (noch) gibt und sie zum Grundstand passt, sonst die eingebaute */
export function stageOf(cfg: Pick<TicketConfig, 'stages'>, status: WishStatus, stage: string | null | undefined): TicketStage {
  const own = stage ? cfg.stages.find(s => s.id === stage && s.base === status) : undefined
  return own ?? cfg.stages.find(s => s.id === status) ?? { id: status, name: status, base: status, wip: 0, on: true, wait: false }
}

/** Stage zu einer Eingabe (Kennung einer Stage oder Grundstand); unbekannt → null */
export function resolveStage(cfg: Pick<TicketConfig, 'stages'>, id: string): TicketStage | null {
  return cfg.stages.find(s => s.id === id) ?? null
}

/* ---------- Workflows: Übergänge, Antwort der Person, Fristen ---------- */

/** Workflow einer Art: der, der sie nennt, sonst der erste */
export function workflowFor(cfg: Pick<TicketConfig, 'workflows'>, kind: WishKind): TicketWorkflow {
  return cfg.workflows.find(w => w.kinds.includes(kind)) ?? cfg.workflows[0] ?? defaultWorkflow()
}

/** Übergänge, die aus diesem Stand gehen (Ziel muss es geben und darf nicht der Stand selbst sein) */
export function transitionsFrom(cfg: Pick<TicketConfig, 'stages'>, wf: TicketWorkflow, stage: string): TicketTransition[] {
  return wf.transitions.filter(t => t.to !== stage && (!t.from.length || t.from.includes(stage)) && cfg.stages.some(s => s.id === t.to))
}

/** Ziele, die im Board/der Schublade erlaubt sind: bei strengem Workflow nur Übergänge, sonst alle */
export function allowedTargets(cfg: Pick<TicketConfig, 'stages'>, wf: TicketWorkflow, stage: string): string[] {
  if (!wf.strict) return cfg.stages.map(s => s.id)
  return [stage, ...new Set(transitionsFrom(cfg, wf, stage).map(t => t.to))]
}

export interface TicketMoveCheck {
  /** Übergang, der greift (null = freier Wechsel oder kein Wechsel) */
  transition: TicketTransition | null
  /** braucht eine Nachricht an die Person */
  needsComment: boolean
  error: string | null
}

/**
 * Wechsel von → nach prüfen (von Hand, nicht durch Regeln). `transitionId` wählt einen bestimmten Übergang (Knopf),
 * sonst greift der erste passende. Streng: nur Übergänge. Pflichtnachricht: bei Übergängen mit „Nachricht Pflicht“ und
 * immer beim Wechsel in einen Warte-Stand (eine Rückfrage ohne Frage gibt es nicht), außer ohne einreichende Person.
 */
export function checkMove(
  cfg: Pick<TicketConfig, 'stages' | 'workflows'>, kind: WishKind, from: string, to: string,
  opts: { transitionId?: string | null, publicComment: boolean, hasMember: boolean },
): TicketMoveCheck {
  const wf = workflowFor(cfg, kind)
  const target = cfg.stages.find(s => s.id === to)
  if (from === to) return { transition: null, needsComment: false, error: null }
  const options = transitionsFrom(cfg, wf, from).filter(t => t.to === to)
  const transition = opts.transitionId ? options.find(t => t.id === opts.transitionId) ?? null : options[0] ?? null
  if (opts.transitionId && !transition) return { transition: null, needsComment: false, error: 'Dieser Übergang passt nicht (mehr) zum Stand des Tickets.' }
  const fromName = cfg.stages.find(s => s.id === from)?.name ?? from
  const toName = target?.name ?? to
  if (!transition && wf.strict) return { transition: null, needsComment: false, error: `„${fromName}“ → „${toName}“ ist im Workflow „${wf.name}“ nicht vorgesehen.` }
  const needsComment = opts.hasMember && (!!transition?.comment || !!target?.wait)
  if (needsComment && !opts.publicComment) {
    const what = transition ? `„${transition.name}“` : `Der Wechsel nach „${toName}“`
    return { transition, needsComment, error: `${what} braucht eine Nachricht an die Person.` }
  }
  return { transition, needsComment, error: null }
}

/** Antwort der Person: in welchen Stand das Ticket wandert (null = bleibt) */
export function replyTarget(cfg: Pick<TicketConfig, 'stages' | 'workflows'>, kind: WishKind, cur: Pick<TicketStage, 'id' | 'base' | 'wait'>): TicketStage | null {
  const wf = workflowFor(cfg, kind)
  if (!wf.replyTo || wf.replyTo === cur.id || ticketCategory(cur.base) === 'closed') return null
  if (wf.replyFrom === 'wait' && !cur.wait) return null
  return cfg.stages.find(s => s.id === wf.replyTo) ?? null
}

/** Ganze Tage seit `since` (für Fristen) */
export const daysSince = (since: Date, now: Date) => Math.floor((now.getTime() - since.getTime()) / 86400_000)

/** Was im Warte-Stand fällig ist: Erinnerung (Schritt 1), Hinweis an Zuständige (Schritt 2), Schließen */
export function waitDue(wf: TicketWorkflow, opts: { days: number, reminderStep: number, reminderRule: boolean }): 'close' | 'remind' | 'escalate' | null {
  if (wf.closeDays && wf.closeTo && opts.days >= wf.closeDays) return 'close'
  if (!opts.reminderRule) return null
  const every = wf.remindDays || TICKET_REMINDER_DAYS
  if (opts.reminderStep === 0 && opts.days >= every) return 'remind'
  if (opts.reminderStep === 1 && opts.days >= 2 * every) return 'escalate'
  return null
}

/* ---------- Werte eigener Felder ---------- */

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

/**
 * Eingabe für ein eigenes Feld prüfen. Leer (null, '', [], undefined) → null (Wert entfernen). Ungültig → Fehlertext.
 * `superusers`: erlaubte Personen bei Feldern vom Typ Person.
 */
export function cleanFieldValue(f: TicketField, v: unknown, superusers: readonly number[] = []): { value: TicketFieldValue | null } | { error: string } {
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return { value: null }
  const bad = { error: `Feld „${f.name}“: ungültiger Wert.` }
  switch (f.type) {
    case 'text': case 'long': {
      if (typeof v !== 'string') return bad
      const t = v.trim().slice(0, f.type === 'text' ? 300 : TICKET_LIMITS.text)
      return { value: t || null }
    }
    case 'number': {
      const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.')) : Number.NaN
      return Number.isFinite(n) && Math.abs(n) < 1e9 ? { value: n } : bad
    }
    case 'select':
      return typeof v === 'string' && f.options.includes(v) ? { value: v } : bad
    case 'multi':
      return Array.isArray(v) && v.every(x => typeof x === 'string' && f.options.includes(x)) ? { value: f.options.filter(o => (v as string[]).includes(o)) } : bad
    case 'person':
      return Number.isInteger(v) && (superusers.length === 0 || superusers.includes(v as number)) ? { value: v as number } : { error: `Feld „${f.name}“: nur Superuser.` }
    case 'date':
      return typeof v === 'string' && ISO_DAY.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) ? { value: v } : bad
    case 'bool':
      return typeof v === 'boolean' ? { value: v } : bad
    case 'link': {
      if (typeof v !== 'string') return bad
      const t = v.trim()
      return /^https:\/\/[^\s<>"]{3,500}$/.test(t) ? { value: t } : { error: `Feld „${f.name}“: bitte einen Link mit https:// angeben.` }
    }
  }
}

/** Anzeige eines Werts: „Ja“, „PC, Handy“, „12.03.2027“ */
export function fmtFieldValue(f: TicketField, v: TicketFieldValue | null | undefined, personName: (id: number) => string = String): string {
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return ''
  if (f.type === 'bool') return v ? 'Ja' : 'Nein'
  if (Array.isArray(v)) return v.join(', ')
  if (f.type === 'person' && typeof v === 'number') return personName(v)
  if (f.type === 'date' && typeof v === 'string' && ISO_DAY.test(v)) return `${v.slice(8, 10)}.${v.slice(5, 7)}.${v.slice(0, 4)}`
  return String(v)
}

export const fieldsForKind = (cfg: Pick<TicketConfig, 'fields'>, kind: WishKind) => cfg.fields.filter(f => f.kinds.includes(kind))
/** Pflichtfelder ohne Wert */
export function missingRequired(fields: readonly TicketField[], values: Record<string, TicketFieldValue | null | undefined>): TicketField[] {
  return fields.filter(f => f.required && (values[f.id] === undefined || values[f.id] === null || values[f.id] === '' || (Array.isArray(values[f.id]) && !(values[f.id] as unknown[]).length)))
}

/** Vorbelegung „Gerät“ aus dem Browser beim Einreichen eines Fehlers */
export function deviceGuess(client: { ua: string, touch: boolean, screen: { w: number, h: number } } | null): 'PC' | 'Handy' | 'Tablet' | null {
  if (!client) return null
  if (/iPad|Tablet/.test(client.ua) || (client.touch && Math.min(client.screen.w, client.screen.h) >= 600 && !/Mobi/.test(client.ua))) return 'Tablet'
  if (/Mobi|iPhone|Android/.test(client.ua)) return 'Handy'
  return 'PC'
}

/* ---------- Checkliste ---------- */

export interface TicketCheckItem {
  /** Kennung innerhalb des Tickets */
  id: string
  t: string
  /** erledigt */
  d: boolean
  req: boolean
  after: boolean
  link: string
  /** Name des Presets, aus dem der Punkt kam ('' = von Hand) */
  preset: string
}

/** Offene Pflichtpunkte für einen Wechsel nach `to`: „nach Deploy“-Punkte zählen erst für Umgesetzt */
export function openRequired(items: readonly TicketCheckItem[], to: WishStatus): TicketCheckItem[] {
  if (to !== 'done' && to !== 'progress') return []
  return items.filter(x => x.req && !x.d && (to === 'done' || !x.after))
}

/** Pflichtpunkte, nach denen gefragt wird, wenn das Ticket in diese Stage wechselt (Im Test bzw. Umgesetzt) */
export function openRequiredFor(items: readonly TicketCheckItem[], stage: Pick<TicketStage, 'id' | 'base'>, testStage = 'test'): TicketCheckItem[] {
  if (stage.base === 'done') return openRequired(items, 'done')
  if (stage.id === testStage) return openRequired(items, 'progress')
  return []
}

let itemSeq = 0
/** neue Kennung für einen Checklistenpunkt */
export const newCheckId = (now = Date.now()) => `${now.toString(36)}${(itemSeq++ % 1296).toString(36).padStart(2, '0')}`

export function cleanChecklist(v: unknown): TicketCheckItem[] | null {
  if (!Array.isArray(v) || v.length > TICKET_LIMITS.checklist) return null
  const out: TicketCheckItem[] = []
  const seen = new Set<string>()
  for (const x of v) {
    if (!isObj(x)) return null
    const t = str(x.t, 200)
    if (!t) continue
    let id = idOk(x.id) ? x.id as string : newCheckId()
    while (seen.has(id)) id = newCheckId()
    seen.add(id)
    const link = typeof x.link === 'string' && /^\/(entwickler|portal)(\/[\w\-/]*)?$/.test(x.link) ? x.link : ''
    out.push({ id, t, d: bool(x.d), req: bool(x.req), after: bool(x.after), link, preset: str(x.preset, 60) })
  }
  return out
}

/**
 * Preset auf ein Ticket anwenden: fehlende Punkte anhängen (gleicher Text = schon da), Priorität und Labels setzen,
 * Fälligkeit nur, wenn noch keine da ist. Gibt die Anzahl neuer Punkte zurück.
 */
export function applyPreset<T extends { checklist: TicketCheckItem[], priority: WishPriority, labels: string[], dueOn: string | null }>(t: T, p: TicketPreset, now = new Date()): number {
  const have = new Set(t.checklist.map(x => x.t))
  const add = p.items.filter(i => !have.has(i.t)).map(i => ({ id: newCheckId(now.getTime()), t: i.t, d: false, req: i.req, after: i.after, link: i.link, preset: p.name }))
  t.checklist = [...t.checklist, ...add].slice(0, TICKET_LIMITS.checklist)
  if (p.priority) t.priority = p.priority
  t.labels = [...new Set([...t.labels, ...p.labels])]
  if (p.dueDays && !t.dueOn) t.dueOn = new Date(now.getTime() + p.dueDays * 86400_000).toISOString().slice(0, 10)
  return add.length
}

/** Presets, die für Art und Komponente passen */
export const presetsFor = (cfg: Pick<TicketConfig, 'presets'>, kind: WishKind, component: string | null = null) =>
  cfg.presets.filter(p => p.kinds.includes(kind) && (!p.components.length || (component !== null && p.components.includes(component))))

/* ---------- Verknüpfungen ---------- */

/** gespeicherte Richtung: dieses Ticket blockiert / hängt zusammen mit / ist Duplikat von dem anderen */
export const TICKET_LINK_TYPES = ['blocks', 'relates', 'duplicates'] as const
export type TicketLinkType = (typeof TICKET_LINK_TYPES)[number]
/** Sicht aus dem Ticket: inklusive Gegenrichtung */
export type TicketLinkView = TicketLinkType | 'blockedBy' | 'duplicatedBy'
export const TICKET_LINK_LABEL: Record<TicketLinkView, string> = {
  blocks: 'blockiert', blockedBy: 'wird blockiert von', relates: 'hängt zusammen mit', duplicates: 'ist Duplikat von', duplicatedBy: 'hat Duplikat',
}
/** Gespeicherte Verknüpfung (from → to) aus Sicht von `self` */
export function linkView(type: TicketLinkType, fromId: number, self: number): TicketLinkView {
  if (fromId === self || type === 'relates') return type
  return type === 'blocks' ? 'blockedBy' : 'duplicatedBy'
}
/** Eingabe aus Sicht des Tickets → gespeicherte Richtung */
export function linkStore(view: TicketLinkView, self: number, other: number): { from: number, to: number, type: TicketLinkType } {
  if (view === 'blockedBy') return { from: other, to: self, type: 'blocks' }
  if (view === 'duplicatedBy') return { from: other, to: self, type: 'duplicates' }
  return { from: self, to: other, type: view }
}

/* ---------- Epics ---------- */

export const EPIC_PREFIX = 'EPC'
export const epicKey = (seq: number) => `${EPIC_PREFIX}-${seq}`
export const EPIC_COLORS = ['#b4a5f8', '#f59e0b', '#00b4d2', '#7fd1ae', '#4a86c5', '#f0c36a', '#e5484d', '#5865f2'] as const

/* ---------- Filter ---------- */

export interface TicketFilterSubject {
  kind: WishKind
  stage: string
  base: WishStatus
  priority: WishPriority
  component: string | null
  labels: string[]
  epicId: number | null
  releaseId: number | null
  assigneeIds: number[]
}

export function matchTicket(t: TicketFilterSubject, f: TicketFilter, me: number | null): boolean {
  if (f.mine && (me === null || !t.assigneeIds.includes(me))) return false
  if (f.unassigned && t.assigneeIds.length) return false
  if (f.open && ticketCategory(t.base) === 'closed') return false
  if (f.kind?.length && !f.kind.includes(t.kind)) return false
  if (f.stage?.length && !f.stage.includes(t.stage)) return false
  if (f.priority?.length && !f.priority.includes(t.priority)) return false
  if (f.component?.length && (t.component === null || !f.component.includes(t.component))) return false
  if (f.labels?.length && !f.labels.some(l => t.labels.includes(l))) return false
  if (f.epic?.length && (t.epicId === null || !f.epic.includes(t.epicId))) return false
  if (f.release?.length && (t.releaseId === null || !f.release.includes(t.releaseId))) return false
  if (f.assignee?.length && !f.assignee.some(a => t.assigneeIds.includes(a))) return false
  return true
}

export const filterIsEmpty = (f: TicketFilter) => Object.keys(f).length === 0

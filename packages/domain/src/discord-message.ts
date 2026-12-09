/**
 * Selbst gestaltete Discord-Nachrichten (Components V2) für Missionen: Vorlage mit Platzhaltern, gespeichert im
 * Discord-Format, damit sich Entwürfe aus discord.builders per JSON übernehmen lassen. Hier liegen nur reine Regeln
 * (Platzhalter ersetzen, leere Teile weglassen, Grenzen prüfen); Vorschau im Browser und Versand nutzen dieselben.
 *
 * Unterstützt: Container (17), Text (10), Abschnitt mit Bild oder Link-Knopf (9 + 11/2), Galerie (12), Trenner (14),
 * Knopfzeile (1) mit Link-Knöpfen (2, Stil 5). Knöpfe mit Aktion bräuchten einen Interactions-Endpunkt und fehlen bewusst.
 */

/** Nachricht im Format Components V2 (Discord-Flag 1 << 15) */
export const DISCORD_FLAG_COMPONENTS_V2 = 1 << 15
/** Discord: höchstens 40 Bausteine je Nachricht, alle Texte zusammen höchstens 4000 Zeichen */
export const DISCORD_MAX_COMPONENTS = 40
export const DISCORD_MAX_TEXT = 4000

export interface DcMedia { url: string }
export interface DcLinkButton { type: 2, style: 5, label?: string, url: string, emoji?: { name: string } }
export interface DcText { type: 10, content: string }
export interface DcThumbnail { type: 11, media: DcMedia, description?: string }
export interface DcSection { type: 9, components: DcText[], accessory: DcThumbnail | DcLinkButton }
export interface DcGallery { type: 12, items: { media: DcMedia, description?: string }[] }
export interface DcSeparator { type: 14, divider?: boolean, spacing?: 1 | 2 }
export interface DcActionRow { type: 1, components: DcLinkButton[] }
export type DcContainerChild = DcText | DcSection | DcGallery | DcSeparator | DcActionRow
export interface DcContainer { type: 17, accent_color?: number | null, components: DcContainerChild[] }
export type DcTopLevel = DcContainerChild | DcContainer

/** Welche Nachricht: erste Nachricht im Missions-Channel bzw. Abschluss-Post im Archiv (Text-Channel oder Forum) */
export type DiscordMessageKind = 'mission' | 'archive'

export interface DiscordMessageTemplates {
  mission: DcTopLevel[]
  archive: DcTopLevel[]
}

/** Platzhalter mit Erklärung für die Hilfe im Editor */
export const MESSAGE_PLACEHOLDERS = [
  { key: 'titel', label: 'Titel der Mission' },
  { key: 'typ', label: 'Art (Hauptevent, Training …)' },
  { key: 'nummer', label: 'Event-Nummer, z. B. #42' },
  { key: 'beginn', label: 'Beginn mit Datum und Uhrzeit (jeder sieht seine Zeitzone)' },
  { key: 'beginn_relativ', label: 'Beginn relativ, z. B. „in 3 Tagen“' },
  { key: 'datum', label: 'Datum des Beginns' },
  { key: 'uhrzeit', label: 'Uhrzeit des Beginns' },
  { key: 'ende', label: 'Uhrzeit des Endes' },
  { key: 'karte', label: 'Karte' },
  { key: 'karte_bild', label: 'Kartenbild (Adresse, für Bild/Galerie)' },
  { key: 'modset', label: 'Modset-Version' },
  { key: 'anmeldung_ab', label: 'Anmeldung öffnet' },
  { key: 'up1', label: '1st UP' },
  { key: 'up2', label: '2nd UP' },
  { key: 'ups', label: 'Alle UPs, je Zeile' },
  { key: 'link', label: 'Link zur Mission im Portal' },
  { key: 'gast_link', label: 'Öffentliche Gastansicht der Mission' },
  { key: 'status', label: 'Ausgang (nur Archiv): Abgeschlossen, Abgesagt, Beendet' },
  { key: 'hinweis', label: 'Ankündigungstext des Missionserstellers (leer, wenn keiner)' },
  { key: 'erinnerung', label: 'Erinnerung des Missionserstellers zum UP (im Post zum 2nd UP die zum 2nd UP; leer, wenn keine)' },
  { key: 'erinnerung_2', label: 'Erinnerung des Missionserstellers zum 2nd UP (leer, wenn keine)' },
] as const
export type MessagePlaceholder = typeof MESSAGE_PLACEHOLDERS[number]['key']
export type MessageVars = Partial<Record<MessagePlaceholder, string>>
/** Beliebige Platzhalter-Werte (auch die der übrigen Nachrichten, siehe discord-catalog.ts) */
export type AnyVars = Readonly<Record<string, string | undefined>>

const EUDEF_ACCENT = 0x8DB8E8

const missionTemplate = (head: string): DcTopLevel[] => [
  {
    type: 17,
    accent_color: EUDEF_ACCENT,
    components: [
      { type: 10, content: `${head}## {titel}\n{typ} {nummer}` },
      { type: 14, divider: true, spacing: 1 },
      { type: 10, content: '**Beginn:** {beginn} ({beginn_relativ})\n**Ende:** {ende}\n**Karte:** {karte}\n**Modset:** {modset}\n**Anmeldung ab:** {anmeldung_ab}\n{ups}' },
      { type: 1, components: [{ type: 2, style: 5, label: 'Anmeldung & Briefing', url: '{link}' }] },
    ],
  },
]

/** Standard: sieht aus wie die bisherige Einbettung (Titel, Beginn, Ende, Karte, UPs, Link) */
export const DEFAULT_MESSAGE_TEMPLATES: DiscordMessageTemplates = {
  mission: missionTemplate(''),
  archive: missionTemplate('**{status}**\n'),
}

/* ------------------------------------------------------------------ Platzhalter */

const PLACEHOLDER = /\{([a-z0-9_]+)\}/g

/** Ersetzt {platzhalter}; unbekannte bleiben stehen, damit Tippfehler in der Vorschau auffallen */
export function fillPlaceholders(text: string, vars: AnyVars): string {
  return text.replace(PLACEHOLDER, (all, key: string) => (key in vars ? (vars as Record<string, string | undefined>)[key] ?? '' : all))
}

/**
 * Text mit Platzhaltern füllen. Eine Zeile, deren Platzhalter alle leer bleiben (z. B. „**Karte:** {karte}“ ohne Karte),
 * fällt ganz weg, damit keine halben Angaben stehen bleiben.
 */
export function fillText(text: string, vars: AnyVars): string {
  return text.split('\n').filter((line) => {
    const keys = [...line.matchAll(PLACEHOLDER)].map(m => m[1]!).filter(k => k in vars)
    return !keys.length || keys.some(k => (vars as Record<string, string | undefined>)[k])
  }).map(line => fillPlaceholders(line, vars)).join('\n')
}

const isUrl = (u: string) => /^https?:\/\/\S+$/.test(u)

function fillButton(b: DcLinkButton, vars: AnyVars): DcLinkButton | null {
  const url = fillPlaceholders(b.url, vars).trim()
  if (!isUrl(url)) return null
  const label = fillPlaceholders(b.label ?? '', vars).trim().slice(0, 80)
  return { type: 2, style: 5, url, ...(label ? { label } : {}), ...(b.emoji?.name ? { emoji: { name: b.emoji.name } } : {}) }
}

function fillChild(c: DcContainerChild, vars: AnyVars): DcContainerChild[] {
  switch (c.type) {
    case 10: {
      const content = fillText(c.content, vars).trim()
      return content ? [{ type: 10, content }] : []
    }
    case 14:
      return [{ type: 14, divider: c.divider !== false, spacing: c.spacing === 2 ? 2 : 1 }]
    case 12: {
      const items = c.items.map(i => ({ media: { url: fillPlaceholders(i.media.url, vars).trim() }, ...(i.description ? { description: fillPlaceholders(i.description, vars).slice(0, 1024) } : {}) }))
        .filter(i => isUrl(i.media.url))
      return items.length ? [{ type: 12, items: items.slice(0, 10) }] : []
    }
    case 1: {
      const buttons = c.components.map(b => fillButton(b, vars)).filter((b): b is DcLinkButton => b !== null)
      return buttons.length ? [{ type: 1, components: buttons.slice(0, 5) }] : []
    }
    case 9: {
      const texts = c.components.flatMap(t => fillChild(t, vars)) as DcText[]
      let accessory: DcSection['accessory'] | null = null
      if (c.accessory.type === 2) accessory = fillButton(c.accessory, vars)
      else {
        const url = fillPlaceholders(c.accessory.media.url, vars).trim()
        if (isUrl(url)) accessory = { type: 11, media: { url }, ...(c.accessory.description ? { description: fillPlaceholders(c.accessory.description, vars).slice(0, 1024) } : {}) }
      }
      if (!texts.length) return []
      // Ohne Bild oder Link verlangt Discord trotzdem ein Zubehör: dann nur die Texte
      return accessory ? [{ type: 9, components: texts.slice(0, 3), accessory }] : texts
    }
  }
}

/** Trenner am Anfang, am Ende oder doppelt (weil etwas dazwischen weggefallen ist) entfernen */
function tidySeparators<T extends { type: number }>(list: T[]): T[] {
  const out: T[] = []
  for (const c of list) {
    if (c.type === 14 && (!out.length || out.at(-1)!.type === 14)) continue
    out.push(c)
  }
  while (out.length && out.at(-1)!.type === 14) out.pop()
  return out
}

/** Vorlage mit Werten füllen; leere Texte, Bilder ohne Adresse und Knöpfe ohne gültigen Link fallen weg */
export function renderMessageComponents(template: readonly DcTopLevel[], vars: AnyVars): DcTopLevel[] {
  const out: DcTopLevel[] = []
  for (const c of template) {
    if (c.type === 17) {
      const children = tidySeparators(c.components.flatMap(x => fillChild(x, vars)))
      if (children.length) out.push({ type: 17, ...(c.accent_color != null ? { accent_color: c.accent_color } : {}), components: children })
    }
    else out.push(...fillChild(c, vars))
  }
  return tidySeparators(out)
}

/* ------------------------------------------------------------------ Grenzen */

export function countComponents(list: readonly DcTopLevel[]): number {
  let n = 0
  const walk = (c: DcTopLevel | DcLinkButton | DcThumbnail) => {
    n++
    if (c.type === 17 || c.type === 1) c.components.forEach(walk)
    if (c.type === 9) {
      c.components.forEach(walk)
      walk(c.accessory)
    }
  }
  list.forEach(walk)
  return n
}

export function textLength(list: readonly DcTopLevel[]): number {
  let n = 0
  const walk = (c: DcTopLevel) => {
    if (c.type === 10) n += c.content.length
    if (c.type === 17) c.components.forEach(walk)
    if (c.type === 9) c.components.forEach(walk)
  }
  list.forEach(walk)
  return n
}

/** Verstöße gegen Discord-Grenzen; leer = sendbar */
export function messageProblems(list: readonly DcTopLevel[]): string[] {
  const p: string[] = []
  if (!list.length) p.push('Die Nachricht ist leer.')
  const count = countComponents(list)
  if (count > DISCORD_MAX_COMPONENTS) p.push(`Zu viele Bausteine: ${count} von höchstens ${DISCORD_MAX_COMPONENTS}.`)
  const len = textLength(list)
  if (len > DISCORD_MAX_TEXT) p.push(`Zu viel Text: ${len} von höchstens ${DISCORD_MAX_TEXT} Zeichen.`)
  return p
}

/* ------------------------------------------------------------------ Werte einer Mission */

export interface MessageMissionInput {
  id: number
  eventNo: number | null
  title: string
  typeLabel: string
  startsAt: Date
  endsAt: Date
  mapName: string
  mapImageUrl: string
  modsetVersion: string
  signupOpensAt: Date | null
  ups: { stage: number, at: Date }[]
  status?: string
  /** Eigene Texte des Missionserstellers (Ankündigung bzw. Erinnerung zu den UPs) */
  announceNote?: string
  reminderNote?: string
  /** Erinnerung zum 2nd UP; im Post zum 2nd UP steht sie in {erinnerung} */
  reminder2Note?: string
}

/** Discord-Zeitstempel, den jeder Client in seiner Zeitzone zeigt */
export function discordTimestamp(d: Date, style: 'F' | 'f' | 'R' | 't' | 'D' = 'F'): string {
  return `<t:${Math.floor(d.getTime() / 1000)}:${style}>`
}

export function archiveStatusLabel(status: string): string {
  return status === 'cancelled' ? 'Abgesagt' : status === 'ended' ? 'Abgeschlossen (AAR geschrieben)' : 'Beendet'
}

/** Schrägstriche am Ende entfernen, ohne Regex (kein Rückverfolgen bei langen Eingaben) */
function trimSlashes(s: string): string {
  let end = s.length
  while (end > 0 && s[end - 1] === '/') end--
  return s.slice(0, end)
}

export function missionMessageVars(m: MessageMissionInput, siteUrl: string): MessageVars {
  const site = trimSlashes(siteUrl)
  const upLabel = (stage: number) => (stage === 1 ? '1st UP' : stage === 2 ? '2nd UP' : `${stage}. UP`)
  const up = (stage: number) => {
    const u = m.ups.find(x => x.stage === stage)
    return u ? discordTimestamp(u.at, 'f') : ''
  }
  return {
    titel: m.title,
    typ: m.typeLabel,
    nummer: m.eventNo ? `#${m.eventNo}` : '',
    beginn: discordTimestamp(m.startsAt, 'F'),
    beginn_relativ: discordTimestamp(m.startsAt, 'R'),
    datum: discordTimestamp(m.startsAt, 'D'),
    uhrzeit: discordTimestamp(m.startsAt, 't'),
    ende: discordTimestamp(m.endsAt, 't'),
    karte: m.mapName,
    karte_bild: m.mapImageUrl && site && m.mapImageUrl.startsWith('/') ? `${site}${m.mapImageUrl}` : m.mapImageUrl,
    modset: m.modsetVersion,
    anmeldung_ab: m.signupOpensAt ? discordTimestamp(m.signupOpensAt, 'f') : '',
    up1: up(1),
    up2: up(2),
    ups: [...m.ups].sort((a, b) => a.stage - b.stage).map(u => `**${upLabel(u.stage)}:** ${discordTimestamp(u.at, 'f')}`).join('\n'),
    link: site ? `${site}/portal/missionen/${m.id}` : '',
    gast_link: site ? `${site}/einsatz/${m.id}` : '',
    status: m.status ? archiveStatusLabel(m.status) : '',
    hinweis: m.announceNote?.trim() ?? '',
    erinnerung: m.reminderNote?.trim() ?? '',
    erinnerung_2: m.reminder2Note?.trim() ?? '',
  }
}

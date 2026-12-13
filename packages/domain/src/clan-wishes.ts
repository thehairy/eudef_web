/**
 * Wunschwand (WUN-51, Variante A „alles öffentlich“, thehairy 13.12.2026): allgemeine Wünsche an den Clan und den Server,
 * ohne Ticket. Regeln ohne Datenbank.
 *
 * - Jedes freigeschaltete Mitglied schreibt einen Wunsch (ein Textfeld, optional ein Thema, optional „ohne meinen Namen“).
 *   Er steht sofort für alle auf der Wunschwand; andere geben +1 (nie auf eigene) und kommentieren (abschaltbar).
 * - Anonym: Andere sehen „Anonym“; wer Wünsche verwaltet (Recht `wishes.clan`, Superuser immer), sieht den Namen.
 * - Verwalten: Stand und kurze Antwort setzen. Je Speichern genau eine Glocken-Nachricht an die Person; Unterstützer
 *   bekommen sie nur bei einem Abschluss (Umgesetzt, Nicht geplant, Portal-Ticket). Dazu Ausblenden mit Grund,
 *   Zusammenführen mit einem anderen Wunsch (Stimmen wandern mit) und „Als Portal-Ticket übernehmen“.
 * - Bearbeiten und Löschen eigener Wünsche, solange der Stand „Neu“ ist und niemand geantwortet hat.
 * - Grenzen: höchstens n Wünsche je Person und Tag, Text 10–500 Zeichen.
 */

export const CLAN_WISH_SETTING = 'clanWishes'

export const CLAN_WISH = {
  textMin: 10,
  textMax: 500,
  commentMax: 300,
  answerMax: 1000,
  reasonMax: 256,
  topicMax: 40,
  topicsMax: 12,
} as const

/** Stände; `merged` = in einen anderen Wunsch übernommen (nur noch Verweis) */
export const CLAN_WISH_STATUSES = ['new', 'talk', 'plan', 'done', 'no', 'ticket', 'merged'] as const
export type ClanWishStatus = (typeof CLAN_WISH_STATUSES)[number]

export const CLAN_WISH_STATUS_LABEL: Record<ClanWishStatus, string> = {
  new: 'Neu',
  talk: 'Wird besprochen',
  plan: 'Geplant',
  done: 'Umgesetzt',
  no: 'Nicht geplant',
  ticket: 'Portal-Ticket',
  merged: 'Zusammengeführt',
}

/** Stände, die man im Verwalten-Dialog von Hand wählt (Portal-Ticket und Zusammengeführt entstehen über ihre Aktion) */
export const CLAN_WISH_MANUAL_STATUSES = ['new', 'talk', 'plan', 'done', 'no'] as const satisfies readonly ClanWishStatus[]

/** Reiter der Wunschwand */
export const CLAN_WISH_FILTERS = ['open', 'plan', 'closed', 'all'] as const
export type ClanWishFilter = (typeof CLAN_WISH_FILTERS)[number]
export const CLAN_WISH_FILTER_LABEL: Record<ClanWishFilter, string> = { open: 'Offen', plan: 'Geplant', closed: 'Erledigt', all: 'Alle' }

export function clanWishFilterOf(status: ClanWishStatus): Exclude<ClanWishFilter, 'all'> {
  if (status === 'new' || status === 'talk') return 'open'
  if (status === 'plan') return 'plan'
  return 'closed'
}

/** Abschlüsse: dann bekommen auch die Unterstützer Bescheid */
export function isClanWishFinal(status: ClanWishStatus): boolean {
  return status === 'done' || status === 'no' || status === 'ticket'
}

export interface ClanWishTopic {
  /** Kennung (Kleinbuchstaben, Ziffern, Bindestrich); bleibt beim Umbenennen */
  id: string
  name: string
}

export interface ClanWishSettings {
  /** Kommentare unter Wünschen */
  comments: boolean
  /** „Ohne meinen Namen“ anbieten */
  anonymous: boolean
  /** Höchstens Wünsche je Person in den letzten 24 Stunden */
  perDay: number
  /** Themen zur Auswahl (optional beim Schreiben) */
  topics: ClanWishTopic[]
}

export const CLAN_WISH_DEFAULT_TOPICS: readonly ClanWishTopic[] = [
  { id: 'missionen', name: 'Missionen & Kampagnen' },
  { id: 'ausbildung', name: 'Ausbildung' },
  { id: 'server', name: 'Server & Mods' },
  { id: 'kommunikation', name: 'TeamSpeak & Discord' },
  { id: 'community', name: 'Events & Community' },
  { id: 'sonstiges', name: 'Sonstiges' },
]

export const CLAN_WISH_DEFAULTS: ClanWishSettings = {
  comments: true,
  anonymous: true,
  perDay: 5,
  topics: CLAN_WISH_DEFAULT_TOPICS.map(t => ({ ...t })),
}

export const CLAN_WISH_LIMITS = { perDay: [1, 50] } as const

const TOPIC_ID = /^[a-z0-9-]{1,24}$/

/** Kennung aus einem Namen (für neue Themen) */
export function clanWishTopicId(name: string, taken: readonly string[] = []): string {
  const base = name.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .split(/[^a-z0-9]+/).filter(Boolean).join('-').slice(0, 20).replace(/-$/, '') || 'thema'
  let id = base
  for (let n = 2; taken.includes(id); n++) id = `${base}-${n}`
  return id
}

const clamp = (v: unknown, [lo, hi]: readonly [number, number], d: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : d
  return Math.min(hi, Math.max(lo, n))
}

/** Gespeicherte oder eingegebene Einstellungen säubern; Unbekanntes fällt auf den Standard */
export function normalizeClanWishSettings(raw: unknown): ClanWishSettings {
  const o = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const topics: ClanWishTopic[] = []
  if (Array.isArray(o.topics)) {
    for (const t of o.topics) {
      if (!t || typeof t !== 'object') continue
      const name = typeof (t as ClanWishTopic).name === 'string' ? (t as ClanWishTopic).name.trim().slice(0, CLAN_WISH.topicMax) : ''
      if (!name) continue
      const rawId = typeof (t as ClanWishTopic).id === 'string' ? (t as ClanWishTopic).id : ''
      const id = TOPIC_ID.test(rawId) && !topics.some(x => x.id === rawId) ? rawId : clanWishTopicId(name, topics.map(x => x.id))
      topics.push({ id, name })
      if (topics.length >= CLAN_WISH.topicsMax) break
    }
  }
  return {
    comments: typeof o.comments === 'boolean' ? o.comments : CLAN_WISH_DEFAULTS.comments,
    anonymous: typeof o.anonymous === 'boolean' ? o.anonymous : CLAN_WISH_DEFAULTS.anonymous,
    perDay: clamp(o.perDay, CLAN_WISH_LIMITS.perDay, CLAN_WISH_DEFAULTS.perDay),
    topics: Array.isArray(o.topics) ? topics : CLAN_WISH_DEFAULTS.topics.map(t => ({ ...t })),
  }
}

/** Fehler im Wunschtext (leer = in Ordnung) */
export function clanWishTextError(text: string): string | null {
  const t = text.trim()
  if (t.length < CLAN_WISH.textMin) return `Schreib bitte mindestens ${CLAN_WISH.textMin} Zeichen.`
  if (t.length > CLAN_WISH.textMax) return `Höchstens ${CLAN_WISH.textMax} Zeichen.`
  return null
}

/** Name des Absenders für einen Betrachter: anonym nur für Verwaltende sichtbar; gelöschte Mitglieder ohne Namen */
export function clanWishAuthorLabel(w: { anonymous: boolean, authorName: string | null }, canManage: boolean): string {
  if (w.authorName === null) return 'Ehemaliges Mitglied'
  if (w.anonymous && !canManage) return 'Anonym'
  return w.authorName
}

/** Eigene Wünsche: bearbeiten und löschen, solange nichts passiert ist */
export function clanWishEditable(w: { status: ClanWishStatus, answeredAt: Date | null, hidden: boolean }): boolean {
  return w.status === 'new' && !w.answeredAt && !w.hidden
}

/** Wer bekommt nach dem Speichern eine Glocken-Nachricht? Absender immer (wenn es ihn noch gibt), Unterstützer nur bei Abschluss */
export function clanWishRecipients(input: {
  authorId: number | null
  voterIds: readonly number[]
  status: ClanWishStatus
  actorId: number
}): number[] {
  const ids = new Set<number>()
  if (input.authorId) ids.add(input.authorId)
  if (isClanWishFinal(input.status)) for (const v of input.voterIds) ids.add(v)
  ids.delete(input.actorId)
  return [...ids].sort((a, b) => a - b)
}

/** Text der Glocken-Nachricht nach einer Änderung durch die Leitung */
export function clanWishNotice(input: { status: ClanWishStatus, statusChanged: boolean, answer: string, answerChanged: boolean, text: string, own: boolean }): { title: string, body: string } {
  const short = input.text.length > 80 ? `${input.text.slice(0, 77)}…` : input.text
  const head = input.own ? 'Dein Wunsch' : 'Ein Wunsch, den du unterstützt'
  const title = input.statusChanged
    ? `${head}: ${CLAN_WISH_STATUS_LABEL[input.status]}`
    : `${head}: neue Antwort`
  const body = [`„${short}“`, input.answerChanged && input.answer ? `Antwort der Leitung: ${input.answer}` : ''].filter(Boolean).join('\n')
  return { title, body }
}

/** Reihenfolge auf der Wand: meiste +1 zuerst, bei Gleichstand der neuere; oder nur nach Eingang */
export function sortClanWishes<T extends { votes: number, createdAt: Date | string }>(list: readonly T[], by: 'top' | 'new'): T[] {
  const t = (x: T) => new Date(x.createdAt).getTime()
  return [...list].sort((a, b) => by === 'top' ? (b.votes - a.votes) || (t(b) - t(a)) : t(b) - t(a))
}

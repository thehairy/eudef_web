/** Wunschwand im Browser: Typen der API und Farben der Stände (Regeln: @eudef/domain clan-wishes.ts) */
import type { ClanWishStatus, ClanWishTopic } from '@eudef/domain'

export interface ClanWishComment { id: number, author: string, mine: boolean, text: string, createdAt: string }

export interface ClanWishItem {
  id: number
  topic: string
  text: string
  status: ClanWishStatus
  statusLabel: string
  author: string
  anonymous: boolean
  mine: boolean
  createdAt: string
  editedAt: string | null
  votes: number
  voted: boolean
  answer: string
  answeredBy: string | null
  answeredAt: string | null
  hidden: boolean
  hiddenReason: string
  mergedIntoId: number | null
  ticketKey: string | null
  editable: boolean
  comments: ClanWishComment[]
}

export interface ClanWishWallSettings { comments: boolean, anonymous: boolean, perDay: number, topics: ClanWishTopic[] }

export function clanWishVariant(status: ClanWishStatus): 'ok' | 'pending' | 'free' | 'muted' | 'dim' | 'rule' {
  if (status === 'done') return 'free'
  if (status === 'talk') return 'pending'
  if (status === 'plan') return 'ok'
  if (status === 'ticket') return 'rule'
  if (status === 'no' || status === 'merged') return 'dim'
  return 'muted'
}

/** Farbe je Thema (nach Reihenfolge in den Einstellungen): Punkt in Listen, Randstreifen auf der Pinnwand */
const TOPIC_TONES = [
  { dot: 'bg-accent', edge: 'border-l-accent', top: 'border-t-accent' },
  { dot: 'bg-ok-text', edge: 'border-l-ok-text', top: 'border-t-ok-text' },
  { dot: 'bg-warn-text', edge: 'border-l-warn-text', top: 'border-t-warn-text' },
  { dot: 'bg-rule-text', edge: 'border-l-rule-text', top: 'border-t-rule-text' },
  { dot: 'bg-gold-text', edge: 'border-l-gold-text', top: 'border-t-gold-text' },
  { dot: 'bg-ink-dim', edge: 'border-l-ink-dim', top: 'border-t-ink-dim' },
] as const
const NO_TONE = { dot: 'bg-line-strong', edge: 'border-l-line-strong', top: 'border-t-line-strong' } as const

export function clanWishTone(topics: readonly ClanWishTopic[], id: string) {
  const i = topics.findIndex(t => t.id === id)
  return i < 0 ? NO_TONE : TOPIC_TONES[i % TOPIC_TONES.length]!
}

/** Stand-Leiste: Neu → Wird besprochen → Geplant → Umgesetzt */
export const CLAN_WISH_FLOW = ['new', 'talk', 'plan', 'done'] as const satisfies readonly ClanWishStatus[]

/** Ansicht der Wunschwand, im Browser gemerkt */
export type ClanWishView = 'list' | 'board'
export const CLAN_WISH_VIEW_KEY = 'eudef-wunschwand-ansicht'

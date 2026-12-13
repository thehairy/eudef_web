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

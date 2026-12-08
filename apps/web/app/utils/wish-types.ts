/** Antwort-Formen der Wünsche-API (Board und eigene Tickets) */
import type { WishClient, WishKind, WishPriority, WishPullState, WishStatus } from '@eudef/domain'

export interface WishPull {
  number: number
  title: string
  url: string
  state: WishPullState
}

export interface WishEntry {
  id: number
  type: 'comment' | 'event'
  internal: boolean
  body: string
  createdAt: string
  by: string
  fromMember: boolean
}

export interface WishFileInfo {
  id: number
  name: string
  mime: string
  bytes: number
  internal: boolean
  by: string | null
  createdAt: string
}

export interface BoardWish {
  id: number
  key: string
  formerKey: string | null
  kind: WishKind
  title: string
  body: string
  page: string | null
  /** nur bei Fehlern: Browser und Bildschirm beim Einreichen, mit Kurzfassung */
  client: (WishClient & { summary: string }) | null
  status: WishStatus
  priority: WishPriority
  /** Zuständige (Superuser) */
  assignees: { id: number, name: string }[]
  autoDone: boolean
  memberReplied: boolean
  createdAt: string
  by: string | null
  statusChangedAt: string | null
  statusChangedBy: string | null
  pulls: WishPull[]
  entries: WishEntry[]
  files: WishFileInfo[]
}

export interface BoardData {
  counts: Record<WishStatus, number>
  superusers: { id: number, name: string }[]
  wishes: BoardWish[]
}

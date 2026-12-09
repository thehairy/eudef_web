/** Antwort-Formen der Wünsche-API (Board und eigene Tickets) */
import type { TicketCheckItem, TicketConfig, TicketFieldValue, TicketLinkView, WishClient, WishKind, WishPriority, WishPullState, WishStatus } from '@eudef/domain'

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
  /** zuletzt bearbeitet (nur Kommentare) */
  editedAt: string | null
  authorId: number | null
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
  /** seit wann in der aktuellen Spalte (für „wartet seit …“) */
  stageChangedAt: string
  createdAt: string
  by: string | null
  /** einreichende Person (null nach DSGVO-Löschung) */
  memberId: number | null
  statusChangedAt: string | null
  statusChangedBy: string | null
  pulls: WishPull[]
  entries: WishEntry[]
  files: WishFileInfo[]
  /** Spalte im Board (Stage aus der Konfiguration); `status` ist der Grundstand, den die Person sieht */
  stage: string
  component: string | null
  labels: string[]
  fields: Record<string, TicketFieldValue>
  checklist: TicketCheckItem[]
  epicId: number | null
  releaseId: number | null
  /** Kalendertag JJJJ-MM-TT */
  dueOn: string | null
  points: number | null
  /** Reihenfolge im Backlog (0 = noch nie sortiert) */
  rank: number
  watcherIds: number[]
  links: TicketLink[]
}

export interface TicketLink {
  view: TicketLinkView
  label: string
  id: number
  key: string
  title: string
  status: WishStatus
  stage: string
}

export interface TicketEpic {
  id: number
  key: string
  title: string
  color: string
  body: string
  closed: boolean
}

export interface TicketRelease {
  id: number
  name: string
  note: string
  state: 'next' | 'planned' | 'live'
  plannedFor: string | null
  liveAt: string | null
}

export interface BoardData {
  counts: Record<WishStatus, number>
  config: TicketConfig
  epics: TicketEpic[]
  releases: TicketRelease[]
  superusers: { id: number, name: string }[]
  wishes: BoardWish[]
}

/** Feedback & Wünsche zum Portal: Beschriftungen und Chip-Farben (Server: server/lib/portal-wishes.ts) */
export type WishKind = 'wish' | 'bug' | 'feedback'
export type WishStatus = 'new' | 'planned' | 'done' | 'declined'

export const WISH_KIND_OPTIONS: { key: WishKind, label: string, hint: string }[] = [
  { key: 'wish', label: 'Wunsch', hint: 'Neue Funktion oder Verbesserung' },
  { key: 'bug', label: 'Fehler', hint: 'Etwas funktioniert nicht wie erwartet' },
  { key: 'feedback', label: 'Feedback', hint: 'Lob, Kritik, Eindruck' },
]
export const WISH_KIND_LABEL: Record<WishKind, string> = { wish: 'Wunsch', bug: 'Fehler', feedback: 'Feedback' }
export const WISH_STATUS_LABEL: Record<WishStatus, string> = { new: 'Neu', planned: 'Eingeplant', done: 'Umgesetzt', declined: 'Abgelehnt' }
export const WISH_STATUSES: WishStatus[] = ['new', 'planned', 'done', 'declined']

export const wishKindVariant = (k: WishKind) => (k === 'bug' ? 'danger' : k === 'wish' ? 'rule' : 'muted') as 'danger' | 'rule' | 'muted'
export const wishStatusVariant = (st: WishStatus) => ({ new: 'pending', planned: 'gold', done: 'ok', declined: 'dim' } as const)[st]

/** Feedback & Wünsche (Tickets): Beschriftungen, Chip-Farben und Hochladen (Regeln: @eudef/domain wishes.ts) */
import { apiError } from './format'
import { WISH_FILES, WISH_KIND_LABEL, WISH_KIND_PREFIX, WISH_PRIORITY_LABEL, WISH_STATUS_LABEL, WISH_STATUSES, WISH_PULL_LABEL, type WishKind, type WishPriority, type WishPullState, type WishStatus } from '@eudef/domain'

export { WISH_FILES, WISH_KIND_LABEL, WISH_KIND_PREFIX, WISH_PRIORITY_LABEL, WISH_STATUS_LABEL, WISH_STATUSES, WISH_PULL_LABEL }
export type { WishKind, WishPriority, WishPullState, WishStatus }

export const WISH_KIND_OPTIONS: { key: WishKind, label: string, hint: string }[] = [
  { key: 'wish', label: 'Wunsch', hint: 'Neue Funktion oder Verbesserung' },
  { key: 'bug', label: 'Fehler', hint: 'Etwas funktioniert nicht wie erwartet' },
  { key: 'feedback', label: 'Feedback', hint: 'Lob, Kritik, Eindruck' },
]
export const WISH_PRIORITIES: WishPriority[] = ['low', 'mid', 'high', 'crit']

export const wishKindVariant = (k: WishKind) => (k === 'bug' ? 'danger' : k === 'wish' ? 'rule' : 'free') as 'danger' | 'rule' | 'free'
/** Textfarbe der Ticketnummer je Art */
export const wishKeyClass = (k: WishKind) => (k === 'bug' ? 'text-danger-text' : k === 'wish' ? 'text-rule-text' : 'text-ok-text')
export const wishStatusVariant = (st: WishStatus) => ({ new: 'pending', planned: 'gold', progress: 'ok', done: 'free', declined: 'dim' } as const)[st]
export const wishPullVariant = (st: WishPullState) => ({ draft: 'dim', open: 'ok', merged: 'gold', live: 'free', unknown: 'muted' } as const)[st]
/** Farbe des Prioritäts-Quadrats */
export const wishPriorityClass = (p: WishPriority) => ({ low: 'bg-line-strong', mid: 'bg-accent', high: 'bg-gold-line', crit: 'bg-danger-text' } as const)[p]

export interface StagedFile {
  /** lokale Kennung, solange hochgeladen wird */
  tmp: string
  id: number | null
  name: string
  bytes: number
  mime: string
  /** nur im Board: für die einreichende Person sichtbar? */
  internal: boolean
  error: string
  /** Vorschau (Objekt-URL) bei Bildern */
  preview: string
}

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(file)
  })
}

/** Datei vorab hochladen; Fehlermeldung landet in `f.error` */
export async function uploadStaged(file: File, f: StagedFile): Promise<void> {
  if (file.size > WISH_FILES.maxBytes) {
    f.error = `Zu groß (höchstens ${WISH_FILES.maxBytes / 1024 / 1024} MB)`
    return
  }
  try {
    const r = await $fetch<{ id: number, name: string, mime: string, bytes: number }>('/api/wishes/files', { method: 'POST', body: { name: file.name, base64: await toBase64(file) } })
    f.id = r.id
    f.name = r.name
    f.mime = r.mime
  }
  catch (e) {
    f.error = apiError(e).message
  }
}

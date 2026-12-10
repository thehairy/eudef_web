/*
 * Punkteshop, Paket 5: Geschenke. Credits oder Items an ein anderes Mitglied, das den Shop nutzen darf. Der Schenker
 * zahlt; bis zur Antwort sind seine Credits vorgemerkt. Der Beschenkte muss annehmen oder ablehnen, nichts wird
 * automatisch zugestellt. Ablehnen, Ablauf der Frist und Zurückziehen geben dem Schenker alles zurück.
 * Items: Rang, Kaufgrenze, Voraussetzung und Besitz prüft das Portal beim Beschenkten; Annehmen braucht dessen Steam-
 * Verknüpfung. Individuelle Items laufen als Anfrage des Schenkers und werden beim Freischalten zum Geschenk.
 * Dienstleistungen lassen sich nicht verschenken.
 */
import type { ProductType } from './shop.ts'

export const GIFT_KINDS = ['credits', 'item'] as const
export type GiftKind = (typeof GIFT_KINDS)[number]

export const GIFT_STATUSES = [
  { key: 'open', label: 'Offen' },
  { key: 'accepted', label: 'Angenommen' },
  { key: 'declined', label: 'Abgelehnt' },
  { key: 'expired', label: 'Abgelaufen' },
  { key: 'withdrawn', label: 'Zurückgezogen' },
] as const
export type GiftStatus = (typeof GIFT_STATUSES)[number]['key']
export const giftStatusLabel = (s: string) => GIFT_STATUSES.find(x => x.key === s)?.label ?? s

/** Über den Warenkorb verschenkbar; individuelle Items über die Anfrage, Dienstleistungen gar nicht */
export const GIFT_TYPES: readonly ProductType[] = ['permanent', 'subscription', 'seasonal']

export const GIFT_LIMITS = { message: 500, amount: 1_000_000 } as const

/** Gebühr auf verschenkte Credits (aufgerundet, damit kleine Beträge nicht gebührenfrei werden) */
export const giftFee = (amount: number, pct: number) => (pct > 0 && amount > 0 ? Math.ceil((amount * pct) / 100) : 0)

/** Kalendermonat in Europe/Berlin als „2026-12“ (für das Monatslimit) */
const monthFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit' })
export const berlinMonth = (d: Date) => monthFmt.format(d).slice(0, 7)

export interface CreditGiftCheck {
  amount: number
  fromId: number
  toId: number
  /** Schon verschenkt in diesem Monat (offen oder angenommen) */
  monthUsed: number
  /** Monatslimit; 0 = keine Grenze */
  monthly: number
  feePct: number
  balance: number
  available: number
}

/** Prüft ein Credits-Geschenk aus Sicht des Schenkers (Beschenkter separat) */
export function creditGiftError(c: CreditGiftCheck): string | null {
  if (c.fromId === c.toId) return 'Dir selbst kannst du nichts schenken.'
  if (!Number.isInteger(c.amount) || c.amount < 1) return 'Bitte einen Betrag ab 1 angeben.'
  if (c.amount > GIFT_LIMITS.amount) return 'Der Betrag ist zu hoch.'
  if (c.balance < 0) return 'Dein Konto ist im Minus. Solange kannst du nichts verschenken.'
  if (c.monthly > 0 && c.monthUsed + c.amount > c.monthly) {
    const left = Math.max(0, c.monthly - c.monthUsed)
    return `Monatslimit: Du kannst diesen Monat noch ${left.toLocaleString('de-DE')} Credits verschenken.`
  }
  const total = c.amount + giftFee(c.amount, c.feePct)
  if (total > c.available) return `Nicht genug verfügbare Credits: ${total.toLocaleString('de-DE')} nötig, ${c.available.toLocaleString('de-DE')} verfügbar.`
  return null
}

/** Wer was mit einem Geschenk tun darf */
export function giftActions(g: { status: string, fromId: number, toId: number }, viewerId: number): ('accept' | 'decline' | 'withdraw')[] {
  if (g.status !== 'open') return []
  if (viewerId === g.toId) return ['accept', 'decline']
  if (viewerId === g.fromId) return ['withdraw']
  return []
}

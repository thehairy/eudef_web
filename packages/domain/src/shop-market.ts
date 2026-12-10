import type { RequestRole, RequestStatus } from './shop-requests.ts'

/*
 * Punkteshop, Paket 6: Marktplatz. Mitglieder mit dem Recht „Auf dem Marktplatz anbieten“ stellen eigene
 * Dienstleistungen ein; jedes Angebot erscheint erst nach Freigabe (Recht „Dienstleistungen verwalten“) und nach jeder
 * Änderung wieder erst nach neuer Freigabe. Der Ablauf ist der einer Dienstleistung (Paket 4), Anbieter ist das Mitglied.
 *
 * Geld (Treuhand): Der Käufer zahlt bei der Einigung, das Portal hält den Betrag. Beim Abschluss bekommt der Anbieter ihn
 * abzüglich der Marktplatzgebühr (Prozent, geht verloren). Storno durch den Käufer: in Planung bekommt er den
 * Erstattungsanteil des Angebots zurück, den Rest der Anbieter (nach Gebühr); später bekommt der Anbieter alles (nach
 * Gebühr). Storno durch den Anbieter: der Käufer bekommt alles zurück. Streit klärt eine Person mit dem eingestellten
 * Recht, indem sie den gehaltenen Betrag aufteilt; die Gebühr fällt nur auf den Teil des Anbieters.
 */

export const MARKET_STATUSES = [
  { key: 'pending', label: 'Wartet auf Freigabe' },
  { key: 'approved', label: 'Freigegeben' },
  { key: 'rejected', label: 'Abgelehnt' },
] as const
export type MarketStatus = (typeof MARKET_STATUSES)[number]['key']
export const marketStatusLabel = (k: string) => MARKET_STATUSES.find(x => x.key === k)?.label ?? k

/** Gebühr auf einen Betrag (kaufmännisch gerundet, nie mehr als der Betrag) */
export const marketFee = (amount: number, pct: number) => Math.min(amount, Math.max(0, Math.round((amount * pct) / 100)))

/** Aufteilung eines Betrags: Käufer bekommt `buyer` zurück, der Rest geht nach Gebühr an den Anbieter */
export interface MarketSplit { buyer: number, seller: number, fee: number }

export function splitEscrow(escrow: number, buyer: number, feePct: number): MarketSplit {
  const b = Math.min(escrow, Math.max(0, Math.trunc(buyer)))
  const rest = escrow - b
  const fee = marketFee(rest, feePct)
  return { buyer: b, seller: rest - fee, fee }
}

/** Was im Moment beim Portal liegt: bezahlt minus schon erstattet und ausgezahlt (samt Gebühr) */
export const escrowOf = (r: { paid: number, refunded: number, payout: number, marketFee: number }) => Math.max(0, r.paid - r.refunded - r.payout - r.marketFee)

/** Abschluss: alles an den Anbieter (nach Gebühr) */
export const completeSplit = (escrow: number, feePct: number) => splitEscrow(escrow, 0, feePct)

/** Storno auf dem Marktplatz: Anbieter = alles zurück; Käufer in Planung = Erstattungsanteil, danach nichts */
export function cancelSplit(r: { status: RequestStatus, escrow: number, refundPct: number, feePct: number }, by: RequestRole): MarketSplit {
  if (by === 'provider' || r.status === 'open') return { buyer: r.escrow, seller: 0, fee: 0 }
  const buyer = r.status === 'planning' ? Math.round((r.escrow * r.refundPct) / 100) : 0
  return splitEscrow(r.escrow, buyer, r.feePct)
}

/* ------------------------------------------------------------------ Angebot */

export interface MarketOfferDraft {
  name: string
  description: string
  /** Richtpreis (VHB); bezahlt wird der vereinbarte Preis */
  price: number
  /** Erstattung bei Storno durch den Käufer in Planung (Prozent) */
  refundPct: number
}

export const MARKET_LIMITS = { name: 128, description: 4000 } as const

export function marketOfferError(d: MarketOfferDraft, maxPrice: number): string | null {
  if (!d.name.trim()) return 'Bitte einen Namen angeben.'
  if (d.name.trim().length > MARKET_LIMITS.name) return `Der Name ist zu lang (höchstens ${MARKET_LIMITS.name} Zeichen).`
  if (d.description.trim().length < 20) return 'Bitte beschreiben, was du anbietest (mindestens 20 Zeichen).'
  if (d.description.length > MARKET_LIMITS.description) return 'Die Beschreibung ist zu lang.'
  if (!Number.isInteger(d.price) || d.price < 0) return 'Der Preis muss eine ganze Zahl ab 0 sein.'
  if (d.price > maxPrice) return `Höchstens ${maxPrice.toLocaleString('de-DE')} je Angebot.`
  if (!Number.isInteger(d.refundPct) || d.refundPct < 0 || d.refundPct > 100) return 'Die Erstattung liegt zwischen 0 und 100 %.'
  return null
}

/** Ändert sich etwas, das die Prüfer gesehen haben? Dann muss das Angebot neu freigegeben werden */
export const offerNeedsReview = (before: MarketOfferDraft, after: MarketOfferDraft) =>
  before.name.trim() !== after.name.trim() || before.description.trim() !== after.description.trim() || before.price !== after.price || before.refundPct !== after.refundPct

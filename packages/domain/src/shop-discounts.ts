/*
 * Punkteshop, Paket 5: Rabatte. Drei Formen, alle nur von Superusern verwaltet; nie fällt ein Preis unter den
 * Mindestpreis des Produkts.
 * - Event: Rabatt-Zeitraum in Prozent für Produkte, Tags und Produkttypen (z. B. „alle Abos −20 %“). Laufen mehrere
 *   Events gleichzeitig, gilt der beste Rabatt.
 * - Aktion: begrenztes Angebot für einzelne Produkte mit Sonderpreis oder Prozent, optional mit Stückzahl und Zeitraum.
 *   Treffen Event und Aktion zusammen, gilt der niedrigere Preis.
 * - Gutschein: Code mit Prozent oder festem Betrag, Zeitraum, Einlösungen gesamt und je Mitglied, für alle oder
 *   ausgewählte Mitglieder. Er kommt nach Event bzw. Aktion obendrauf, einer je Kauf.
 * Eine Auswahl (Produkte, Tags, Typen) grenzt ein: leer = alles; mehrere ausgefüllte Felder müssen alle passen.
 */
import { CART_TYPES, type ProductType } from './shop.ts'

export const DISCOUNT_KINDS = ['event', 'offer'] as const
export type DiscountKind = (typeof DISCOUNT_KINDS)[number]

/** Worauf ein Rabatt oder Gutschein wirkt */
export interface DiscountTargets {
  productIds: number[]
  tagIds: number[]
  types: ProductType[]
}

export interface DiscountRule extends DiscountTargets {
  id: number
  kind: DiscountKind
  title: string
  /** Event: immer pct; Aktion: pct oder fester Sonderpreis */
  mode: 'pct' | 'price'
  value: number
  startsAt: Date | null
  endsAt: Date | null
  /** Aktion: Stückzahl (null = unbegrenzt) und schon verkauft */
  stock: number | null
  sold: number
  active: boolean
}

export interface CouponRule extends DiscountTargets {
  id: number
  code: string
  title: string
  mode: 'pct' | 'fixed'
  value: number
  /** Leer = alle Mitglieder, die den Shop nutzen dürfen */
  memberIds: number[]
  startsAt: Date | null
  endsAt: Date | null
  maxTotal: number | null
  maxPerMember: number | null
  used: number
  active: boolean
}

/** Was für den Preis eines Produkts zählt */
export interface PriceTarget {
  id: number
  type: string
  price: number
  minPrice: number | null
  tagIds: readonly number[]
  /** Nebenlaufzeit eines Abos (WUN-35): ein fester Sonderpreis gilt nur für die Hauptlaufzeit, Prozente für alle */
  onlyPct?: boolean
}

export interface PriceResult {
  price: number
  listPrice: number
  /** Gewinnende Regel (Event bzw. Aktion) */
  rule: { id: number, kind: DiscountKind, title: string } | null
}

export const DISCOUNT_LIMITS = { title: 128, targets: 200, pct: 100, value: 1_000_000, code: 32 } as const

export function matchesTargets(t: DiscountTargets, p: PriceTarget): boolean {
  if (t.productIds.length && !t.productIds.includes(p.id)) return false
  if (t.types.length && !t.types.includes(p.type as ProductType)) return false
  if (t.tagIds.length && !t.tagIds.some(x => p.tagIds.includes(x))) return false
  return true
}

export const inWindow = (r: { startsAt: Date | null, endsAt: Date | null }, now: Date) =>
  (!r.startsAt || r.startsAt.getTime() <= now.getTime()) && (!r.endsAt || now.getTime() < r.endsAt.getTime())

/** Läuft der Rabatt gerade (aktiv, im Zeitraum, Aktion nicht ausverkauft)? */
export function discountLive(d: DiscountRule, now: Date): boolean {
  return d.active && inWindow(d, now) && (d.kind !== 'offer' || d.stock == null || d.sold < d.stock)
}

/** Untergrenze: Mindestpreis, aber nie über dem Listenpreis */
export const priceFloor = (p: Pick<PriceTarget, 'price' | 'minPrice'>) => Math.max(0, Math.min(p.price, p.minPrice ?? 0))

const pctOff = (price: number, pct: number) => price - Math.round((price * pct) / 100)

/**
 * Bester Preis eines Produkts: bestes Event (höchster Prozentsatz) gegen Aktion (Sonderpreis), der niedrigere gewinnt,
 * nie unter dem Mindestpreis. `offers: false` lässt Aktionen weg (z. B. bei Abo-Verlängerungen).
 */
export function bestPrice(p: PriceTarget, rules: readonly DiscountRule[], now: Date, opts: { offers?: boolean } = {}): PriceResult {
  const floor = priceFloor(p)
  let best: PriceResult = { price: p.price, listPrice: p.price, rule: null }
  // Dienstleistungen werden verhandelt: kein Rabatt
  if (p.type === 'service') return best
  for (const d of rules) {
    if (!discountLive(d, now) || !matchesTargets(d, p)) continue
    if (d.kind === 'offer' && (opts.offers === false || !d.productIds.includes(p.id))) continue
    if (d.mode === 'price' && p.onlyPct) continue
    const raw = d.kind === 'offer' && d.mode === 'price' ? d.value : pctOff(p.price, d.value)
    const price = Math.max(floor, Math.min(p.price, raw))
    if (price < best.price) best = { price, listPrice: p.price, rule: { id: d.id, kind: d.kind, title: d.title } }
  }
  return best
}

/** Rabatt als kurzer Text: „−20 %“ bzw. „Sonderpreis 80“ */
export function discountText(d: Pick<DiscountRule, 'kind' | 'mode' | 'value'>, currency = 'Credits'): string {
  return d.mode === 'price' ? `Sonderpreis ${d.value.toLocaleString('de-DE')} ${currency}` : `−${d.value} %`
}

/* ------------------------------------------------------------------ Gutschein */

export const normalizeCode = (code: string) => code.trim().toUpperCase().replace(/\s+/g, '')
export const COUPON_CODE_RE = /^[A-Z0-9][A-Z0-9_-]{2,31}$/

/** Darf diese Person den Gutschein jetzt einlösen? (ohne Warenkorb) */
export function couponError(c: CouponRule, memberId: number, usedByMember: number, now: Date): string | null {
  if (!c.active) return 'Dieser Gutschein gilt nicht (mehr).'
  if (c.startsAt && now.getTime() < c.startsAt.getTime()) return 'Dieser Gutschein gilt noch nicht.'
  if (c.endsAt && now.getTime() >= c.endsAt.getTime()) return 'Dieser Gutschein ist abgelaufen.'
  if (c.memberIds.length && !c.memberIds.includes(memberId)) return 'Dieser Gutschein gilt nicht für dich.'
  if (c.maxTotal != null && c.used >= c.maxTotal) return 'Dieser Gutschein ist aufgebraucht.'
  if (c.maxPerMember != null && usedByMember >= c.maxPerMember) return `Du hast diesen Gutschein schon ${usedByMember === 1 ? 'einmal' : `${usedByMember}-mal`} eingelöst.`
  return null
}

export interface CouponLine {
  target: PriceTarget
  /** Preis nach Event bzw. Aktion (0 in der Testphase: gilt nicht) */
  price: number
}

/**
 * Gutschein auf den Warenkorb: Prozent je passender Zeile, fester Betrag über die passenden Zeilen verteilt (teuerste
 * zuerst). Nie unter den Mindestpreis; Zeilen mit Preis 0 (Testphase) bleiben außen vor.
 */
export function applyCoupon(lines: readonly CouponLine[], c: Pick<CouponRule, 'mode' | 'value' | 'productIds' | 'tagIds' | 'types'>): { prices: Record<number, number>, off: number, eligible: number[] } {
  const prices: Record<number, number> = {}
  for (const l of lines) prices[l.target.id] = l.price
  const eligible = lines.filter(l => l.price > 0 && matchesTargets(c, l.target) && l.price > priceFloor(l.target))
  let off = 0
  if (c.mode === 'pct') {
    for (const l of eligible) {
      const cut = Math.min(l.price - priceFloor(l.target), Math.round((l.price * c.value) / 100))
      prices[l.target.id] = l.price - cut
      off += cut
    }
  }
  else {
    let left = c.value
    for (const l of [...eligible].sort((a, b) => b.price - a.price || a.target.id - b.target.id)) {
      const cut = Math.min(left, l.price - priceFloor(l.target))
      prices[l.target.id] = l.price - cut
      off += cut
      left -= cut
      if (left <= 0) break
    }
  }
  return { prices, off, eligible: eligible.map(l => l.target.id) }
}

/* ------------------------------------------------------------------ Eingaben */

export interface DiscountInput extends DiscountTargets {
  kind: DiscountKind
  title: string
  mode: 'pct' | 'price'
  value: number
  startsAt: Date | null
  endsAt: Date | null
  stock: number | null
  active: boolean
}

function targetsError(t: DiscountTargets): string | null {
  if (t.productIds.length + t.tagIds.length + t.types.length > DISCOUNT_LIMITS.targets) return 'Zu viele Produkte, Tags oder Typen.'
  if (t.types.some(x => !CART_TYPES.includes(x) && x !== 'custom')) return 'Rabatte gelten nur für dauerhafte, Abo-, saisonale und individuelle Produkte.'
  return null
}

export function discountError(d: DiscountInput): string | null {
  if (!d.title.trim()) return 'Bitte einen Namen angeben.'
  if (d.title.length > DISCOUNT_LIMITS.title) return 'Der Name ist zu lang.'
  if (d.startsAt && d.endsAt && d.endsAt.getTime() <= d.startsAt.getTime()) return 'Das Ende muss nach dem Beginn liegen.'
  if (d.kind === 'event') {
    if (d.mode !== 'pct') return 'Ein Event gibt einen Rabatt in Prozent.'
    if (!d.startsAt || !d.endsAt) return 'Ein Event braucht Beginn und Ende.'
    if (d.stock != null) return 'Eine Stückzahl gibt es nur bei Aktionen.'
  }
  else {
    if (!d.productIds.length) return 'Eine Aktion braucht mindestens ein Produkt.'
    if (d.stock != null && (!Number.isInteger(d.stock) || d.stock < 1)) return 'Die Stückzahl muss mindestens 1 sein.'
  }
  if (d.mode === 'pct' && (d.value < 1 || d.value > DISCOUNT_LIMITS.pct)) return 'Der Rabatt muss zwischen 1 und 100 % liegen.'
  if (d.mode === 'price' && (d.value < 0 || d.value > DISCOUNT_LIMITS.value)) return 'Ungültiger Sonderpreis.'
  return targetsError(d)
}

export interface CouponInput extends DiscountTargets {
  code: string
  title: string
  mode: 'pct' | 'fixed'
  value: number
  memberIds: number[]
  startsAt: Date | null
  endsAt: Date | null
  maxTotal: number | null
  maxPerMember: number | null
  active: boolean
}

export function couponInputError(c: CouponInput): string | null {
  if (!COUPON_CODE_RE.test(normalizeCode(c.code))) return 'Der Code braucht 3 bis 32 Zeichen: Buchstaben, Ziffern, _ und -.'
  if (c.title.length > DISCOUNT_LIMITS.title) return 'Der Name ist zu lang.'
  if (c.mode === 'pct' && (c.value < 1 || c.value > DISCOUNT_LIMITS.pct)) return 'Der Rabatt muss zwischen 1 und 100 % liegen.'
  if (c.mode === 'fixed' && (c.value < 1 || c.value > DISCOUNT_LIMITS.value)) return 'Der Betrag muss mindestens 1 sein.'
  if (c.startsAt && c.endsAt && c.endsAt.getTime() <= c.startsAt.getTime()) return 'Das Ende muss nach dem Beginn liegen.'
  if (c.maxTotal != null && c.maxTotal < 1) return 'Einlösungen gesamt: mindestens 1 oder leer.'
  if (c.maxPerMember != null && c.maxPerMember < 1) return 'Einlösungen je Mitglied: mindestens 1 oder leer.'
  if (c.memberIds.length > 500) return 'Zu viele Mitglieder.'
  return targetsError(c)
}

/** Zustand eines Rabatts bzw. Gutscheins für die Verwaltung */
export function discountState(r: { active: boolean, startsAt: Date | null, endsAt: Date | null }, now: Date, soldOut = false): 'off' | 'planned' | 'live' | 'ended' | 'soldout' {
  if (!r.active) return 'off'
  if (r.endsAt && now.getTime() >= r.endsAt.getTime()) return 'ended'
  if (r.startsAt && now.getTime() < r.startsAt.getTime()) return 'planned'
  return soldOut ? 'soldout' : 'live'
}

export const DISCOUNT_STATE_LABELS: Readonly<Record<ReturnType<typeof discountState>, string>> = {
  off: 'Aus', planned: 'Geplant', live: 'Läuft', ended: 'Vorbei', soldout: 'Ausverkauft',
}

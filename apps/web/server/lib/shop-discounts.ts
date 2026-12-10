/**
 * Punkteshop, Paket 5: Events und Aktionen (Rabatte) und Gutscheine. Verwaltung nur für Superuser (Adminpanel › Shop ›
 * Aktionen & Gutscheine). Preise rechnet @eudef/domain shop-discounts.ts; hier stehen Laden, Speichern und der Preis
 * eines Warenkorbs mit Gutschein. Gekauft wird in shop.ts (checkout) unter Sperre von Aktion und Gutschein.
 */
import { and, asc, desc, eq, gt, inArray, isNull, or, schema as s, sql } from '@eudef/db'
import {
  applyCoupon, bestPrice, type CouponInput, couponError, couponInputError, type CouponRule, discountError, type DiscountInput, type DiscountRule,
  discountState, type PriceResult, type PriceTarget, normalizeCode, type ProductType, trialApplies,
} from '@eudef/domain'
import { loadCreditsSettings } from './credits.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'

type DiscountRow = typeof s.shopDiscount.$inferSelect
type CouponRow = typeof s.shopCoupon.$inferSelect
/** Produkt, ggf. in einer Abo-Nebenlaufzeit (applyTerm: Preis und Tage der Laufzeit, onlyPct) */
type ProductRow = typeof s.shopProduct.$inferSelect & { onlyPct?: boolean }

export const ruleOf = (r: DiscountRow): DiscountRule => ({
  id: r.id, kind: r.kind, title: r.title, mode: r.mode, value: r.value, productIds: r.productIds ?? [], tagIds: r.tagIds ?? [],
  types: (r.types ?? []) as ProductType[], startsAt: r.startsAt, endsAt: r.endsAt, stock: r.stock, sold: r.sold, active: r.active,
})
export const couponOf = (r: CouponRow): CouponRule => ({
  id: r.id, code: r.code, title: r.title, mode: r.mode, value: r.value, productIds: r.productIds ?? [], tagIds: r.tagIds ?? [],
  types: (r.types ?? []) as ProductType[], memberIds: r.memberIds ?? [], startsAt: r.startsAt, endsAt: r.endsAt, maxTotal: r.maxTotal,
  maxPerMember: r.maxPerMember, used: r.used, active: r.active,
})

/** Aktive, nicht abgelaufene Rabatte (Zeitraum und Stückzahl prüft bestPrice) */
export async function loadDiscounts(db: Db, now = new Date()): Promise<DiscountRule[]> {
  const rows = await db.select().from(s.shopDiscount).where(and(eq(s.shopDiscount.active, true), or(isNull(s.shopDiscount.endsAt), gt(s.shopDiscount.endsAt, now))))
  return rows.map(ruleOf)
}

/** Tags je Produkt für die Rabatt-Auswahl */
export async function tagsOf(db: Db, ids: readonly number[]): Promise<Map<number, number[]>> {
  const map = new Map<number, number[]>()
  if (!ids.length) return map
  const rows = await db.select().from(s.shopProductTag).where(inArray(s.shopProductTag.productId, [...ids]))
  for (const r of rows) map.set(r.productId, [...map.get(r.productId) ?? [], r.tagId])
  return map
}

/** `onlyPct`: Abo in einer Nebenlaufzeit (applyTerm), dort gilt kein fester Sonderpreis */
export const targetOf = (p: Pick<ProductRow, 'id' | 'type' | 'price' | 'minPrice'> & { onlyPct?: boolean }, tags: Map<number, number[]>): PriceTarget =>
  ({ id: p.id, type: p.type, price: p.price, minPrice: p.minPrice, tagIds: tags.get(p.id) ?? [], onlyPct: p.onlyPct })

/** Preise mehrerer Produkte nach Events und Aktionen */
export async function pricesOf(db: Db, products: readonly ProductRow[], now = new Date(), opts: { offers?: boolean, rules?: DiscountRule[] } = {}): Promise<Map<number, PriceResult>> {
  const [rules, tags] = await Promise.all([opts.rules ?? loadDiscounts(db, now), tagsOf(db, products.map(p => p.id))])
  return new Map(products.map(p => [p.id, bestPrice(targetOf(p, tags), rules, now, { offers: opts.offers })]))
}

/** Preis eines Produkts nach Events (ohne Aktionen), z. B. für Abo-Verlängerung und individuelle Items */
export async function eventPrice(db: Db, p: ProductRow, now = new Date()): Promise<PriceResult> {
  return (await pricesOf(db, [p], now, { offers: false })).get(p.id)!
}

/** Rabatt-Text für Kaufprotokoll und Bibliothek: „Event Black Friday“, „Aktion Nur 10 Stück“, „Gutschein WINTER“ */
export function discountNote(res: PriceResult, coupon: { code: string } | null, couponOff: number): string {
  const parts = [res.rule ? `${res.rule.kind === 'event' ? 'Event' : 'Aktion'} ${res.rule.title}` : '', coupon && couponOff > 0 ? `Gutschein ${coupon.code}` : '']
  return parts.filter(Boolean).join(', ').slice(0, 160)
}

/* ------------------------------------------------------------------ Warenkorb */

export interface CartPricing {
  /** Endpreis je Produkt (ohne Testphase) */
  prices: Record<number, number>
  /** Je Produkt: Listenpreis, Preis nach Event/Aktion, Gutschein-Abzug, Text */
  lines: Map<number, { listPrice: number, base: PriceResult, couponOff: number, note: string }>
  coupon: { id: number, code: string, title: string, off: number } | null
  couponError: string | null
  /** Gutschein gibt es und die Person darf ihn jetzt einlösen (auch wenn er auf nichts im Warenkorb passt) */
  couponValid: boolean
  /** Ersparnis gegenüber den Listenpreisen (ohne Testphase) */
  discount: number
}

/**
 * Preise eines Warenkorbs: Event bzw. Aktion je Produkt, danach der Gutschein. `items` = bisherige Items der Person
 * (für die Testphase: dort ist der Preis 0 und der Gutschein gilt nicht).
 */
export async function priceCart(db: Db, memberId: number, products: readonly ProductRow[], items: readonly { productId: number, status: string, trial: boolean }[], code: string | null, now = new Date()): Promise<CartPricing> {
  const [rules, tags] = await Promise.all([loadDiscounts(db, now), tagsOf(db, products.map(p => p.id))])
  const trial = new Set(products.filter(p => trialApplies(p, items)).map(p => p.id))
  // Aktionen mit Stückzahl: mehr Zeilen als Reststücke bekommen den Sonderpreis nicht
  const base = new Map<number, PriceResult>()
  const used = new Map<number, number>()
  for (const p of products) {
    let pool = rules
    let res = bestPrice(targetOf(p, tags), pool, now)
    while (res.rule?.kind === 'offer' && !trial.has(p.id)) {
      const r = rules.find(x => x.id === res.rule!.id)!
      const n = used.get(r.id) ?? 0
      if (r.stock == null || n < r.stock - r.sold) {
        used.set(r.id, n + 1)
        break
      }
      pool = pool.filter(x => x.id !== r.id)
      res = bestPrice(targetOf(p, tags), pool, now)
    }
    base.set(p.id, res)
  }
  const prices: Record<number, number> = {}
  for (const p of products) prices[p.id] = base.get(p.id)!.price
  let coupon: CartPricing['coupon'] = null
  let couponErr: string | null = null
  let couponValid = false
  let cut: Record<number, number> = {}
  if (code) {
    const c = await findCoupon(db, code)
    if (!c) couponErr = 'Diesen Gutschein gibt es nicht.'
    else {
      const used = await couponUsedBy(db, c.id, memberId)
      couponErr = couponError(couponOf(c), memberId, used, now)
      couponValid = !couponErr
      if (!couponErr) {
        const res = applyCoupon(products.filter(p => !trial.has(p.id)).map(p => ({ target: targetOf(p, tags), price: prices[p.id]! })), couponOf(c))
        if (!res.off) couponErr = 'Der Gutschein gilt für nichts im Warenkorb.'
        else {
          cut = Object.fromEntries(products.map(p => [p.id, prices[p.id]! - (res.prices[p.id] ?? prices[p.id]!)]))
          Object.assign(prices, res.prices)
          coupon = { id: c.id, code: c.code, title: c.title, off: res.off }
        }
      }
    }
  }
  const lines = new Map(products.map((p) => {
    const b = base.get(p.id)!
    const off = cut[p.id] ?? 0
    return [p.id, { listPrice: p.price, base: b, couponOff: off, note: discountNote(b, coupon, off) }]
  }))
  const discount = products.filter(p => !trial.has(p.id)).reduce((a, p) => a + p.price - prices[p.id]!, 0)
  return { prices, lines, coupon, couponError: couponErr, couponValid, discount }
}

export async function findCoupon(db: Db, code: string): Promise<CouponRow | null> {
  const c = normalizeCode(code)
  if (!c) return null
  const [row] = await db.select().from(s.shopCoupon).where(eq(s.shopCoupon.code, c)).limit(1)
  return row ?? null
}

export async function couponUsedBy(db: Db, couponId: number, memberId: number): Promise<number> {
  const [r] = await db.select({ n: sql<number>`COUNT(*)`.mapWith(Number) }).from(s.shopCouponRedemption)
    .where(and(eq(s.shopCouponRedemption.couponId, couponId), eq(s.shopCouponRedemption.memberId, memberId)))
  return r?.n ?? 0
}

/* ------------------------------------------------------------------ Verwaltung (nur Superuser) */

export async function discountsAdmin(db: Db, now = new Date()) {
  const [credits, discounts, coupons, products, tags, members, redemptions] = await Promise.all([
    loadCreditsSettings(db),
    db.select().from(s.shopDiscount).orderBy(desc(s.shopDiscount.createdAt)),
    db.select().from(s.shopCoupon).orderBy(desc(s.shopCoupon.createdAt)),
    db.select({ id: s.shopProduct.id, name: s.shopProduct.name, type: s.shopProduct.type, price: s.shopProduct.price, minPrice: s.shopProduct.minPrice, status: s.shopProduct.status })
      .from(s.shopProduct).orderBy(asc(s.shopProduct.name)),
    db.select({ id: s.shopTag.id, name: s.shopTag.name }).from(s.shopTag).orderBy(asc(s.shopTag.sort), asc(s.shopTag.name)),
    db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn))).orderBy(asc(s.member.callsign)),
    db.select({
      id: s.shopCouponRedemption.id, couponId: s.shopCouponRedemption.couponId, memberId: s.shopCouponRedemption.memberId, callsign: s.member.callsign,
      amount: s.shopCouponRedemption.amount, purchaseId: s.shopCouponRedemption.purchaseId, at: s.shopCouponRedemption.createdAt,
    }).from(s.shopCouponRedemption).leftJoin(s.member, eq(s.member.id, s.shopCouponRedemption.memberId)).orderBy(desc(s.shopCouponRedemption.createdAt)).limit(500),
  ])
  return {
    currency: credits.currency,
    products: products.filter(p => p.type !== 'service'),
    tags,
    members,
    discounts: discounts.map(d => ({
      ...ruleOf(d), startsAt: d.startsAt?.toISOString() ?? null, endsAt: d.endsAt?.toISOString() ?? null,
      state: discountState(d, now, d.kind === 'offer' && d.stock != null && d.sold >= d.stock),
    })),
    coupons: coupons.map(c => ({
      ...couponOf(c), startsAt: c.startsAt?.toISOString() ?? null, endsAt: c.endsAt?.toISOString() ?? null,
      state: discountState(c, now, c.maxTotal != null && c.used >= c.maxTotal),
      redemptions: redemptions.filter(r => r.couponId === c.id).map(r => ({ ...r, callsign: r.callsign ?? 'gelöscht', at: r.at.toISOString() })),
    })),
  }
}

async function checkTargets(db: Db, t: { productIds: number[], tagIds: number[] }) {
  if (t.productIds.length) {
    const rows = await db.select({ id: s.shopProduct.id, type: s.shopProduct.type }).from(s.shopProduct).where(inArray(s.shopProduct.id, t.productIds))
    if (rows.length !== t.productIds.length) throw new ServiceError('Ein gewähltes Produkt gibt es nicht mehr.', 400)
    if (rows.some(r => r.type === 'service')) throw new ServiceError('Dienstleistungen werden verhandelt und bekommen keinen Rabatt.', 400)
  }
  if (t.tagIds.length) {
    const rows = await db.select({ id: s.shopTag.id }).from(s.shopTag).where(inArray(s.shopTag.id, t.tagIds))
    if (rows.length !== t.tagIds.length) throw new ServiceError('Ein gewählter Tag gibt es nicht mehr.', 400)
  }
}

const uniq = <T>(xs: readonly T[]) => [...new Set(xs)]

export async function saveDiscount(db: Db, actor: Actor, id: number | null, input: DiscountInput) {
  const d: DiscountInput = { ...input, title: input.title.trim(), productIds: uniq(input.productIds), tagIds: uniq(input.tagIds), types: uniq(input.types) }
  if (d.kind === 'event') d.mode = 'pct'
  const err = discountError(d)
  if (err) throw new ServiceError(err, 400)
  await checkTargets(db, d)
  const values = {
    kind: d.kind, title: d.title, mode: d.mode, value: d.value, productIds: d.productIds, tagIds: d.tagIds, types: d.types, startsAt: d.startsAt,
    endsAt: d.endsAt, stock: d.kind === 'offer' ? d.stock : null, active: d.active,
  }
  let did = id
  if (did == null) {
    const [ins] = await db.insert(s.shopDiscount).values({ ...values, createdById: actor.id })
    did = (ins as unknown as { insertId: number }).insertId
  }
  else {
    const [before] = await db.select({ id: s.shopDiscount.id, kind: s.shopDiscount.kind }).from(s.shopDiscount).where(eq(s.shopDiscount.id, did)).limit(1)
    if (!before) throw new ServiceError('Diesen Rabatt gibt es nicht mehr.', 404)
    if (before.kind !== d.kind) throw new ServiceError('Aus einem Event wird keine Aktion (und umgekehrt). Bitte neu anlegen.', 400)
    await db.update(s.shopDiscount).set(values).where(eq(s.shopDiscount.id, did))
  }
  await db.insert(s.auditLog).values({ actorId: actor.id, action: id == null ? 'shop.discount.create' : 'shop.discount.update', entity: 'shop_discount', entityId: String(did), data: { ...values } })
  return { id: did }
}

export async function deleteDiscount(db: Db, actor: Actor, id: number) {
  const [row] = await db.select().from(s.shopDiscount).where(eq(s.shopDiscount.id, id)).limit(1)
  if (!row) throw new ServiceError('Diesen Rabatt gibt es nicht mehr.', 404)
  await db.delete(s.shopDiscount).where(eq(s.shopDiscount.id, id))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'shop.discount.delete', entity: 'shop_discount', entityId: String(id), data: { title: row.title, kind: row.kind, sold: row.sold } })
  return { ok: true }
}

export async function saveCoupon(db: Db, actor: Actor, id: number | null, input: CouponInput) {
  const c: CouponInput = { ...input, code: normalizeCode(input.code), title: input.title.trim(), productIds: uniq(input.productIds), tagIds: uniq(input.tagIds), types: uniq(input.types), memberIds: uniq(input.memberIds) }
  const err = couponInputError(c)
  if (err) throw new ServiceError(err, 400)
  await checkTargets(db, c)
  if (c.memberIds.length) {
    const rows = await db.select({ id: s.member.id }).from(s.member).where(inArray(s.member.id, c.memberIds))
    if (rows.length !== c.memberIds.length) throw new ServiceError('Ein gewähltes Mitglied gibt es nicht mehr.', 400)
  }
  const [dupe] = await db.select({ id: s.shopCoupon.id }).from(s.shopCoupon).where(eq(s.shopCoupon.code, c.code)).limit(1)
  if (dupe && dupe.id !== id) throw new ServiceError(`Den Code „${c.code}“ gibt es schon.`, 409)
  const values = {
    code: c.code, title: c.title, mode: c.mode, value: c.value, productIds: c.productIds, tagIds: c.tagIds, types: c.types, memberIds: c.memberIds,
    startsAt: c.startsAt, endsAt: c.endsAt, maxTotal: c.maxTotal, maxPerMember: c.maxPerMember, active: c.active,
  }
  let cid = id
  if (cid == null) {
    const [ins] = await db.insert(s.shopCoupon).values({ ...values, createdById: actor.id })
    cid = (ins as unknown as { insertId: number }).insertId
  }
  else {
    const [before] = await db.select({ id: s.shopCoupon.id }).from(s.shopCoupon).where(eq(s.shopCoupon.id, cid)).limit(1)
    if (!before) throw new ServiceError('Diesen Gutschein gibt es nicht mehr.', 404)
    await db.update(s.shopCoupon).set(values).where(eq(s.shopCoupon.id, cid))
  }
  await db.insert(s.auditLog).values({ actorId: actor.id, action: id == null ? 'shop.coupon.create' : 'shop.coupon.update', entity: 'shop_coupon', entityId: String(cid), data: { ...values } })
  return { id: cid }
}

/** Gutschein löschen geht nur ohne Einlösungen; sonst abschalten (die Einlösungen bleiben nachvollziehbar) */
export async function deleteCoupon(db: Db, actor: Actor, id: number) {
  const [row] = await db.select().from(s.shopCoupon).where(eq(s.shopCoupon.id, id)).limit(1)
  if (!row) throw new ServiceError('Diesen Gutschein gibt es nicht mehr.', 404)
  if (row.used > 0) throw new ServiceError('Der Gutschein wurde schon eingelöst. Bitte abschalten statt löschen.', 409)
  await db.delete(s.shopCoupon).where(eq(s.shopCoupon.id, id))
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'shop.coupon.delete', entity: 'shop_coupon', entityId: String(id), data: { code: row.code } })
  return { ok: true }
}

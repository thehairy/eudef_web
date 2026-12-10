/**
 * Punkteshop, Paket 6: erweiterte Statistik (Adminpanel › Shop › Credits › Statistik, nur Superuser). Ergänzt die
 * Grundstatistik (credit-rules.ts creditStats) um Verteilung der Kontostände, meistgekaufte Produkte, Umsatz nach Bereich
 * (Katalog, Anfragen, Marktplatz, Geschenke, Gutscheine), den Verlauf des Inflationsindex und die letzten Preisänderungen.
 * Zeitraum: die letzten 12 Monate.
 */
import { and, desc, eq, gte, inArray, isNotNull, ne, schema as s, sql } from '@eudef/db'
import { balanceBuckets, bpToIndex, gini, periodLabel, topShare } from '@eudef/domain'
import { liveIndex } from './credit-regulators.ts'
import type { Db } from './people.ts'

export async function extendedCreditStats(db: Db, now = new Date()) {
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1))
  const sum = (col: Parameters<typeof sql>[1]) => sql<number>`COALESCE(SUM(${col}), 0)`.mapWith(Number)
  const count = sql<number>`COUNT(*)`.mapWith(Number)
  const [balances, top, requests, market, disputes, gifts, coupons, periods, changes, live] = await Promise.all([
    db.select({ balance: s.creditBalance.balance }).from(s.creditBalance),
    db.select({ productId: s.shopPurchaseItem.productId, name: sql<string>`MAX(${s.shopPurchaseItem.name})`, n: count, credits: sum(s.shopPurchaseItem.price) })
      .from(s.shopPurchaseItem)
      .where(and(gte(s.shopPurchaseItem.createdAt, from), ne(s.shopPurchaseItem.status, 'rejected')))
      .groupBy(s.shopPurchaseItem.productId)
      .orderBy(desc(count), desc(sum(s.shopPurchaseItem.price))).limit(10),
    db.select({ kind: s.shopRequest.kind, n: count, paid: sum(sql`${s.shopRequest.paid} - ${s.shopRequest.refunded}`) }).from(s.shopRequest)
      .where(and(eq(s.shopRequest.market, false), eq(s.shopRequest.status, 'done'), gte(s.shopRequest.updatedAt, from))).groupBy(s.shopRequest.kind),
    db.select({ n: count, paid: sum(s.shopRequest.paid), payout: sum(s.shopRequest.payout), fee: sum(s.shopRequest.marketFee) }).from(s.shopRequest)
      .where(and(eq(s.shopRequest.market, true), eq(s.shopRequest.status, 'done'), gte(s.shopRequest.updatedAt, from))),
    db.select({ n: count }).from(s.shopRequest).where(and(eq(s.shopRequest.market, true), isNotNull(s.shopRequest.disputeAt), gte(s.shopRequest.disputeAt, from))),
    db.select({ kind: s.shopGift.kind, n: count, amount: sum(s.shopGift.amount), fee: sum(s.shopGift.fee) }).from(s.shopGift)
      .where(and(eq(s.shopGift.status, 'accepted'), gte(s.shopGift.createdAt, from))).groupBy(s.shopGift.kind),
    db.select({ n: count, amount: sum(s.shopCouponRedemption.amount) }).from(s.shopCouponRedemption).where(gte(s.shopCouponRedemption.createdAt, from)),
    db.select().from(s.creditPeriod).orderBy(desc(s.creditPeriod.period)).limit(12),
    db.select({
      id: s.shopPriceChange.id, productId: s.shopPriceChange.productId, name: s.shopProduct.name, oldPrice: s.shopPriceChange.oldPrice,
      newPrice: s.shopPriceChange.newPrice, source: s.shopPriceChange.source, indexBp: s.shopPriceChange.indexBp, by: s.member.callsign, at: s.shopPriceChange.at,
    }).from(s.shopPriceChange)
      .innerJoin(s.shopProduct, eq(s.shopProduct.id, s.shopPriceChange.productId))
      .leftJoin(s.member, eq(s.member.id, s.shopPriceChange.actorId))
      .orderBy(desc(s.shopPriceChange.at), desc(s.shopPriceChange.id)).limit(15),
    liveIndex(db),
  ])
  const values = balances.map(b => b.balance)
  // Katalog: Käufe aus dem Warenkorb (ohne Geschenke, die zählen unter Geschenke)
  const [catalog] = await db.select({ n: count, credits: sum(s.shopPurchaseItem.price) }).from(s.shopPurchaseItem)
    .where(and(gte(s.shopPurchaseItem.createdAt, from), ne(s.shopPurchaseItem.status, 'rejected'), sql`${s.shopPurchaseItem.giftId} IS NULL`,
      inArray(s.shopPurchaseItem.type, ['permanent', 'subscription', 'seasonal'])))
  const giftOf = (k: 'credits' | 'item') => gifts.find(g => g.kind === k) ?? { n: 0, amount: 0, fee: 0 }
  const reqOf = (k: 'custom' | 'service') => requests.find(r => r.kind === k) ?? { n: 0, paid: 0 }
  return {
    distribution: { buckets: balanceBuckets(values), gini: gini(values), top10Share: topShare(values) },
    topProducts: top.map(t => ({ productId: t.productId, name: t.name, n: t.n, credits: t.credits })),
    turnover: {
      catalog: { n: catalog?.n ?? 0, credits: catalog?.credits ?? 0 },
      custom: reqOf('custom'),
      service: reqOf('service'),
      market: { n: market[0]?.n ?? 0, paid: market[0]?.paid ?? 0, payout: market[0]?.payout ?? 0, fee: market[0]?.fee ?? 0, disputes: disputes[0]?.n ?? 0 },
      giftCredits: giftOf('credits'),
      giftItems: giftOf('item'),
      coupons: { n: coupons[0]?.n ?? 0, amount: coupons[0]?.amount ?? 0 },
    },
    index: {
      live: live.index,
      product: live.product,
      power: live.power,
      history: [...periods].reverse().map(p => ({
        period: p.period, label: periodLabel(p.period), index: p.indexBp != null ? bpToIndex(p.indexBp) : null, total: p.total, accounts: p.accounts,
        median: p.median, decay: p.decaySum, interest: p.interestSum, priceChanges: p.priceChanges,
      })),
    },
    priceChanges: changes.map(c => ({ ...c, index: c.indexBp != null ? bpToIndex(c.indexBp) : null })),
  }
}

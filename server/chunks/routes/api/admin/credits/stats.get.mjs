import { cc as creditBalance, cd as shopPurchaseItem, ce as shopRequest, cf as shopGift, cg as shopCouponRedemption, ch as creditPeriod, ci as shopPriceChange, aj as member, cj as shopProduct, ck as liveIndex, cl as bpToIndex, cm as periodLabel, cn as topShare, co as gini, cp as balanceBuckets, d as defineEventHandler, u as useDb, cq as creditStats } from '../../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../../_/service.mjs';
import { sql, and, gte, ne, desc, eq, isNotNull, inArray } from 'drizzle-orm';
import 'unhead/server';
import '../../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import 'node:fs/promises';
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

async function extendedCreditStats(db, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p;
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const sum = (col) => sql`COALESCE(SUM(${col}), 0)`.mapWith(Number);
  const count = sql`COUNT(*)`.mapWith(Number);
  const [balances, top, requests, market, disputes, gifts, coupons, periods, changes, live] = await Promise.all([
    db.select({ balance: creditBalance.balance }).from(creditBalance),
    db.select({ productId: shopPurchaseItem.productId, name: sql`MAX(${shopPurchaseItem.name})`, n: count, credits: sum(shopPurchaseItem.price) }).from(shopPurchaseItem).where(and(gte(shopPurchaseItem.createdAt, from), ne(shopPurchaseItem.status, "rejected"))).groupBy(shopPurchaseItem.productId).orderBy(desc(count), desc(sum(shopPurchaseItem.price))).limit(10),
    db.select({ kind: shopRequest.kind, n: count, paid: sum(sql`${shopRequest.paid} - ${shopRequest.refunded}`) }).from(shopRequest).where(and(eq(shopRequest.market, false), eq(shopRequest.status, "done"), gte(shopRequest.updatedAt, from))).groupBy(shopRequest.kind),
    db.select({ n: count, paid: sum(shopRequest.paid), payout: sum(shopRequest.payout), fee: sum(shopRequest.marketFee) }).from(shopRequest).where(and(eq(shopRequest.market, true), eq(shopRequest.status, "done"), gte(shopRequest.updatedAt, from))),
    db.select({ n: count }).from(shopRequest).where(and(eq(shopRequest.market, true), isNotNull(shopRequest.disputeAt), gte(shopRequest.disputeAt, from))),
    db.select({ kind: shopGift.kind, n: count, amount: sum(shopGift.amount), fee: sum(shopGift.fee) }).from(shopGift).where(and(eq(shopGift.status, "accepted"), gte(shopGift.createdAt, from))).groupBy(shopGift.kind),
    db.select({ n: count, amount: sum(shopCouponRedemption.amount) }).from(shopCouponRedemption).where(gte(shopCouponRedemption.createdAt, from)),
    db.select().from(creditPeriod).orderBy(desc(creditPeriod.period)).limit(12),
    db.select({
      id: shopPriceChange.id,
      productId: shopPriceChange.productId,
      name: shopProduct.name,
      oldPrice: shopPriceChange.oldPrice,
      newPrice: shopPriceChange.newPrice,
      source: shopPriceChange.source,
      indexBp: shopPriceChange.indexBp,
      by: member.callsign,
      at: shopPriceChange.at
    }).from(shopPriceChange).innerJoin(shopProduct, eq(shopProduct.id, shopPriceChange.productId)).leftJoin(member, eq(member.id, shopPriceChange.actorId)).orderBy(desc(shopPriceChange.at), desc(shopPriceChange.id)).limit(15),
    liveIndex(db)
  ]);
  const values = balances.map((b) => b.balance);
  const [catalog] = await db.select({ n: count, credits: sum(shopPurchaseItem.price) }).from(shopPurchaseItem).where(and(
    gte(shopPurchaseItem.createdAt, from),
    ne(shopPurchaseItem.status, "rejected"),
    sql`${shopPurchaseItem.giftId} IS NULL`,
    inArray(shopPurchaseItem.type, ["permanent", "subscription", "seasonal"])
  ));
  const giftOf = (k) => {
    var _a2;
    return (_a2 = gifts.find((g) => g.kind === k)) != null ? _a2 : { n: 0, amount: 0, fee: 0 };
  };
  const reqOf = (k) => {
    var _a2;
    return (_a2 = requests.find((r) => r.kind === k)) != null ? _a2 : { n: 0, paid: 0 };
  };
  return {
    distribution: { buckets: balanceBuckets(values), gini: gini(values), top10Share: topShare(values) },
    topProducts: top.map((t) => ({ productId: t.productId, name: t.name, n: t.n, credits: t.credits })),
    turnover: {
      catalog: { n: (_a = catalog == null ? void 0 : catalog.n) != null ? _a : 0, credits: (_b = catalog == null ? void 0 : catalog.credits) != null ? _b : 0 },
      custom: reqOf("custom"),
      service: reqOf("service"),
      market: { n: (_d = (_c = market[0]) == null ? void 0 : _c.n) != null ? _d : 0, paid: (_f = (_e = market[0]) == null ? void 0 : _e.paid) != null ? _f : 0, payout: (_h = (_g = market[0]) == null ? void 0 : _g.payout) != null ? _h : 0, fee: (_j = (_i = market[0]) == null ? void 0 : _i.fee) != null ? _j : 0, disputes: (_l = (_k = disputes[0]) == null ? void 0 : _k.n) != null ? _l : 0 },
      giftCredits: giftOf("credits"),
      giftItems: giftOf("item"),
      coupons: { n: (_n = (_m = coupons[0]) == null ? void 0 : _m.n) != null ? _n : 0, amount: (_p = (_o = coupons[0]) == null ? void 0 : _o.amount) != null ? _p : 0 }
    },
    index: {
      live: live.index,
      product: live.product,
      power: live.power,
      history: [...periods].reverse().map((p) => ({
        period: p.period,
        label: periodLabel(p.period),
        index: p.indexBp != null ? bpToIndex(p.indexBp) : null,
        total: p.total,
        accounts: p.accounts,
        median: p.median,
        decay: p.decaySum,
        interest: p.interestSum,
        priceChanges: p.priceChanges
      }))
    },
    priceChanges: changes.map((c) => ({ ...c, index: c.indexBp != null ? bpToIndex(c.indexBp) : null }))
  };
}

const stats_get = defineEventHandler(async (event) => {
  await requireSuperuser(event);
  const db = useDb();
  const [base, extra] = await Promise.all([creditStats(db), extendedCreditStats(db)]);
  return { ...base, extra };
});

export { stats_get as default };
//# sourceMappingURL=stats.get.mjs.map

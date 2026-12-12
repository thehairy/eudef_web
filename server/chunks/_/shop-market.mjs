import { fC as loadShopSettings, bT as loadCreditsSettings, cj as shopProduct, ce as shopRequest, fD as CLOSED_REQUEST_STATUSES, fE as MARKET_MEDIATORS, fF as escrowOf, fG as requestStatusLabel, aj as member, fH as productVisible, eI as today, fI as marketStatusLabel, F as ServiceError, L as auditLog, fJ as shopNotify, fK as requestOf, fL as requestView, fM as move, fN as addEntry, fO as tell, fP as formatCredits, fQ as splitEscrow, fR as settleMarket, fS as logPurchase, fT as shopCartItem, fU as marketOfferError, fV as offerNeedsReview, fW as actOnRequest, fX as resolveAudience, fY as notifyMembers } from '../nitro/nitro.mjs';
import { isNotNull, desc, eq, and, sql, inArray } from 'drizzle-orm';

const OFFERS_LINK = "/portal/bibliothek?reiter=marktplatz";
const REVIEW_LINK = "/portal/admin/marktplatz?reiter=freigaben";
const draftOf = (p) => ({ name: p.name, description: p.description, price: p.price, refundPct: p.planningRefundPct });
async function namesOf(db, ids) {
  const list = [...new Set(ids.filter((x) => x != null))];
  const rows = list.length ? await db.select({ id: member.id, callsign: member.callsign }).from(member).where(inArray(member.id, list)) : [];
  return new Map(rows.map((r) => [r.id, r.callsign]));
}
async function requestCounts(db, productIds) {
  if (!productIds.length) return /* @__PURE__ */ new Map();
  const rows = await db.select({
    productId: shopRequest.productId,
    total: sql`COUNT(*)`.mapWith(Number),
    open: sql`SUM(${shopRequest.status} NOT IN ('done', 'rejected', 'cancelled'))`.mapWith(Number)
  }).from(shopRequest).where(inArray(shopRequest.productId, productIds)).groupBy(shopRequest.productId);
  return new Map(rows.map((r) => {
    var _a;
    return [r.productId, { open: (_a = r.open) != null ? _a : 0, total: r.total }];
  }));
}
function offerOut(p, counts, names) {
  var _a, _b, _c, _d, _e;
  return {
    id: p.id,
    ...draftOf(p),
    active: p.status === "active",
    marketStatus: p.marketStatus,
    marketStatusLabel: marketStatusLabel(p.marketStatus),
    marketNote: p.marketNote,
    visible: productVisible(p, today()),
    seller: p.sellerId ? { id: p.sellerId, callsign: (_a = names.get(p.sellerId)) != null ? _a : "gel\xF6scht" } : null,
    reviewedBy: p.marketReviewedById ? (_b = names.get(p.marketReviewedById)) != null ? _b : "gel\xF6scht" : null,
    reviewedAt: (_d = (_c = p.marketReviewedAt) == null ? void 0 : _c.toISOString()) != null ? _d : null,
    requests: (_e = counts.get(p.id)) != null ? _e : { open: 0, total: 0 },
    updatedAt: p.updatedAt.toISOString()
  };
}
async function marketTerms(db) {
  const [st, credits] = await Promise.all([loadShopSettings(db), loadCreditsSettings(db)]);
  return { currency: credits.currency, feePct: st.marketFeePct, maxPrice: st.marketMaxPrice, rules: st.marketRules };
}
async function myOffers(db, viewer) {
  const [terms, rows] = await Promise.all([
    marketTerms(db),
    db.select().from(shopProduct).where(eq(shopProduct.sellerId, viewer.id)).orderBy(desc(shopProduct.updatedAt))
  ]);
  const [counts, names] = await Promise.all([requestCounts(db, rows.map((p) => p.id)), namesOf(db, rows.flatMap((p) => [p.sellerId, p.marketReviewedById]))]);
  return {
    ...terms,
    canOffer: viewer.isSuperuser || viewer.permissions.includes("shop.market"),
    offers: rows.map((p) => offerOut(p, counts, names))
  };
}
async function ownOffer(db, viewer, id) {
  const [p] = await db.select().from(shopProduct).where(eq(shopProduct.id, id)).limit(1);
  if (!p || p.sellerId !== viewer.id || p.marketStatus == null) throw new ServiceError("Dieses Angebot gibt es nicht.", 404);
  return p;
}
async function tellReviewers(db, viewer, title, body, now) {
  const ids = (await resolveAudience(db, { careerIds: [], postIds: [], memberIds: [], permissions: ["shop.services"] })).filter((id) => id !== viewer.id);
  if (ids.length) await notifyMembers(db, ids, { title, body, link: REVIEW_LINK }, now);
}
async function saveOffer(db, viewer, id, input, now = /* @__PURE__ */ new Date()) {
  if (!viewer.isSuperuser && !viewer.permissions.includes("shop.market")) throw new ServiceError("Fehlende Berechtigung", 403);
  const d = { name: input.name.trim(), description: input.description.trim(), price: input.price, refundPct: input.refundPct };
  const st = await loadShopSettings(db);
  const err = marketOfferError(d, st.marketMaxPrice);
  if (err) throw new ServiceError(err, 400);
  let review = true;
  let pid = id;
  if (id == null) {
    const [ins] = await db.insert(shopProduct).values({
      name: d.name,
      description: d.description,
      type: "service",
      status: "active",
      price: d.price,
      planningRefundPct: d.refundPct,
      requestFee: 0,
      rejectionFee: 0,
      linkItem: false,
      providerId: viewer.id,
      sellerId: viewer.id,
      marketStatus: "pending",
      createdById: viewer.id,
      createdAt: now,
      updatedAt: now
    });
    pid = ins.insertId;
  } else {
    const p = await ownOffer(db, viewer, id);
    review = offerNeedsReview(draftOf(p), d) || p.marketStatus === "rejected";
    await db.update(shopProduct).set({
      name: d.name,
      description: d.description,
      price: d.price,
      planningRefundPct: d.refundPct,
      updatedAt: now,
      ...review ? { marketStatus: "pending", marketNote: "", marketReviewedById: null, marketReviewedAt: null } : {}
    }).where(eq(shopProduct.id, id));
  }
  await db.insert(auditLog).values({ actorId: viewer.id, action: id == null ? "shop.market.create" : "shop.market.update", entity: "shop_product", entityId: String(pid), data: { ...d } });
  if (review) await tellReviewers(db, viewer, "Marktplatz: Angebot pr\xFCfen", `${viewer.callsign} ${id == null ? "bietet neu an" : "hat ge\xE4ndert"}: \u201E${d.name}\u201C.`, now);
  return { id: pid, review };
}
async function setOfferActive(db, viewer, id, active, now = /* @__PURE__ */ new Date()) {
  await ownOffer(db, viewer, id);
  await db.update(shopProduct).set({ status: active ? "active" : "disabled", updatedAt: now }).where(eq(shopProduct.id, id));
  return { ok: true };
}
async function deleteOffer(db, viewer, id) {
  var _a;
  await ownOffer(db, viewer, id);
  const [n] = await db.select({ n: sql`COUNT(*)`.mapWith(Number) }).from(shopRequest).where(eq(shopRequest.productId, id));
  if (((_a = n == null ? void 0 : n.n) != null ? _a : 0) > 0) throw new ServiceError("Zu diesem Angebot gibt es Auftr\xE4ge. Pausiere es stattdessen.", 409);
  await db.delete(shopCartItem).where(eq(shopCartItem.productId, id));
  await db.delete(shopProduct).where(eq(shopProduct.id, id));
  return { ok: true };
}
async function sellerRequests(db, viewer) {
  const [rows, credits] = await Promise.all([
    db.select().from(shopRequest).where(and(eq(shopRequest.market, true), eq(shopRequest.providerId, viewer.id))).orderBy(desc(shopRequest.updatedAt)).limit(300),
    loadCreditsSettings(db)
  ]);
  const names = await namesOf(db, rows.map((r) => r.memberId));
  return {
    currency: credits.currency,
    requests: rows.map((r) => {
      var _a, _b, _c;
      return {
        id: r.id,
        kind: r.kind,
        status: r.status,
        dispute: r.dispute,
        statusLabel: requestStatusLabel({ kind: r.kind, status: r.status, turn: r.turn, infoRequested: r.infoRequested, hasOffer: r.offerPrice != null, dispute: r.dispute }),
        title: r.title,
        productName: r.productName,
        priority: r.priority,
        priorityLabel: "Normal",
        buyer: { callsign: (_a = names.get(r.memberId)) != null ? _a : "gel\xF6scht" },
        provider: null,
        dueAt: (_c = (_b = r.dueAt) == null ? void 0 : _b.toISOString()) != null ? _c : null,
        updatedAt: r.updatedAt.toISOString(),
        myTurn: !CLOSED_REQUEST_STATUSES.includes(r.status) && !r.dispute && (r.status !== "open" || r.turn === "provider")
      };
    })
  };
}
async function sellerRequestView(db, viewer, id) {
  const r = await requestOf(db, id);
  if (!r.market || r.providerId !== viewer.id) throw new ServiceError("Diesen Auftrag gibt es nicht.", 404);
  return requestView(db, id, viewer, "provider");
}
async function sellerAct(db, viewer, id, input) {
  const r = await requestOf(db, id);
  if (!r.market || r.providerId !== viewer.id) throw new ServiceError("Diesen Auftrag gibt es nicht.", 404);
  return actOnRequest(db, viewer, id, "provider", input);
}
async function canMediate(db, viewer) {
  const st = await loadShopSettings(db);
  return viewer.isSuperuser || st.marketMediator !== "superuser" && viewer.permissions.includes(st.marketMediator);
}
const canReview = (viewer) => viewer.isSuperuser || viewer.permissions.includes("shop.services");
async function marketAdmin(db, viewer) {
  var _a, _b;
  const [st, credits, offers, requests, mediate] = await Promise.all([
    loadShopSettings(db),
    loadCreditsSettings(db),
    db.select().from(shopProduct).where(isNotNull(shopProduct.marketStatus)).orderBy(desc(shopProduct.updatedAt)),
    db.select().from(shopRequest).where(eq(shopRequest.market, true)).orderBy(desc(shopRequest.updatedAt)).limit(300),
    canMediate(db, viewer)
  ]);
  const [counts, names] = await Promise.all([
    requestCounts(db, offers.map((p) => p.id)),
    namesOf(db, [...offers.flatMap((p) => [p.sellerId, p.marketReviewedById]), ...requests.flatMap((r) => [r.memberId, r.providerId])])
  ]);
  const open = requests.filter((r) => !CLOSED_REQUEST_STATUSES.includes(r.status));
  const mediatorLabel = (_b = (_a = MARKET_MEDIATORS.find((m) => m.key === st.marketMediator)) == null ? void 0 : _a.label) != null ? _b : st.marketMediator;
  return {
    currency: credits.currency,
    canReview: canReview(viewer),
    canMediate: mediate,
    canSettings: viewer.isSuperuser,
    settings: { marketFeePct: st.marketFeePct, marketMaxPrice: st.marketMaxPrice, marketRules: st.marketRules, marketMediator: st.marketMediator },
    mediators: MARKET_MEDIATORS.map((m) => ({ key: m.key, label: m.label })),
    mediatorLabel,
    escrow: open.reduce((sum, r) => sum + escrowOf(r), 0),
    fees: requests.reduce((sum, r) => sum + r.marketFee, 0),
    payouts: requests.reduce((sum, r) => sum + r.payout, 0),
    offers: offers.map((p) => offerOut(p, counts, names)),
    requests: requests.map((r) => {
      var _a2, _b2, _c, _d, _e, _f;
      return {
        id: r.id,
        kind: r.kind,
        status: r.status,
        dispute: r.dispute,
        disputeAt: (_b2 = (_a2 = r.disputeAt) == null ? void 0 : _a2.toISOString()) != null ? _b2 : null,
        statusLabel: requestStatusLabel({ kind: r.kind, status: r.status, turn: r.turn, infoRequested: r.infoRequested, hasOffer: r.offerPrice != null, dispute: r.dispute }),
        title: r.title,
        productName: r.productName,
        priority: r.priority,
        priorityLabel: "Normal",
        buyer: { id: r.memberId, callsign: (_c = names.get(r.memberId)) != null ? _c : "gel\xF6scht" },
        provider: r.providerId ? { id: r.providerId, callsign: (_d = names.get(r.providerId)) != null ? _d : "gel\xF6scht" } : null,
        paid: r.paid,
        escrow: escrowOf(r),
        payout: r.payout,
        fee: r.marketFee,
        refunded: r.refunded,
        dueAt: (_f = (_e = r.dueAt) == null ? void 0 : _e.toISOString()) != null ? _f : null,
        updatedAt: r.updatedAt.toISOString(),
        providerTurn: !!r.dispute
      };
    })
  };
}
async function marketRequestView(db, viewer, id) {
  const r = await requestOf(db, id);
  if (!r.market) throw new ServiceError("Diesen Auftrag gibt es nicht.", 404);
  if (r.memberId === viewer.id || r.providerId === viewer.id) throw new ServiceError("Eigene Auftr\xE4ge siehst du unter Meine Bibliothek.", 409);
  const view = await requestView(db, id, viewer, "provider");
  return { ...view, mediate: !!r.dispute && !CLOSED_REQUEST_STATUSES.includes(r.status) && await canMediate(db, viewer) };
}
async function reviewOffer(db, viewer, id, input, now = /* @__PURE__ */ new Date()) {
  var _a;
  if (!canReview(viewer)) throw new ServiceError("Fehlende Berechtigung", 403);
  const [p] = await db.select().from(shopProduct).where(eq(shopProduct.id, id)).limit(1);
  if (!p || p.marketStatus == null) throw new ServiceError("Dieses Angebot gibt es nicht.", 404);
  if (p.sellerId === viewer.id && !viewer.isSuperuser) throw new ServiceError("Das eigene Angebot gibt jemand anderes frei.", 409);
  const note = ((_a = input.note) != null ? _a : "").trim().slice(0, 512);
  if (!input.approve && note.length < 3) throw new ServiceError("Bitte eine Begr\xFCndung angeben.", 400);
  await db.update(shopProduct).set({ marketStatus: input.approve ? "approved" : "rejected", marketNote: note, marketReviewedById: viewer.id, marketReviewedAt: now }).where(eq(shopProduct.id, id));
  await db.insert(auditLog).values({ actorId: viewer.id, action: input.approve ? "shop.market.approve" : "shop.market.reject", entity: "shop_product", entityId: String(id), data: { note } });
  if (p.sellerId) {
    await shopNotify(db, [p.sellerId], {
      title: input.approve ? "Marktplatz: Angebot freigegeben" : "Marktplatz: Angebot abgelehnt",
      body: input.approve ? `\u201E${p.name}\u201C steht jetzt im Shop.${note ? ` ${note}` : ""}` : `\u201E${p.name}\u201C: ${note}`,
      link: OFFERS_LINK
    }, now);
  }
  return { ok: true };
}
async function settleDispute(db, viewer, id, input, now = /* @__PURE__ */ new Date()) {
  var _a;
  if (!await canMediate(db, viewer)) throw new ServiceError("Fehlende Berechtigung", 403);
  const r = await requestOf(db, id);
  if (!r.market || !r.dispute || CLOSED_REQUEST_STATUSES.includes(r.status)) throw new ServiceError("Hier gibt es keinen offenen Streit.", 409);
  if (r.memberId === viewer.id || r.providerId === viewer.id) throw new ServiceError("Den eigenen Streit kl\xE4rt jemand anderes.", 409);
  const comment = input.comment.trim().slice(0, 2e3);
  if (comment.length < 3) throw new ServiceError("Bitte die Entscheidung begr\xFCnden.", 400);
  const t = `\u201E${r.title}\u201C`;
  if (input.action === "dismiss") {
    await move(db, r, { dispute: null, disputeAt: null }, now);
    await addEntry(db, r.id, { authorId: viewer.id, role: "system", kind: "dismiss", text: comment }, now);
    for (const to of ["buyer", "provider"]) await tell(db, r, to, "Streit abgewiesen", `${t}: ${comment.slice(0, 160)} Es geht normal weiter.`, now);
    return { ok: true };
  }
  const escrow = escrowOf(r);
  const buyer = Math.trunc((_a = input.buyer) != null ? _a : -1);
  if (!(buyer >= 0 && buyer <= escrow)) throw new ServiceError(`Der K\xE4ufer bekommt zwischen 0 und ${formatCredits(escrow)} Credits.`, 400);
  const split = splitEscrow(escrow, buyer, r.marketFeePct);
  const sp = await settleMarket(db, r, split, {
    status: split.buyer === escrow && escrow > 0 ? "cancelled" : "done",
    dispute: null,
    closedAt: now,
    dueAt: null,
    closeReason: `Streit gekl\xE4rt: ${comment}`.slice(0, 512)
  }, "resolve", viewer.id, now);
  const money = [
    `K\xE4ufer ${formatCredits(sp.buyer)}`,
    `Anbieter ${formatCredits(sp.seller)}${sp.fee ? ` (Geb\xFChr ${formatCredits(sp.fee)})` : ""}`
  ].join(", ");
  await addEntry(db, r.id, { authorId: viewer.id, role: "system", kind: "resolve", text: `${comment}
${money} Credits.`, price: sp.buyer, data: { ...sp } }, now);
  await logPurchase(db, { memberId: r.memberId, action: "market.resolved", actorId: viewer.id, amount: sp.buyer || null, note: `Streit gekl\xE4rt: ${r.title} (${money})`, data: { requestId: r.id, ...sp } }, now);
  for (const to of ["buyer", "provider"]) await tell(db, r, to, "Streit gekl\xE4rt", `${t}: ${money} Credits. ${comment.slice(0, 160)}`, now);
  return { ok: true, ...sp };
}

export { marketRequestView as a, saveOffer as b, setOfferActive as c, deleteOffer as d, myOffers as e, sellerRequestView as f, sellerAct as g, sellerRequests as h, marketAdmin as m, reviewOffer as r, settleDispute as s };
//# sourceMappingURL=shop-market.mjs.map

/**
 * Punkteshop, Paket 6: Marktplatz. Mitglieder mit „Auf dem Marktplatz anbieten“ stellen eigene Dienstleistungen ein
 * (Produkt vom Typ service mit seller_id, Anbieter = Verkäufer). Jedes Angebot erscheint erst nach Freigabe durch
 * „Dienstleistungen verwalten“; jede Änderung an Name, Beschreibung, Preis oder Erstattung braucht eine neue Freigabe.
 * Aufträge laufen wie Dienstleistungen (shop-requests.ts) mit Treuhand; hier stehen Angebote, Freigabe, die Liste des
 * Anbieters, die Übersicht im Adminpanel und das Klären von Streit. Regeln: @eudef/domain shop-market.ts.
 */
import { and, desc, eq, inArray, isNotNull, schema as s, sql } from '@eudef/db'
import {
  CLOSED_REQUEST_STATUSES, escrowOf, formatCredits, type MarketOfferDraft, marketOfferError, marketStatusLabel, MARKET_MEDIATORS, offerNeedsReview,
  productVisible, requestStatusLabel, splitEscrow,
} from '@eudef/domain'
import { loadCreditsSettings } from './credits.ts'
import { ServiceError } from './member-admin.ts'
import { notifyMembers, resolveAudience } from './notifications.ts'
import { type Db, today } from './people.ts'
import { loadShopSettings, logPurchase } from './shop.ts'
import { shopNotify } from './shop-notify.ts'
import { actOnRequest, addEntry, move, type RequestActionInput, type RequestActor, requestOf, requestView, settleMarket, tell } from './shop-requests.ts'

type Product = typeof s.shopProduct.$inferSelect
const OFFERS_LINK = '/portal/bibliothek?reiter=marktplatz'
const REVIEW_LINK = '/portal/admin/marktplatz?reiter=freigaben'

const draftOf = (p: Product): MarketOfferDraft => ({ name: p.name, description: p.description, price: p.price, refundPct: p.planningRefundPct })

async function namesOf(db: Db, ids: (number | null)[]) {
  const list = [...new Set(ids.filter((x): x is number => x != null))]
  const rows = list.length ? await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, list)) : []
  return new Map(rows.map(r => [r.id, r.callsign]))
}

/** Aufträge je Angebot: offen (läuft) und insgesamt */
async function requestCounts(db: Db, productIds: number[]) {
  if (!productIds.length) return new Map<number, { open: number, total: number }>()
  const rows = await db.select({
    productId: s.shopRequest.productId,
    total: sql<number>`COUNT(*)`.mapWith(Number),
    open: sql<number>`SUM(${s.shopRequest.status} NOT IN ('done', 'rejected', 'cancelled'))`.mapWith(Number),
  }).from(s.shopRequest).where(inArray(s.shopRequest.productId, productIds)).groupBy(s.shopRequest.productId)
  return new Map(rows.map(r => [r.productId!, { open: r.open ?? 0, total: r.total }]))
}

function offerOut(p: Product, counts: Map<number, { open: number, total: number }>, names: Map<number, string>) {
  return {
    id: p.id,
    ...draftOf(p),
    active: p.status === 'active',
    marketStatus: p.marketStatus!,
    marketStatusLabel: marketStatusLabel(p.marketStatus!),
    marketNote: p.marketNote,
    visible: productVisible(p, today()),
    seller: p.sellerId ? { id: p.sellerId, callsign: names.get(p.sellerId) ?? 'gelöscht' } : null,
    reviewedBy: p.marketReviewedById ? names.get(p.marketReviewedById) ?? 'gelöscht' : null,
    reviewedAt: p.marketReviewedAt?.toISOString() ?? null,
    requests: counts.get(p.id) ?? { open: 0, total: 0 },
    updatedAt: p.updatedAt.toISOString(),
  }
}

/** Einstellungen, die Anbieter und Käufer kennen müssen */
async function marketTerms(db: Db) {
  const [st, credits] = await Promise.all([loadShopSettings(db), loadCreditsSettings(db)])
  return { currency: credits.currency, feePct: st.marketFeePct, maxPrice: st.marketMaxPrice, rules: st.marketRules }
}

/* ------------------------------------------------------------------ Anbieter */

/** Meine Bibliothek › Marktplatz: Regeln, eigene Angebote, darf ich anbieten */
export async function myOffers(db: Db, viewer: RequestActor) {
  const [terms, rows] = await Promise.all([
    marketTerms(db),
    db.select().from(s.shopProduct).where(eq(s.shopProduct.sellerId, viewer.id)).orderBy(desc(s.shopProduct.updatedAt)),
  ])
  const [counts, names] = await Promise.all([requestCounts(db, rows.map(p => p.id)), namesOf(db, rows.flatMap(p => [p.sellerId, p.marketReviewedById]))])
  return {
    ...terms,
    canOffer: viewer.isSuperuser || viewer.permissions.includes('shop.market'),
    offers: rows.map(p => offerOut(p, counts, names)),
  }
}

async function ownOffer(db: Db, viewer: RequestActor, id: number): Promise<Product> {
  const [p] = await db.select().from(s.shopProduct).where(eq(s.shopProduct.id, id)).limit(1)
  if (!p || p.sellerId !== viewer.id || p.marketStatus == null) throw new ServiceError('Dieses Angebot gibt es nicht.', 404)
  return p
}

async function tellReviewers(db: Db, viewer: RequestActor, title: string, body: string, now: Date) {
  const ids = (await resolveAudience(db, { careerIds: [], postIds: [], memberIds: [], permissions: ['shop.services'] })).filter(id => id !== viewer.id)
  if (ids.length) await notifyMembers(db, ids, { title, body, link: REVIEW_LINK }, now)
}

/** Angebot einstellen (id null) oder ändern; erscheint erst nach Freigabe, Änderungen am Inhalt brauchen eine neue */
export async function saveOffer(db: Db, viewer: RequestActor, id: number | null, input: MarketOfferDraft, now = new Date()) {
  if (!viewer.isSuperuser && !viewer.permissions.includes('shop.market')) throw new ServiceError('Fehlende Berechtigung', 403)
  const d: MarketOfferDraft = { name: input.name.trim(), description: input.description.trim(), price: input.price, refundPct: input.refundPct }
  const st = await loadShopSettings(db)
  const err = marketOfferError(d, st.marketMaxPrice)
  if (err) throw new ServiceError(err, 400)
  let review = true
  let pid = id
  if (id == null) {
    const [ins] = await db.insert(s.shopProduct).values({
      name: d.name, description: d.description, type: 'service', status: 'active', price: d.price, planningRefundPct: d.refundPct,
      requestFee: 0, rejectionFee: 0, linkItem: false, providerId: viewer.id, sellerId: viewer.id, marketStatus: 'pending', createdById: viewer.id,
      createdAt: now, updatedAt: now,
    })
    pid = (ins as unknown as { insertId: number }).insertId
  }
  else {
    const p = await ownOffer(db, viewer, id)
    review = offerNeedsReview(draftOf(p), d) || p.marketStatus === 'rejected'
    await db.update(s.shopProduct).set({
      name: d.name, description: d.description, price: d.price, planningRefundPct: d.refundPct, updatedAt: now,
      ...(review ? { marketStatus: 'pending' as const, marketNote: '', marketReviewedById: null, marketReviewedAt: null } : {}),
    }).where(eq(s.shopProduct.id, id))
  }
  await db.insert(s.auditLog).values({ actorId: viewer.id, action: id == null ? 'shop.market.create' : 'shop.market.update', entity: 'shop_product', entityId: String(pid), data: { ...d } })
  if (review) await tellReviewers(db, viewer, 'Marktplatz: Angebot prüfen', `${viewer.callsign} ${id == null ? 'bietet neu an' : 'hat geändert'}: „${d.name}“.`, now)
  return { id: pid!, review }
}

/** Angebot pausieren bzw. wieder anbieten (Freigabe bleibt) */
export async function setOfferActive(db: Db, viewer: RequestActor, id: number, active: boolean, now = new Date()) {
  await ownOffer(db, viewer, id)
  await db.update(s.shopProduct).set({ status: active ? 'active' : 'disabled', updatedAt: now }).where(eq(s.shopProduct.id, id))
  return { ok: true }
}

/** Angebot löschen, solange es keine Aufträge dazu gibt; sonst nur pausieren */
export async function deleteOffer(db: Db, viewer: RequestActor, id: number) {
  await ownOffer(db, viewer, id)
  const [n] = await db.select({ n: sql<number>`COUNT(*)`.mapWith(Number) }).from(s.shopRequest).where(eq(s.shopRequest.productId, id))
  if ((n?.n ?? 0) > 0) throw new ServiceError('Zu diesem Angebot gibt es Aufträge. Pausiere es stattdessen.', 409)
  await db.delete(s.shopCartItem).where(eq(s.shopCartItem.productId, id))
  await db.delete(s.shopProduct).where(eq(s.shopProduct.id, id))
  return { ok: true }
}

/** Aufträge an mich als Anbieter (neueste zuerst; am Zug zuerst) */
export async function sellerRequests(db: Db, viewer: RequestActor) {
  const [rows, credits] = await Promise.all([
    db.select().from(s.shopRequest).where(and(eq(s.shopRequest.market, true), eq(s.shopRequest.providerId, viewer.id))).orderBy(desc(s.shopRequest.updatedAt)).limit(300),
    loadCreditsSettings(db),
  ])
  const names = await namesOf(db, rows.map(r => r.memberId))
  return {
    currency: credits.currency,
    requests: rows.map(r => ({
      id: r.id, kind: r.kind, status: r.status, dispute: r.dispute,
      statusLabel: requestStatusLabel({ kind: r.kind, status: r.status, turn: r.turn, infoRequested: r.infoRequested, hasOffer: r.offerPrice != null, dispute: r.dispute }),
      title: r.title, productName: r.productName, priority: r.priority, priorityLabel: 'Normal',
      buyer: { callsign: names.get(r.memberId) ?? 'gelöscht' }, provider: null, dueAt: r.dueAt?.toISOString() ?? null, updatedAt: r.updatedAt.toISOString(),
      myTurn: !CLOSED_REQUEST_STATUSES.includes(r.status) && !r.dispute && (r.status !== 'open' || r.turn === 'provider'),
    })),
  }
}

/** Auftrag als Anbieter ansehen (nur eigene) */
export async function sellerRequestView(db: Db, viewer: RequestActor, id: number) {
  const r = await requestOf(db, id)
  if (!r.market || r.providerId !== viewer.id) throw new ServiceError('Diesen Auftrag gibt es nicht.', 404)
  return requestView(db, id, viewer, 'provider')
}

/** Schritt als Anbieter (nur eigene Aufträge; Regeln in actOnRequest) */
export async function sellerAct(db: Db, viewer: RequestActor, id: number, input: RequestActionInput) {
  const r = await requestOf(db, id)
  if (!r.market || r.providerId !== viewer.id) throw new ServiceError('Diesen Auftrag gibt es nicht.', 404)
  return actOnRequest(db, viewer, id, 'provider', input)
}

/* ------------------------------------------------------------------ Adminpanel › Shop › Marktplatz */

async function canMediate(db: Db, viewer: RequestActor) {
  const st = await loadShopSettings(db)
  return viewer.isSuperuser || (st.marketMediator !== 'superuser' && viewer.permissions.includes(st.marketMediator))
}
const canReview = (viewer: RequestActor) => viewer.isSuperuser || viewer.permissions.includes('shop.services')

/** Freigaben, Angebote, Aufträge mit Treuhand, Streitfälle und Einstellungen */
export async function marketAdmin(db: Db, viewer: RequestActor) {
  const [st, credits, offers, requests, mediate] = await Promise.all([
    loadShopSettings(db),
    loadCreditsSettings(db),
    db.select().from(s.shopProduct).where(isNotNull(s.shopProduct.marketStatus)).orderBy(desc(s.shopProduct.updatedAt)),
    db.select().from(s.shopRequest).where(eq(s.shopRequest.market, true)).orderBy(desc(s.shopRequest.updatedAt)).limit(300),
    canMediate(db, viewer),
  ])
  const [counts, names] = await Promise.all([
    requestCounts(db, offers.map(p => p.id)),
    namesOf(db, [...offers.flatMap(p => [p.sellerId, p.marketReviewedById]), ...requests.flatMap(r => [r.memberId, r.providerId])]),
  ])
  const open = requests.filter(r => !CLOSED_REQUEST_STATUSES.includes(r.status))
  const mediatorLabel = MARKET_MEDIATORS.find(m => m.key === st.marketMediator)?.label ?? st.marketMediator
  return {
    currency: credits.currency,
    canReview: canReview(viewer),
    canMediate: mediate,
    canSettings: viewer.isSuperuser,
    settings: { marketFeePct: st.marketFeePct, marketMaxPrice: st.marketMaxPrice, marketRules: st.marketRules, marketMediator: st.marketMediator },
    mediators: MARKET_MEDIATORS.map(m => ({ key: m.key, label: m.label })),
    mediatorLabel,
    escrow: open.reduce((sum, r) => sum + escrowOf(r), 0),
    fees: requests.reduce((sum, r) => sum + r.marketFee, 0),
    payouts: requests.reduce((sum, r) => sum + r.payout, 0),
    offers: offers.map(p => offerOut(p, counts, names)),
    requests: requests.map(r => ({
      id: r.id, kind: r.kind, status: r.status, dispute: r.dispute, disputeAt: r.disputeAt?.toISOString() ?? null,
      statusLabel: requestStatusLabel({ kind: r.kind, status: r.status, turn: r.turn, infoRequested: r.infoRequested, hasOffer: r.offerPrice != null, dispute: r.dispute }),
      title: r.title, productName: r.productName, priority: r.priority, priorityLabel: 'Normal',
      buyer: { id: r.memberId, callsign: names.get(r.memberId) ?? 'gelöscht' },
      provider: r.providerId ? { id: r.providerId, callsign: names.get(r.providerId) ?? 'gelöscht' } : null,
      paid: r.paid, escrow: escrowOf(r), payout: r.payout, fee: r.marketFee, refunded: r.refunded,
      dueAt: r.dueAt?.toISOString() ?? null, updatedAt: r.updatedAt.toISOString(),
      providerTurn: !!r.dispute,
    })),
  }
}

/** Auftrag im Adminpanel ansehen: kommentieren (Prüfer, Streitklärer) und, wer Streit klärt, die Aufteilung */
export async function marketRequestView(db: Db, viewer: RequestActor, id: number) {
  const r = await requestOf(db, id)
  if (!r.market) throw new ServiceError('Diesen Auftrag gibt es nicht.', 404)
  if (r.memberId === viewer.id || r.providerId === viewer.id) throw new ServiceError('Eigene Aufträge siehst du unter Meine Bibliothek.', 409)
  const view = await requestView(db, id, viewer, 'provider')
  return { ...view, mediate: !!r.dispute && !CLOSED_REQUEST_STATUSES.includes(r.status) && await canMediate(db, viewer) }
}

/** Angebot freigeben oder (mit Begründung) ablehnen; auch ein freigegebenes lässt sich so wieder sperren */
export async function reviewOffer(db: Db, viewer: RequestActor, id: number, input: { approve: boolean, note?: string }, now = new Date()) {
  if (!canReview(viewer)) throw new ServiceError('Fehlende Berechtigung', 403)
  const [p] = await db.select().from(s.shopProduct).where(eq(s.shopProduct.id, id)).limit(1)
  if (!p || p.marketStatus == null) throw new ServiceError('Dieses Angebot gibt es nicht.', 404)
  if (p.sellerId === viewer.id && !viewer.isSuperuser) throw new ServiceError('Das eigene Angebot gibt jemand anderes frei.', 409)
  const note = (input.note ?? '').trim().slice(0, 512)
  if (!input.approve && note.length < 3) throw new ServiceError('Bitte eine Begründung angeben.', 400)
  await db.update(s.shopProduct).set({ marketStatus: input.approve ? 'approved' : 'rejected', marketNote: note, marketReviewedById: viewer.id, marketReviewedAt: now })
    .where(eq(s.shopProduct.id, id))
  await db.insert(s.auditLog).values({ actorId: viewer.id, action: input.approve ? 'shop.market.approve' : 'shop.market.reject', entity: 'shop_product', entityId: String(id), data: { note } })
  if (p.sellerId) {
    await shopNotify(db, [p.sellerId], {
      title: input.approve ? 'Marktplatz: Angebot freigegeben' : 'Marktplatz: Angebot abgelehnt',
      body: input.approve ? `„${p.name}“ steht jetzt im Shop.${note ? ` ${note}` : ''}` : `„${p.name}“: ${note}`,
      link: OFFERS_LINK,
    }, now)
  }
  return { ok: true }
}

/**
 * Streit klären: `resolve` teilt den gehaltenen Betrag auf (Käufer bekommt `buyer`, der Rest geht nach Gebühr an den
 * Anbieter) und schließt den Auftrag; `dismiss` weist den Streit ab, der Auftrag läuft weiter. Nie durch Beteiligte.
 */
export async function settleDispute(db: Db, viewer: RequestActor, id: number, input: { action: 'resolve' | 'dismiss', buyer?: number, comment: string }, now = new Date()) {
  if (!(await canMediate(db, viewer))) throw new ServiceError('Fehlende Berechtigung', 403)
  const r = await requestOf(db, id)
  if (!r.market || !r.dispute || CLOSED_REQUEST_STATUSES.includes(r.status)) throw new ServiceError('Hier gibt es keinen offenen Streit.', 409)
  if (r.memberId === viewer.id || r.providerId === viewer.id) throw new ServiceError('Den eigenen Streit klärt jemand anderes.', 409)
  const comment = input.comment.trim().slice(0, 2000)
  if (comment.length < 3) throw new ServiceError('Bitte die Entscheidung begründen.', 400)
  const t = `„${r.title}“`
  if (input.action === 'dismiss') {
    await move(db, r, { dispute: null, disputeAt: null }, now)
    await addEntry(db, r.id, { authorId: viewer.id, role: 'system', kind: 'dismiss', text: comment }, now)
    for (const to of ['buyer', 'provider'] as const) await tell(db, r, to, 'Streit abgewiesen', `${t}: ${comment.slice(0, 160)} Es geht normal weiter.`, now)
    return { ok: true }
  }
  const escrow = escrowOf(r)
  const buyer = Math.trunc(input.buyer ?? -1)
  if (!(buyer >= 0 && buyer <= escrow)) throw new ServiceError(`Der Käufer bekommt zwischen 0 und ${formatCredits(escrow)} Credits.`, 400)
  const split = splitEscrow(escrow, buyer, r.marketFeePct)
  const sp = await settleMarket(db, r, split, {
    status: split.buyer === escrow && escrow > 0 ? 'cancelled' : 'done', dispute: null, closedAt: now, dueAt: null,
    closeReason: `Streit geklärt: ${comment}`.slice(0, 512),
  }, 'resolve', viewer.id, now)
  const money = [
    `Käufer ${formatCredits(sp.buyer)}`,
    `Anbieter ${formatCredits(sp.seller)}${sp.fee ? ` (Gebühr ${formatCredits(sp.fee)})` : ''}`,
  ].join(', ')
  await addEntry(db, r.id, { authorId: viewer.id, role: 'system', kind: 'resolve', text: `${comment}\n${money} Credits.`, price: sp.buyer, data: { ...sp } }, now)
  await logPurchase(db, { memberId: r.memberId, action: 'market.resolved', actorId: viewer.id, amount: sp.buyer || null, note: `Streit geklärt: ${r.title} (${money})`, data: { requestId: r.id, ...sp } }, now)
  for (const to of ['buyer', 'provider'] as const) await tell(db, r, to, 'Streit geklärt', `${t}: ${money} Credits. ${comment.slice(0, 160)}`, now)
  return { ok: true, ...sp }
}

/**
 * Punkteshop, Paket 3: Bibliothek (eigene Items mit Stand, Abo verlängern, automatische Verlängerung, Rückgabe),
 * Verwaltung der Käufe (bestätigen, ablehnen, erstatten, ganz entfernen, Kaufprotokoll) und der Takt-Job für Fristen,
 * Abos und die Warenkorb-Erinnerung. Was aktiv ist, schreibt shop-arma.ts in die Spieler-Items der Arma-DB.
 */
import { and, asc, desc, eq, inArray, isNotNull, lte, or, schema as s, sql } from '@eudef/db'
import {
  applyTerm, availableCredits, bestPrice, formatCredits, itemStatusLabel, OWNED_STATUSES, ownedDays, plusDays, productTypeLabel, removalRefundPct,
  isArsenalName, returnRefund, scopeText,
} from '@eudef/domain'
import { book, chargeHold, loadCreditsSettings, releaseHold } from './credits.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { shopNotify } from './shop-notify.ts'
import { eventPrice, loadDiscounts, tagsOf, targetOf } from './shop-discounts.ts'
import { expireGifts } from './shop-gifts.ts'
import { expireFixedItems } from './shop-grants.ts'
import { runRequestTick } from './shop-requests.ts'
import type { Db } from './people.ts'
import { loadShopSettings, logPurchase, remindCarts } from './shop.ts'

type Item = typeof s.shopPurchaseItem.$inferSelect
type Product = typeof s.shopProduct.$inferSelect
const LINK = '/portal/bibliothek?reiter=items'

async function itemOf(db: Db, id: number): Promise<Item> {
  const [it] = await db.select().from(s.shopPurchaseItem).where(eq(s.shopPurchaseItem.id, id)).limit(1)
  if (!it) throw new ServiceError('Diesen Kauf gibt es nicht mehr.', 404)
  return it
}

async function productOf(db: Db, id: number | null): Promise<Product | null> {
  if (id == null) return null
  const [p] = await db.select().from(s.shopProduct).where(eq(s.shopProduct.id, id)).limit(1)
  return p ?? null
}

async function giveBackStock(db: Db, productId: number | null) {
  if (productId != null) await db.update(s.shopProduct).set({ sold: sql`GREATEST(${s.shopProduct.sold}, 1) - 1` }).where(eq(s.shopProduct.id, productId))
}

async function balanceOf(db: Db, memberId: number) {
  const [b] = await db.select({ balance: s.creditBalance.balance, held: s.creditBalance.held }).from(s.creditBalance).where(eq(s.creditBalance.memberId, memberId)).limit(1)
  return { account: !!b, balance: b?.balance ?? 0, available: availableCredits(b?.balance ?? 0, b?.held ?? 0) }
}

/* ------------------------------------------------------------------ Bibliothek */

/** Items einer Person mit Stand und möglichen Aktionen (Sortieren und Filtern im Browser) */
export async function libraryView(db: Db, memberId: number, now = new Date()) {
  const [items, credits] = await Promise.all([
    db.select().from(s.shopPurchaseItem).where(eq(s.shopPurchaseItem.memberId, memberId)).orderBy(desc(s.shopPurchaseItem.createdAt), desc(s.shopPurchaseItem.id)),
    loadCreditsSettings(db),
  ])
  const pids = [...new Set(items.map(i => i.productId).filter((x): x is number => x != null))]
  const [products, tags] = pids.length
    ? await Promise.all([
        db.select().from(s.shopProduct).where(inArray(s.shopProduct.id, pids)),
        db.select({ productId: s.shopProductTag.productId, name: s.shopTag.name }).from(s.shopProductTag).innerJoin(s.shopTag, eq(s.shopTag.id, s.shopProductTag.tagId)).where(inArray(s.shopProductTag.productId, pids)),
      ])
    : [[], []]
  // Verlängerungspreis je Item in seiner Laufzeit (WUN-35), nach Events ohne Aktionen
  const [rules, tagMap] = await Promise.all([loadDiscounts(db, now), tagsOf(db, pids)])
  const renewPrice = (p: Product, days: number | null) => bestPrice(targetOf(applyTerm(p, days), tagMap), rules, now, { offers: false }).price
  const giftIds = [...new Set(items.map(i => i.giftId).filter((x): x is number => x != null))]
  const gifts = giftIds.length
    ? await db.select({ id: s.shopGift.id, from: s.member.callsign }).from(s.shopGift).innerJoin(s.member, eq(s.member.id, s.shopGift.fromId)).where(inArray(s.shopGift.id, giftIds))
    : []
  // WUN-65: wer vergeben hat
  const granterIds = [...new Set(items.map(i => i.grantedById).filter((x): x is number => x != null))]
  const granters = granterIds.length ? await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, granterIds)) : []
  const granted = (i: Item) => i.grantedById != null || i.grantNote !== ''
  return {
    currency: credits.currency,
    items: items.map((i) => {
      const p = products.find(x => x.id === i.productId) ?? null
      // Geschenke gibt man nicht zurück (der Schenker hat gezahlt), Vergebenes auch nicht (WUN-65)
      const refund = p && i.startedAt && i.giftId == null && !granted(i) ? returnRefund({ status: i.status, price: i.price, startedAt: i.startedAt }, p, now) : null
      const sub = i.type === 'subscription'
      return {
        id: i.id,
        name: i.name,
        type: i.type,
        typeLabel: productTypeLabel(i.type),
        status: i.status,
        statusLabel: itemStatusLabel(i.status),
        price: i.price,
        classNames: i.classNames,
        /** Limitierung auf Waffenklassen (null = in allen) */
        scopeText: i.scope === 'alle' ? null : scopeText(i.scope, i.scopeClasses.split(',').filter(isArsenalName)),
        tags: tags.filter(t => t.productId === i.productId).map(t => t.name),
        boughtAt: i.createdAt.toISOString(),
        startedAt: i.startedAt?.toISOString() ?? null,
        expiresAt: i.expiresAt?.toISOString() ?? null,
        confirmBy: i.confirmBy?.toISOString() ?? null,
        endedAt: i.endedAt?.toISOString() ?? null,
        /** WUN-36: vom Prüfer deaktiviert (nicht im Arsenal) */
        disabledAt: i.status === 'active' ? i.disabledAt?.toISOString() ?? null : null,
        disabledNote: i.disabledNote,
        trial: i.trial,
        autoRenew: i.autoRenew,
        refunded: i.refunded,
        renewPrice: sub && p?.status === 'active' ? renewPrice(p, i.periodDays) : null,
        listPrice: i.listPrice,
        discountNote: i.discountNote,
        giftFrom: i.giftId != null ? gifts.find(g => g.id === i.giftId)?.from ?? 'gelöscht' : null,
        /** WUN-65: vergeben von (null = gekauft) und Grund */
        grantedBy: granted(i) ? granters.find(g => g.id === i.grantedById)?.callsign ?? 'gelöscht' : null,
        grantNote: i.grantNote,
        periodDays: sub ? (p ? applyTerm(p, i.periodDays).periodDays : i.periodDays) : null,
        resumeMode: sub ? p?.resumeMode ?? 'auto' : null,
        canRenew: sub && p?.status === 'active' && ['active', 'paused', 'expired'].includes(i.status),
        canToggle: sub && ['active', 'paused'].includes(i.status),
        returnRefund: refund,
        returnUntil: p?.returnable && i.startedAt && i.giftId == null && !granted(i) ? plusDays(i.startedAt, p.returnDays).toISOString() : null,
      }
    }),
  }
}

/** Abo jetzt verlängern (auch vor Ablauf; pausiert oder abgelaufen: ab jetzt) */
export async function renewItem(db: Db, memberId: number, itemId: number, now = new Date()) {
  const it = await itemOf(db, itemId)
  if (it.memberId !== memberId) throw new ServiceError('Das ist nicht dein Kauf.', 403)
  if (it.type !== 'subscription' || !['active', 'paused', 'expired'].includes(it.status)) throw new ServiceError('Nur laufende, pausierte oder abgelaufene Abos lassen sich verlängern.', 409)
  const row = await productOf(db, it.productId)
  if (!row || row.status !== 'active' || !row.periodDays) throw new ServiceError('Dieses Abo ist nicht mehr erhältlich.', 409)
  // Laufzeit des Items (WUN-35); gibt es sie am Produkt nicht mehr, gilt die Hauptlaufzeit
  const p = applyTerm(row, it.periodDays)
  const bal = await balanceOf(db, memberId)
  // Verlängerung zum Preis nach Events (Aktionen und Gutscheine gelten nur beim Kauf)
  const { price, rule } = await eventPrice(db, p, now)
  if (bal.balance < 0) throw new ServiceError('Dein Konto ist im Minus. Solange kannst du nichts verlängern.', 409)
  if (bal.available < price) throw new ServiceError(`Nicht genug verfügbare Credits: ${formatCredits(price)} nötig, ${formatCredits(bal.available)} verfügbar.`, 409)
  const from = it.status === 'active' && it.expiresAt && it.expiresAt > now ? it.expiresAt : now
  const until = plusDays(from, p.periodDays ?? row.periodDays)
  await book(db, { memberId, amount: -price, source: 'subscription', ref: `item:${it.id}`, note: `Abo verlängert: ${it.name}`, dedupeKey: `renew:${it.id}:${from.toISOString()}` }, now)
  await db.update(s.shopPurchaseItem).set({ status: 'active', expiresAt: until, pausedAt: null, endedAt: null, noticeAt: null }).where(eq(s.shopPurchaseItem.id, it.id))
  await logPurchase(db, { memberId, itemId: it.id, purchaseId: it.purchaseId, action: 'renewed', actorId: memberId, amount: price, note: `bis ${until.toISOString().slice(0, 10)}${rule ? `, Event ${rule.title}` : ''}` }, now)
  return { expiresAt: until.toISOString() }
}

export async function setAutoRenew(db: Db, memberId: number, itemId: number, on: boolean, now = new Date()) {
  const it = await itemOf(db, itemId)
  if (it.memberId !== memberId) throw new ServiceError('Das ist nicht dein Kauf.', 403)
  if (it.type !== 'subscription' || !['active', 'paused'].includes(it.status)) throw new ServiceError('Nur laufende oder pausierte Abos.', 409)
  await db.update(s.shopPurchaseItem).set({ autoRenew: on }).where(eq(s.shopPurchaseItem.id, it.id))
  await logPurchase(db, { memberId, itemId: it.id, purchaseId: it.purchaseId, action: on ? 'autorenew.on' : 'autorenew.off', actorId: memberId }, now)
  return { autoRenew: on }
}

/** Rückgabe durch das Mitglied binnen der Frist; Erstattung laut Produkt */
export async function returnItem(db: Db, memberId: number, itemId: number, now = new Date()) {
  const it = await itemOf(db, itemId)
  if (it.memberId !== memberId) throw new ServiceError('Das ist nicht dein Kauf.', 403)
  const p = await productOf(db, it.productId)
  const given = it.grantedById != null || it.grantNote !== ''
  const refund = p && it.startedAt && it.giftId == null && !given ? returnRefund({ status: it.status, price: it.price, startedAt: it.startedAt }, p, now) : null
  if (refund == null) throw new ServiceError(it.giftId != null ? 'Geschenke lassen sich nicht zurückgeben.' : given ? 'Vergebene Items lassen sich nicht zurückgeben.' : 'Dieses Item lässt sich nicht (mehr) zurückgeben.', 409)
  await endItem(db, it, { status: 'returned', refund, actorId: memberId, action: 'returned', note: 'Rückgabe durch das Mitglied' }, now)
  return { refund }
}

/**
 * Item beenden (zurückgegeben, entfernt, nicht mehr erhältlich) mit Erstattung. Bedingungen prüft der Aufrufer.
 * Die Zeilen in der Arma-DB entfernt der nächste Abgleich.
 */
async function endItem(db: Db, it: Item, x: { status: 'returned' | 'removed' | 'unavailable', refund: number, actorId: number | null, action: string, note: string, notify?: string, refundTo?: number }, now: Date) {
  const refund = Math.max(0, Math.min(x.refund, it.price - it.refunded))
  // Erstattung an den Besitzer, außer der Aufrufer nennt den Zahler (Geschenk aus einer Anfrage, WUN-36)
  const to = x.refundTo ?? it.memberId
  const changed = await db.update(s.shopPurchaseItem).set({ status: x.status, endedAt: now, refunded: it.refunded + refund })
    .where(and(eq(s.shopPurchaseItem.id, it.id), inArray(s.shopPurchaseItem.status, ['active', 'paused', 'expired'])))
  if (!(changed[0] as unknown as { affectedRows: number }).affectedRows) throw new ServiceError('Dieser Kauf hat sich gerade geändert. Bitte neu laden.', 409)
  if (refund > 0) {
    await book(db, { memberId: to, amount: refund, source: 'refund', ref: `item:${it.id}`, note: `Erstattung: ${it.name}`, reason: x.note, byId: x.actorId, dedupeKey: `refund:${it.id}:${x.status}` }, now)
  }
  if (x.status === 'returned') await giveBackStock(db, it.productId)
  await logPurchase(db, { memberId: it.memberId, itemId: it.id, purchaseId: it.purchaseId, action: x.action, actorId: x.actorId, amount: refund, note: x.note, data: to !== it.memberId ? { refundTo: to } : null }, now)
  if (x.notify) {
    const mine = refund && to === it.memberId
    await shopNotify(db, [it.memberId], { title: x.notify, body: `„${it.name}“${mine ? `: ${formatCredits(refund)} Credits erstattet` : ''}. ${x.note}`.trim(), link: LINK, dedupeKey: `shop-end:${it.id}:${x.status}` }, now)
  }
  return refund
}

/* ------------------------------------------------------------------ Bestätigen und ablehnen (Recht shop.purchases) */

/** Bestätigen: Vormerkung wird Buchung, Item aktiv (Abo: Laufzeit ab jetzt) */
export async function confirmItem(db: Db, actor: Actor, itemId: number, now = new Date()) {
  const it = await itemOf(db, itemId)
  if (it.status !== 'pending') throw new ServiceError('Dieser Kauf wartet nicht (mehr) auf Bestätigung.', 409)
  const p = await productOf(db, it.productId)
  const main = p ? applyTerm(p, it.periodDays).periodDays : it.periodDays
  const days = it.type === 'subscription' ? (it.trial ? p?.trialDays : main) || main || 30 : null
  const changed = await db.update(s.shopPurchaseItem).set({ status: 'active', startedAt: now, confirmBy: null, expiresAt: days ? plusDays(now, days) : null })
    .where(and(eq(s.shopPurchaseItem.id, it.id), eq(s.shopPurchaseItem.status, 'pending')))
  if (!(changed[0] as unknown as { affectedRows: number }).affectedRows) throw new ServiceError('Dieser Kauf hat sich gerade geändert. Bitte neu laden.', 409)
  if (it.price > 0) await chargeHold(db, { memberId: it.memberId, kind: 'purchase', ref: `item:${it.id}`, source: 'purchase', note: `Kauf bestätigt: ${it.name}`, fallback: it.price }, now)
  await logPurchase(db, { memberId: it.memberId, itemId: it.id, purchaseId: it.purchaseId, action: 'confirmed', actorId: actor.id, amount: it.price }, now)
  await shopNotify(db, [it.memberId], { title: 'Kauf bestätigt', body: `„${it.name}“ ist jetzt aktiv.`, link: LINK, dedupeKey: `shop-confirm:${it.id}` }, now)
  return { ok: true }
}

/** Ablehnen mit Begründung (auch automatisch nach Ablauf der Frist): Vormerkung frei, Stück zurück */
export async function rejectItem(db: Db, actor: Actor | null, itemId: number, reason: string, now = new Date()) {
  const it = await itemOf(db, itemId)
  if (it.status !== 'pending') throw new ServiceError('Dieser Kauf wartet nicht (mehr) auf Bestätigung.', 409)
  const why = reason.trim()
  if (actor && why.length < 3) throw new ServiceError('Bitte eine Begründung angeben.', 400)
  const changed = await db.update(s.shopPurchaseItem).set({ status: 'rejected', endedAt: now, confirmBy: null })
    .where(and(eq(s.shopPurchaseItem.id, it.id), eq(s.shopPurchaseItem.status, 'pending')))
  if (!(changed[0] as unknown as { affectedRows: number }).affectedRows) throw new ServiceError('Dieser Kauf hat sich gerade geändert. Bitte neu laden.', 409)
  await releaseHold(db, it.memberId, 'purchase', `item:${it.id}`, now)
  await giveBackStock(db, it.productId)
  await logPurchase(db, { memberId: it.memberId, itemId: it.id, purchaseId: it.purchaseId, action: actor ? 'rejected' : 'rejected.auto', actorId: actor?.id ?? null, note: why }, now)
  await shopNotify(db, [it.memberId], { title: 'Kauf abgelehnt', body: `„${it.name}“ wurde abgelehnt: ${why} Die vorgemerkten Credits sind wieder frei.`, link: LINK, dedupeKey: `shop-reject:${it.id}` }, now)
  return { ok: true }
}

/** Erstatten (Recht shop.purchases): Item endet als zurückgegeben, Betrag frei bis zum gezahlten Preis, Grund Pflicht */
export async function refundItem(db: Db, actor: Actor, itemId: number, input: { amount: number, reason: string }, now = new Date()) {
  const it = await itemOf(db, itemId)
  if (!['active', 'paused', 'expired'].includes(it.status)) throw new ServiceError('Nur aktive, pausierte oder abgelaufene Käufe lassen sich erstatten.', 409)
  if (input.reason.trim().length < 3) throw new ServiceError('Bitte einen Grund angeben.', 400)
  if (input.amount < 0 || input.amount > it.price - it.refunded) throw new ServiceError(`Höchstens ${formatCredits(it.price - it.refunded)} erstatten (gezahlter Preis).`, 400)
  const refund = await endItem(db, it, { status: 'returned', refund: input.amount, actorId: actor.id, action: 'refunded', note: input.reason.trim(), notify: 'Kauf erstattet' }, now)
  return { refund }
}

/**
 * Ganz entfernen (Superuser; freigeschaltete individuelle Items auch der Prüfer, WUN-36): auch ohne Rückgaberecht,
 * Erstattung frei wählbar bis zum gezahlten Preis (`refundTo`: an wen, Standard Besitzer), steht im Protokoll.
 */
export async function removeItem(db: Db, actor: Actor, itemId: number, input: { amount: number, reason: string, refundTo?: number }, now = new Date()) {
  const it = await itemOf(db, itemId)
  if (it.status === 'pending') {
    await rejectItem(db, actor, itemId, input.reason, now)
    return { refund: 0 }
  }
  if (!['active', 'paused', 'expired'].includes(it.status)) throw new ServiceError('Dieser Kauf ist schon beendet.', 409)
  if (input.reason.trim().length < 3) throw new ServiceError('Bitte einen Grund angeben.', 400)
  if (input.amount < 0 || input.amount > it.price - it.refunded) throw new ServiceError(`Höchstens ${formatCredits(it.price - it.refunded)} erstatten (gezahlter Preis).`, 400)
  const refund = await endItem(db, it, { status: 'removed', refund: input.amount, actorId: actor.id, action: 'removed', note: input.reason.trim(), notify: 'Kauf entfernt', refundTo: input.refundTo }, now)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'shop.item.remove', entity: 'shop_purchase_item', entityId: String(it.id), data: { memberId: it.memberId, refund, refundTo: input.refundTo ?? it.memberId, reason: input.reason.trim() } })
  return { refund }
}

/**
 * Produkt deaktivieren. `keep` = Käufer behalten ihr Item; sonst enden alle Items als „nicht mehr erhältlich“ mit
 * Erstattung nach Besitzdauer (Staffel unter Shop-Einstellungen), offene Käufe werden abgelehnt.
 */
export async function setProductStatus(db: Db, actor: Actor, productId: number, input: { active: boolean, keep?: boolean }, now = new Date()) {
  const p = await productOf(db, productId)
  if (!p) throw new ServiceError('Dieses Produkt gibt es nicht mehr.', 404)
  await db.update(s.shopProduct).set({ status: input.active ? 'active' : 'disabled' }).where(eq(s.shopProduct.id, productId))
  let ended = 0
  let refunded = 0
  if (!input.active) {
    await db.delete(s.shopCartItem).where(eq(s.shopCartItem.productId, productId))
    if (input.keep === false) {
      const st = await loadShopSettings(db)
      const items = await db.select().from(s.shopPurchaseItem).where(and(eq(s.shopPurchaseItem.productId, productId), inArray(s.shopPurchaseItem.status, [...OWNED_STATUSES])))
      for (const it of items) {
        if (it.status === 'pending') {
          await rejectItem(db, null, it.id, `„${p.name}“ ist nicht mehr erhältlich.`, now)
          continue
        }
        const pct = removalRefundPct(st.removalRefund, ownedDays(it.startedAt ?? it.createdAt, now))
        refunded += await endItem(db, it, { status: 'unavailable', refund: Math.round(((it.price - it.refunded) * pct) / 100), actorId: actor.id, action: 'unavailable', note: `Produkt deaktiviert (${pct} % Erstattung nach Besitzdauer)`, notify: 'Item nicht mehr erhältlich' }, now)
        ended++
      }
    }
  }
  await db.insert(s.auditLog).values({ actorId: actor.id, action: input.active ? 'shop.product.enable' : 'shop.product.disable', entity: 'shop_product', entityId: String(productId), data: { keep: input.keep ?? null, ended, refunded } })
  return { ended, refunded }
}

/* ------------------------------------------------------------------ Übersicht für die Verwaltung */

const ITEM_PAGE = 100

export async function purchasesAdmin(db: Db, q: { status?: string, memberId?: number, productId?: number, page?: number } = {}) {
  const conds = [
    q.status === 'open' ? eq(s.shopPurchaseItem.status, 'pending') : q.status ? eq(s.shopPurchaseItem.status, q.status as Item['status']) : undefined,
    q.memberId ? eq(s.shopPurchaseItem.memberId, q.memberId) : undefined,
    q.productId ? eq(s.shopPurchaseItem.productId, q.productId) : undefined,
  ].filter(Boolean)
  const where = conds.length ? and(...conds) : undefined
  const page = Math.max(1, q.page ?? 1)
  const [rows, [count], members, credits, pending] = await Promise.all([
    db.select({ item: s.shopPurchaseItem, callsign: s.member.callsign }).from(s.shopPurchaseItem).innerJoin(s.member, eq(s.member.id, s.shopPurchaseItem.memberId))
      .where(where).orderBy(q.status === 'open' ? asc(s.shopPurchaseItem.confirmBy) : desc(s.shopPurchaseItem.createdAt), desc(s.shopPurchaseItem.id)).limit(ITEM_PAGE).offset((page - 1) * ITEM_PAGE),
    db.select({ n: sql<number>`COUNT(*)`.mapWith(Number) }).from(s.shopPurchaseItem).where(where),
    db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, db.select({ id: s.shopPurchaseItem.memberId }).from(s.shopPurchaseItem))).orderBy(asc(s.member.callsign)),
    loadCreditsSettings(db),
    db.select({ n: sql<number>`COUNT(*)`.mapWith(Number) }).from(s.shopPurchaseItem).where(eq(s.shopPurchaseItem.status, 'pending')),
  ])
  return {
    currency: credits.currency,
    pending: pending[0]?.n ?? 0,
    total: count?.n ?? 0,
    page,
    pageSize: ITEM_PAGE,
    members,
    items: rows.map(({ item: i, callsign }) => ({
      id: i.id, memberId: i.memberId, callsign, name: i.name, type: i.type, status: i.status, statusLabel: itemStatusLabel(i.status), price: i.price,
      refunded: i.refunded, classNames: i.classNames, boughtAt: i.createdAt.toISOString(), confirmBy: i.confirmBy?.toISOString() ?? null,
      expiresAt: i.expiresAt?.toISOString() ?? null, endedAt: i.endedAt?.toISOString() ?? null, trial: i.trial,
      disabledAt: i.status === 'active' ? i.disabledAt?.toISOString() ?? null : null, disabledNote: i.disabledNote,
      /** WUN-65: vergeben statt gekauft, mit Grund */
      granted: i.grantedById != null || i.grantNote !== '', grantNote: i.grantNote,
    })),
  }
}

/** Kaufprotokoll (nur lesen), neueste zuerst */
export async function purchaseLog(db: Db, q: { memberId?: number, itemId?: number, page?: number } = {}) {
  const page = Math.max(1, q.page ?? 1)
  const where = and(q.memberId ? eq(s.shopPurchaseLog.memberId, q.memberId) : undefined, q.itemId ? eq(s.shopPurchaseLog.itemId, q.itemId) : undefined)
  const rows = await db.select({
    id: s.shopPurchaseLog.id, at: s.shopPurchaseLog.at, action: s.shopPurchaseLog.action, amount: s.shopPurchaseLog.amount, note: s.shopPurchaseLog.note,
    itemId: s.shopPurchaseLog.itemId, memberId: s.shopPurchaseLog.memberId, actorId: s.shopPurchaseLog.actorId, item: s.shopPurchaseItem.name,
  }).from(s.shopPurchaseLog).leftJoin(s.shopPurchaseItem, eq(s.shopPurchaseItem.id, s.shopPurchaseLog.itemId))
    .where(where).orderBy(desc(s.shopPurchaseLog.at), desc(s.shopPurchaseLog.id)).limit(ITEM_PAGE).offset((page - 1) * ITEM_PAGE)
  const ids = [...new Set(rows.flatMap(r => [r.memberId, r.actorId]).filter((x): x is number => x != null))]
  const names = ids.length ? await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, ids)) : []
  const nameOf = (id: number | null) => (id == null ? 'Portal' : names.find(n => n.id === id)?.callsign ?? 'gelöscht')
  return {
    page,
    rows: rows.map(r => ({ id: r.id, at: r.at.toISOString(), action: r.action, amount: r.amount, note: r.note, item: r.item ?? '', member: nameOf(r.memberId), actor: nameOf(r.actorId) })),
  }
}

/* ------------------------------------------------------------------ Takt: Fristen, Abos, Erinnerungen */

export interface ShopTickResult {
  autoRejected: number
  renewed: number
  paused: number
  resumed: number
  expired: number
  notices: number
  cartReminders: number
  requestsExpired: number
  requestReminders: number
  giftsExpired: number
}

/**
 * Job shop:tick: abgelaufene Bestätigungsfristen ablehnen, fällige Abos verlängern (genug Credits, nicht im Minus),
 * sonst pausieren bzw. ohne automatische Verlängerung ablaufen lassen, pausierte Abos mit „automatisch fortsetzen“
 * wieder aufnehmen, an den Ablauf erinnern, liegen gebliebene Warenkörbe einmal melden.
 */
export async function runShopTick(db: Db, now = new Date(), opts: { memberIds?: readonly number[] } = {}): Promise<ShopTickResult> {
  const out: ShopTickResult = { autoRejected: 0, renewed: 0, paused: 0, resumed: 0, expired: 0, notices: 0, cartReminders: 0, requestsExpired: 0, requestReminders: 0, giftsExpired: 0 }
  const scope = opts.memberIds ? inArray(s.shopPurchaseItem.memberId, opts.memberIds.length ? [...opts.memberIds] : [0]) : undefined
  const st = await loadShopSettings(db)

  const late = await db.select({ id: s.shopPurchaseItem.id }).from(s.shopPurchaseItem)
    .where(and(eq(s.shopPurchaseItem.status, 'pending'), isNotNull(s.shopPurchaseItem.confirmBy), lte(s.shopPurchaseItem.confirmBy, now), scope))
  for (const r of late) {
    await rejectItem(db, null, r.id, 'Die Frist für die Bestätigung ist abgelaufen.', now)
    out.autoRejected++
  }

  const subs = await db.select().from(s.shopPurchaseItem).where(and(eq(s.shopPurchaseItem.type, 'subscription'), or(
    and(eq(s.shopPurchaseItem.status, 'active'), isNotNull(s.shopPurchaseItem.expiresAt)),
    eq(s.shopPurchaseItem.status, 'paused'),
  ), scope))
  const products = new Map<number, Product>()
  for (const id of new Set(subs.map(x => x.productId).filter((x): x is number => x != null))) {
    const p = await productOf(db, id)
    if (p) products.set(id, p)
  }
  for (const it of subs) {
    const row = it.productId != null ? products.get(it.productId) ?? null : null
    // Laufzeit des Items (WUN-35): Preis und Tage der gewählten Laufzeit, sonst Hauptlaufzeit
    const p = row ? applyTerm(row, it.periodDays) : null
    const live = !!p && p.status === 'active' && !!p.periodDays
    if (it.status === 'active' && it.expiresAt && it.expiresAt <= now) {
      if (!it.autoRenew || !live) {
        await db.update(s.shopPurchaseItem).set({ status: 'expired', endedAt: it.expiresAt }).where(eq(s.shopPurchaseItem.id, it.id))
        await logPurchase(db, { memberId: it.memberId, itemId: it.id, purchaseId: it.purchaseId, action: 'expired' }, now)
        await shopNotify(db, [it.memberId], { title: 'Abo abgelaufen', body: `„${it.name}“ ist abgelaufen. Verlängern geht in der Bibliothek.`, link: LINK, dedupeKey: `shop-expired:${it.id}:${it.expiresAt.toISOString()}` }, now)
        out.expired++
        continue
      }
      const bal = await balanceOf(db, it.memberId)
      const price = (await eventPrice(db, p!, now)).price
      if (bal.balance < 0 || bal.available < price) {
        await db.update(s.shopPurchaseItem).set({ status: 'paused', pausedAt: now }).where(eq(s.shopPurchaseItem.id, it.id))
        await logPurchase(db, { memberId: it.memberId, itemId: it.id, purchaseId: it.purchaseId, action: 'paused', note: bal.balance < 0 ? 'Konto im Minus' : 'nicht genug Credits' }, now)
        await shopNotify(db, [it.memberId], {
          title: 'Abo pausiert',
          body: `„${it.name}“ ist pausiert: ${bal.balance < 0 ? 'dein Konto ist im Minus' : `für die Verlängerung fehlen Credits (${formatCredits(price)} nötig)`}. ${p!.resumeMode === 'auto' ? 'Es läuft von selbst weiter, sobald genug da ist.' : 'Fortsetzen geht in der Bibliothek.'}`,
          link: LINK,
          dedupeKey: `shop-paused:${it.id}:${it.expiresAt.toISOString()}`,
        }, now)
        out.paused++
        continue
      }
      const until = plusDays(it.expiresAt, p!.periodDays!)
      await book(db, { memberId: it.memberId, amount: -price, source: 'subscription', ref: `item:${it.id}`, note: `Abo verlängert: ${it.name}`, dedupeKey: `renew:${it.id}:${it.expiresAt.toISOString()}` }, now)
      await db.update(s.shopPurchaseItem).set({ expiresAt: until, noticeAt: null }).where(eq(s.shopPurchaseItem.id, it.id))
      await logPurchase(db, { memberId: it.memberId, itemId: it.id, purchaseId: it.purchaseId, action: 'renewed', amount: price, note: `automatisch bis ${until.toISOString().slice(0, 10)}` }, now)
      await shopNotify(db, [it.memberId], { title: 'Abo verlängert', body: `„${it.name}“ läuft jetzt bis ${until.toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' })} (${formatCredits(price)} Credits).`, link: LINK, dedupeKey: `shop-renewed:${it.id}:${it.expiresAt.toISOString()}` }, now)
      out.renewed++
      continue
    }
    if (it.status === 'paused' && live && it.autoRenew && p!.resumeMode === 'auto') {
      const bal = await balanceOf(db, it.memberId)
      const price = (await eventPrice(db, p!, now)).price
      if (bal.balance < 0 || bal.available < price) continue
      const until = plusDays(now, p!.periodDays!)
      await book(db, { memberId: it.memberId, amount: -price, source: 'subscription', ref: `item:${it.id}`, note: `Abo fortgesetzt: ${it.name}`, dedupeKey: `renew:${it.id}:${(it.pausedAt ?? now).toISOString()}` }, now)
      await db.update(s.shopPurchaseItem).set({ status: 'active', expiresAt: until, pausedAt: null, noticeAt: null }).where(eq(s.shopPurchaseItem.id, it.id))
      await logPurchase(db, { memberId: it.memberId, itemId: it.id, purchaseId: it.purchaseId, action: 'resumed', amount: price }, now)
      await shopNotify(db, [it.memberId], { title: 'Abo läuft wieder', body: `„${it.name}“ läuft wieder bis ${until.toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' })}.`, link: LINK, dedupeKey: `shop-resumed:${it.id}:${now.toISOString()}` }, now)
      out.resumed++
      continue
    }
    if (it.status === 'active' && it.expiresAt && st.renewNoticeDays > 0 && !it.noticeAt && it.expiresAt.getTime() - now.getTime() <= st.renewNoticeDays * 86_400_000) {
      const when = it.expiresAt.toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' })
      await shopNotify(db, [it.memberId], {
        title: it.autoRenew && live ? 'Abo wird bald verlängert' : 'Abo läuft bald ab',
        body: it.autoRenew && live ? `„${it.name}“ wird am ${when} für ${formatCredits(p!.price)} Credits verlängert.` : `„${it.name}“ läuft am ${when} ab.`,
        link: LINK,
        dedupeKey: `shop-notice:${it.id}:${it.expiresAt.toISOString()}`,
      }, now)
      await db.update(s.shopPurchaseItem).set({ noticeAt: now }).where(eq(s.shopPurchaseItem.id, it.id))
      out.notices++
    }
  }
  // WUN-65: befristet vergebene Items (kein Abo) laufen ab
  out.expired += await expireFixedItems(db, now, opts)
  if (!opts.memberIds) out.cartReminders = await remindCarts(db, now)
  Object.assign(out, await runRequestTick(db, now, opts))
  out.giftsExpired = await expireGifts(db, now, opts)
  return out
}

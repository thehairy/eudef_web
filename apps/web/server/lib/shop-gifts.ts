/**
 * Punkteshop, Paket 5: Geschenke. Regeln: @eudef/domain shop-gifts.ts. Geld: Die Credits des Schenkers sind bis zur
 * Antwort vorgemerkt (Vormerkung `gift`, Bezug `gift:<id>`); Annehmen bucht sie ab (Credits: dem Beschenkten gut, die
 * Gebühr verfällt; Item: das Item kommt in die Bibliothek des Beschenkten), Ablehnen, Ablauf und Zurückziehen geben sie
 * frei. Individuelle Items werden beim Freischalten der Anfrage zum Geschenk (giftFromRequest).
 */
import { and, desc, eq, gte, inArray, lte, or, schema as s, sql } from '@eudef/db'
import {
  availableCredits, berlinMonth, checkCheckout, creditGiftError, formatCredits, GIFT_LIMITS, GIFT_TYPES, giftActions, giftFee, giftStatusLabel,
  productVisible, scopeText, type WeaponScope,
} from '@eudef/domain'
import { book, chargeHold, loadCreditsSettings, placeHold, releaseHold } from './credits.ts'
import { ServiceError } from './member-admin.ts'
import { type Db, today } from './people.ts'
import { eventPrice } from './shop-discounts.ts'
import { shopNotify } from './shop-notify.ts'
import { loadShopSettings, logPurchase, shopAccess, shopMembers } from './shop.ts'

type Gift = typeof s.shopGift.$inferSelect
type ProductRow = typeof s.shopProduct.$inferSelect

const REF = (id: number) => `gift:${id}`
export const GIFT_LINK = '/portal/bibliothek?reiter=geschenke'
const DAY = 86_400_000

async function giftOf(db: Db, id: number): Promise<Gift> {
  const [g] = await db.select().from(s.shopGift).where(eq(s.shopGift.id, id)).limit(1)
  if (!g) throw new ServiceError('Dieses Geschenk gibt es nicht.', 404)
  return g
}

async function nameOf(db: Db, id: number) {
  const [m] = await db.select({ callsign: s.member.callsign }).from(s.member).where(eq(s.member.id, id)).limit(1)
  return m?.callsign ?? 'jemand'
}

async function balanceOf(db: Db, memberId: number, lock = false) {
  const q = db.select({ balance: s.creditBalance.balance, held: s.creditBalance.held }).from(s.creditBalance).where(eq(s.creditBalance.memberId, memberId))
  const [b] = lock ? await q.for('update') : await q
  return b ? { account: true, balance: b.balance, available: availableCredits(b.balance, b.held) } : { account: false, balance: 0, available: 0 }
}

/** Darf diese Person beschenkt werden? (Shop nutzen dürfen, aktiv, nicht man selbst) */
async function checkRecipient(db: Db, fromId: number, toId: number) {
  if (fromId === toId) throw new ServiceError('Dir selbst kannst du nichts schenken.', 400)
  const [m] = await db.select({ id: s.member.id, kind: s.member.kind, dischargedOn: s.member.dischargedOn }).from(s.member).where(eq(s.member.id, toId)).limit(1)
  if (!m || m.kind !== 'person' || m.dischargedOn) throw new ServiceError('Diese Person gibt es nicht (mehr).', 404)
  const access = await shopAccess(db, toId)
  if (!access.rankOk) throw new ServiceError('Diese Person darf den Shop noch nicht nutzen und kann nicht beschenkt werden.', 409)
  return access
}

/** Mitglieder, die beschenkt werden dürfen (für die Auswahl): Shop nutzen dürfen und ein Credits-Konto haben */
export async function giftRecipients(db: Db, fromId: number) {
  const [members, accounts] = await Promise.all([shopMembers(db), db.select({ id: s.creditBalance.memberId }).from(s.creditBalance)])
  const has = new Set(accounts.map(a => a.id))
  return members.filter(m => m.id !== fromId && has.has(m.id))
}

/** Diesen Monat (Europe/Berlin) schon verschenkte Credits: offen oder angenommen */
async function monthUsed(db: Db, fromId: number, now: Date) {
  const rows = await db.select({ amount: s.shopGift.amount, at: s.shopGift.createdAt }).from(s.shopGift)
    .where(and(eq(s.shopGift.fromId, fromId), eq(s.shopGift.kind, 'credits'), inArray(s.shopGift.status, ['open', 'accepted']), gte(s.shopGift.createdAt, new Date(now.getTime() - 32 * DAY))))
  const m = berlinMonth(now)
  return rows.filter(r => berlinMonth(r.at) === m).reduce((a, r) => a + r.amount, 0)
}

const cleanMessage = (m: string | undefined) => (m ?? '').trim().slice(0, GIFT_LIMITS.message)

/* ------------------------------------------------------------------ Schenken */

export async function giveCredits(db: Db, fromId: number, input: { toId: number, amount: number, message?: string }, now = new Date()) {
  const [access, st, credits] = await Promise.all([shopAccess(db, fromId), loadShopSettings(db), loadCreditsSettings(db)])
  if (!credits.enabled) throw new ServiceError('Credits sind gerade ausgeschaltet.', 409)
  if (!access.rankOk) throw new ServiceError('Den Shop kannst du erst ab dem eingestellten Rang nutzen.', 403)
  await checkRecipient(db, fromId, input.toId)
  const [to] = await db.select({ id: s.creditBalance.memberId }).from(s.creditBalance).where(eq(s.creditBalance.memberId, input.toId)).limit(1)
  if (!to) throw new ServiceError('Diese Person hat noch kein Credits-Konto.', 409)
  const message = cleanMessage(input.message)
  const fee = giftFee(input.amount, st.giftFeePct)
  const id = await db.transaction(async (tx) => {
    const bal = await balanceOf(tx, fromId, true)
    if (!bal.account) throw new ServiceError('Du hast noch kein Credits-Konto.', 409)
    const err = creditGiftError({ amount: input.amount, fromId, toId: input.toId, monthUsed: await monthUsed(tx, fromId, now), monthly: st.giftCreditsMonthly, feePct: st.giftFeePct, balance: bal.balance, available: bal.available })
    if (err) throw new ServiceError(err, 409)
    const [ins] = await tx.insert(s.shopGift).values({
      kind: 'credits', fromId, toId: input.toId, amount: input.amount, fee, name: `${formatCredits(input.amount)} Credits`, message, status: 'open',
      expiresAt: new Date(now.getTime() + st.giftExpiryDays * DAY), createdAt: now,
    })
    const gid = (ins as unknown as { insertId: number }).insertId
    await placeHold(tx, { memberId: fromId, kind: 'gift', ref: REF(gid), amount: input.amount + fee, note: `Geschenk: ${formatCredits(input.amount)} Credits` }, now)
    await logPurchase(tx, { memberId: fromId, action: 'gift.credits', actorId: fromId, amount: input.amount, note: `Credits verschenkt${fee ? ` (Gebühr ${formatCredits(fee)})` : ''}`, data: { giftId: gid, toId: input.toId } }, now)
    return gid
  })
  await announce(db, await giftOf(db, id), now)
  return { id }
}

/** Item-Prüfung beim Beschenkten (Rang, Besitz, Kaufgrenze, Voraussetzung, Gesamtstückzahl), ohne Geld */
async function itemCheck(db: Db, toId: number, p: ProductRow, now: Date, opts: { steam: boolean }) {
  const [access, items, all] = await Promise.all([
    shopAccess(db, toId),
    db.select({ productId: s.shopPurchaseItem.productId, status: s.shopPurchaseItem.status, trial: s.shopPurchaseItem.trial }).from(s.shopPurchaseItem).where(eq(s.shopPurchaseItem.memberId, toId)),
    db.select({ id: s.shopProduct.id, name: s.shopProduct.name }).from(s.shopProduct),
  ])
  const check = checkCheckout([{
    id: p.id, name: p.name, type: p.type, status: p.status, price: p.price, limitPerMember: p.limitPerMember, stock: p.stock, sold: p.sold,
    requiresProductId: p.requiresProductId, requiresMode: p.requiresMode, availableFrom: p.availableFrom, availableTo: p.availableTo,
    periodDays: p.periodDays, trialDays: 0, trialOnce: true,
  }], {
    today: today(now), rankOk: access.rankOk, steamOk: opts.steam ? access.steamOk : true, account: true, balance: 0, available: Number.MAX_SAFE_INTEGER,
    items: items.filter((i): i is typeof i & { productId: number } => i.productId != null), productName: id => all.find(x => x.id === id)?.name ?? 'unbekannt',
  })
  const err = check.errors[0] ?? check.productErrors[p.id]
  return err ? err.replace(/^Du besitzt das schon\.$/, 'Die Person besitzt das schon.').replace(/^Du hast dieses Abo schon\..*$/, 'Die Person hat dieses Abo schon.') : null
}

export async function giveItem(db: Db, fromId: number, input: { toId: number, productId: number, message?: string }, now = new Date()) {
  const [access, st, credits] = await Promise.all([shopAccess(db, fromId), loadShopSettings(db), loadCreditsSettings(db)])
  if (!credits.enabled) throw new ServiceError('Credits sind gerade ausgeschaltet.', 409)
  if (!access.rankOk) throw new ServiceError('Den Shop kannst du erst ab dem eingestellten Rang nutzen.', 403)
  await checkRecipient(db, fromId, input.toId)
  const [p] = await db.select().from(s.shopProduct).where(eq(s.shopProduct.id, input.productId)).limit(1)
  if (!p || !productVisible(p, today(now)) || p.status !== 'active') throw new ServiceError('Dieses Produkt gibt es nicht (mehr).', 404)
  if (p.type === 'custom') throw new ServiceError('Individuelle Items verschenkst du über die Anfrage („Als Geschenk für …“).', 409)
  if (!GIFT_TYPES.includes(p.type)) throw new ServiceError('Dienstleistungen lassen sich nicht verschenken.', 409)
  if (p.confirm) throw new ServiceError('Produkte mit Bestätigung lassen sich nicht verschenken.', 409)
  const err = await itemCheck(db, input.toId, p, now, { steam: false })
  if (err) throw new ServiceError(err, 409)
  const classNames = (await db.select({ c: s.shopProductClass.className }).from(s.shopProductClass).where(eq(s.shopProductClass.productId, p.id))).map(x => x.c)
  const priced = await eventPrice(db, p, now)
  const message = cleanMessage(input.message)
  const id = await db.transaction(async (tx) => {
    const bal = await balanceOf(tx, fromId, true)
    if (!bal.account) throw new ServiceError('Du hast noch kein Credits-Konto.', 409)
    if (bal.balance < 0) throw new ServiceError('Dein Konto ist im Minus. Solange kannst du nichts verschenken.', 409)
    if (priced.price > bal.available) throw new ServiceError(`Nicht genug verfügbare Credits: ${formatCredits(priced.price)} nötig, ${formatCredits(bal.available)} verfügbar.`, 409)
    const [dupe] = await tx.select({ id: s.shopGift.id }).from(s.shopGift).where(and(eq(s.shopGift.toId, input.toId), eq(s.shopGift.productId, p.id), eq(s.shopGift.status, 'open'))).limit(1)
    if (dupe) throw new ServiceError('Für diese Person liegt dieses Produkt schon als offenes Geschenk bereit.', 409)
    const [ins] = await tx.insert(s.shopGift).values({
      kind: 'item', fromId, toId: input.toId, amount: priced.price, productId: p.id, name: p.name, type: p.type as 'permanent' | 'subscription' | 'seasonal',
      classNames, scope: p.scope, scopeClasses: p.scopeClasses, alwaysAllowed: p.alwaysAllowed, periodDays: p.periodDays, listPrice: p.price,
      discountNote: priced.rule ? `Event ${priced.rule.title}`.slice(0, 160) : '', message, status: 'open', expiresAt: new Date(now.getTime() + st.giftExpiryDays * DAY), createdAt: now,
    })
    const gid = (ins as unknown as { insertId: number }).insertId
    if (priced.price > 0) await placeHold(tx, { memberId: fromId, kind: 'gift', ref: REF(gid), amount: priced.price, note: `Geschenk: ${p.name}` }, now)
    await logPurchase(tx, { memberId: fromId, action: 'gift.item', actorId: fromId, amount: priced.price, note: `Verschenkt: ${p.name}`, data: { giftId: gid, toId: input.toId } }, now)
    return gid
  })
  await announce(db, await giftOf(db, id), now)
  return { id }
}

/**
 * Individuelles Item als Geschenk: beim Freischalten der Anfrage wird die Vormerkung der Anfrage zur Vormerkung des
 * Geschenks; der Beschenkte nimmt an oder lehnt ab wie bei jedem Geschenk.
 */
export async function giftFromRequest(db: Db, r: typeof s.shopRequest.$inferSelect, x: { className: string, scope: WeaponScope, scopeClasses: string[] }, now: Date) {
  const st = await loadShopSettings(db)
  const id = await db.transaction(async (tx) => {
    await releaseHold(tx, r.memberId, 'request', `request:${r.id}`, now)
    const [ins] = await tx.insert(s.shopGift).values({
      kind: 'item', fromId: r.memberId, toId: r.giftToId!, amount: r.price, productId: r.productId, name: r.title.slice(0, 128), type: 'custom',
      classNames: [x.className], scope: x.scope, scopeClasses: x.scope === 'alle' ? '' : x.scopeClasses.join(','), requestId: r.id, message: r.giftMessage,
      status: 'open', expiresAt: new Date(now.getTime() + st.giftExpiryDays * DAY), createdAt: now,
    })
    const gid = (ins as unknown as { insertId: number }).insertId
    if (r.price > 0) await placeHold(tx, { memberId: r.memberId, kind: 'gift', ref: REF(gid), amount: r.price, note: `Geschenk: ${r.title}` }, now)
    return gid
  })
  await announce(db, await giftOf(db, id), now)
  return id
}

async function announce(db: Db, g: Gift, now: Date) {
  const from = await nameOf(db, g.fromId)
  await shopNotify(db, [g.toId], {
    title: 'Du hast ein Geschenk bekommen',
    body: `${from} schenkt dir ${g.kind === 'credits' ? `${formatCredits(g.amount)} Credits` : `„${g.name}“`}.${g.message ? ` „${g.message.slice(0, 160)}“` : ''} Bitte annehmen oder ablehnen.`,
    link: GIFT_LINK,
    dedupeKey: `gift-new:${g.id}`,
  }, now)
}

/* ------------------------------------------------------------------ Antworten */

/** Status nur ändern, wenn das Geschenk noch offen ist (gleichzeitige Klicks, Job) */
async function close(db: Db, g: Gift, status: 'accepted' | 'declined' | 'expired' | 'withdrawn', now: Date, extra: Partial<typeof s.shopGift.$inferInsert> = {}) {
  const [res] = await db.update(s.shopGift).set({ status, answeredAt: now, ...extra }).where(and(eq(s.shopGift.id, g.id), eq(s.shopGift.status, 'open')))
  if (!(res as unknown as { affectedRows: number }).affectedRows) throw new ServiceError('Das Geschenk ist schon beantwortet.', 409)
}

export async function acceptGift(db: Db, memberId: number, id: number, now = new Date()) {
  const g = await giftOf(db, id)
  if (g.toId !== memberId) throw new ServiceError('Dieses Geschenk gibt es nicht.', 404)
  if (g.status !== 'open') throw new ServiceError('Das Geschenk ist schon beantwortet.', 409)
  const access = await shopAccess(db, memberId)
  if (!access.rankOk) throw new ServiceError('Den Shop kannst du erst ab dem eingestellten Rang nutzen.', 403)
  if (g.kind === 'item') {
    if (!access.steamOk) throw new ServiceError('Bitte zuerst dein Steam-Konto im Profil verknüpfen, damit das Item im Arsenal ankommt.', 409)
    if (g.type !== 'custom' && g.productId) {
      const [p] = await db.select().from(s.shopProduct).where(eq(s.shopProduct.id, g.productId)).limit(1)
      if (p) {
        const err = await itemCheck(db, memberId, { ...p, status: 'active', availableFrom: null, availableTo: null }, now, { steam: true })
        if (err) throw new ServiceError(`${err} Du kannst das Geschenk nur ablehnen.`, 409)
      }
    }
  }
  const from = await nameOf(db, g.fromId)
  let itemId: number | null = null
  await db.transaction(async (tx) => {
    await close(tx, g, 'accepted', now)
    const entryId = g.amount + g.fee > 0
      ? await chargeHold(tx, { memberId: g.fromId, kind: 'gift', ref: REF(g.id), source: 'gift', note: g.kind === 'credits' ? `Geschenk an ${(await nameOf(tx, g.toId))}` : `Geschenk: ${g.name}`, fallback: g.amount + g.fee }, now)
      : null
    if (g.kind === 'credits') {
      await book(tx, { memberId: g.toId, amount: g.amount, source: 'gift', ref: REF(g.id), note: `Geschenk von ${from}`, dedupeKey: `gift-in:${g.id}` }, now)
      return
    }
    const [pur] = await tx.insert(s.shopPurchase).values({ memberId: g.toId, total: g.amount, entryId, discount: g.listPrice != null ? Math.max(0, g.listPrice - g.amount) : 0, createdAt: now })
    const purchaseId = (pur as unknown as { insertId: number }).insertId
    const sub = g.type === 'subscription'
    const [ins] = await tx.insert(s.shopPurchaseItem).values({
      purchaseId, memberId: g.toId, productId: g.productId, name: g.name, type: g.type ?? 'permanent', price: g.amount, listPrice: g.listPrice,
      discountNote: g.discountNote, giftId: g.id, status: 'active', classNames: g.classNames ?? [], scope: g.scope, scopeClasses: g.scopeClasses,
      alwaysAllowed: g.alwaysAllowed, autoRenew: false, startedAt: now, expiresAt: sub ? new Date(now.getTime() + (g.periodDays ?? 30) * DAY) : null, createdAt: now,
    })
    itemId = (ins as unknown as { insertId: number }).insertId
    // Gesamtstückzahl: individuelle Items hat die Anfrage schon gezählt
    if (g.productId && g.type !== 'custom') await tx.update(s.shopProduct).set({ sold: sql`${s.shopProduct.sold} + 1` }).where(eq(s.shopProduct.id, g.productId))
    if (g.requestId) await tx.update(s.shopRequest).set({ itemId, paid: g.amount }).where(eq(s.shopRequest.id, g.requestId))
    await tx.update(s.shopGift).set({ itemId }).where(eq(s.shopGift.id, g.id))
    await logPurchase(tx, { memberId: g.toId, purchaseId, itemId, action: 'gift.accepted', actorId: memberId, amount: g.amount, note: `Geschenk von ${from}: ${g.name}${g.type === 'custom' ? '' : ` (${scopeText(g.scope as WeaponScope, g.scopeClasses ? g.scopeClasses.split(',') : [])})`}` }, now)
  })
  await shopNotify(db, [g.fromId], { title: 'Geschenk angenommen', body: `${await nameOf(db, g.toId)} hat dein Geschenk angenommen: ${g.kind === 'credits' ? `${formatCredits(g.amount)} Credits` : `„${g.name}“`}.`, link: GIFT_LINK, dedupeKey: `gift-done:${g.id}` }, now)
  return { ok: true, itemId }
}

async function giveBack(db: Db, g: Gift, status: 'declined' | 'expired' | 'withdrawn', actorId: number | null, now: Date) {
  await db.transaction(async (tx) => {
    await close(tx, g, status, now)
    await releaseHold(tx, g.fromId, 'gift', REF(g.id), now)
    // Individuelles Item: Die Anfrage war schon „freigeschaltet“, das Item gibt es aber nicht
    if (g.requestId) await tx.update(s.shopRequest).set({ closeReason: `Geschenk ${giftStatusLabel(status).toLowerCase()}` }).where(eq(s.shopRequest.id, g.requestId))
    await logPurchase(tx, { memberId: g.fromId, action: `gift.${status}`, actorId, amount: g.amount + g.fee, note: `Geschenk ${giftStatusLabel(status).toLowerCase()}: ${g.name}, Credits wieder frei`, data: { giftId: g.id } }, now)
  })
}

export async function declineGift(db: Db, memberId: number, id: number, now = new Date()) {
  const g = await giftOf(db, id)
  if (g.toId !== memberId) throw new ServiceError('Dieses Geschenk gibt es nicht.', 404)
  await giveBack(db, g, 'declined', memberId, now)
  await shopNotify(db, [g.fromId], { title: 'Geschenk abgelehnt', body: `${await nameOf(db, g.toId)} hat „${g.name}“ abgelehnt. Deine Credits sind wieder frei.`, link: GIFT_LINK, dedupeKey: `gift-done:${g.id}` }, now)
  return { ok: true }
}

/**
 * WUN-36: Prüfer zieht das noch offene Geschenk aus einer freigeschalteten Anfrage zurück (Item löschen, bevor es
 * angenommen ist). Die Vormerkung beim Schenker wird frei; Schenker und Beschenkter hören davon.
 */
export async function withdrawRequestGift(db: Db, actorId: number, id: number, reason: string, now = new Date()) {
  const g = await giftOf(db, id)
  if (g.requestId == null) throw new ServiceError('Dieses Geschenk gehört zu keiner Anfrage.', 409)
  await giveBack(db, g, 'withdrawn', actorId, now)
  await shopNotify(db, [g.toId], { title: 'Geschenk zurückgezogen', body: `„${g.name}“ wurde gelöscht und ist kein Geschenk mehr. ${reason}`.trim(), link: GIFT_LINK, dedupeKey: `gift-done:${g.id}` }, now)
  return { ok: true }
}

export async function withdrawGift(db: Db, memberId: number, id: number, now = new Date()) {
  const g = await giftOf(db, id)
  if (g.fromId !== memberId) throw new ServiceError('Dieses Geschenk gibt es nicht.', 404)
  await giveBack(db, g, 'withdrawn', memberId, now)
  return { ok: true }
}

/** Job shop:tick: unbeantwortete Geschenke nach der Frist ablehnen */
export async function expireGifts(db: Db, now = new Date(), opts: { memberIds?: readonly number[] } = {}): Promise<number> {
  const rows = await db.select().from(s.shopGift).where(and(
    eq(s.shopGift.status, 'open'), lte(s.shopGift.expiresAt, now),
    opts.memberIds ? or(inArray(s.shopGift.fromId, [...opts.memberIds, 0]), inArray(s.shopGift.toId, [...opts.memberIds, 0])) : undefined,
  ))
  let n = 0
  for (const g of rows) {
    try {
      await giveBack(db, g, 'expired', null, now)
      await shopNotify(db, [g.fromId], { title: 'Geschenk abgelaufen', body: `„${g.name}“ wurde nicht rechtzeitig angenommen. Deine Credits sind wieder frei.`, link: GIFT_LINK, dedupeKey: `gift-done:${g.id}` }, now)
      n++
    }
    catch (e) {
      if (!(e instanceof ServiceError)) throw e
    }
  }
  return n
}

/* ------------------------------------------------------------------ Ansehen */

/** Meine Bibliothek › Geschenke: erhaltene und verschenkte, offene zuerst */
export async function myGifts(db: Db, memberId: number, now = new Date()) {
  const [rows, st, credits, bal] = await Promise.all([
    db.select().from(s.shopGift).where(or(eq(s.shopGift.toId, memberId), eq(s.shopGift.fromId, memberId))).orderBy(desc(s.shopGift.createdAt), desc(s.shopGift.id)).limit(200),
    loadShopSettings(db),
    loadCreditsSettings(db),
    balanceOf(db, memberId),
  ])
  const ids = [...new Set(rows.flatMap(r => [r.fromId, r.toId]))]
  const names = ids.length ? new Map((await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, ids))).map(m => [m.id, m.callsign])) : new Map<number, string>()
  const view = (g: Gift) => ({
    id: g.id, kind: g.kind, name: g.name, amount: g.amount, fee: g.fee, type: g.type, message: g.message, status: g.status, statusLabel: giftStatusLabel(g.status),
    from: names.get(g.fromId) ?? 'gelöscht', to: names.get(g.toId) ?? 'gelöscht', createdAt: g.createdAt.toISOString(), expiresAt: g.expiresAt?.toISOString() ?? null,
    answeredAt: g.answeredAt?.toISOString() ?? null, scopeText: g.kind === 'item' ? scopeText(g.scope as WeaponScope, g.scopeClasses ? g.scopeClasses.split(',') : []) : null,
    actions: giftActions(g, memberId),
  })
  return {
    currency: credits.currency,
    available: bal.available,
    settings: { monthly: st.giftCreditsMonthly, feePct: st.giftFeePct, expiryDays: st.giftExpiryDays },
    monthUsed: await monthUsed(db, memberId, now),
    received: rows.filter(r => r.toId === memberId).sort((a, b) => Number(b.status === 'open') - Number(a.status === 'open')).map(view),
    sent: rows.filter(r => r.fromId === memberId).map(view),
  }
}

/** Anzahl offener, erhaltener Geschenke (Hinweis in der Bibliothek) */
export async function openGiftCount(db: Db, memberId: number) {
  const [r] = await db.select({ n: sql<number>`COUNT(*)`.mapWith(Number) }).from(s.shopGift).where(and(eq(s.shopGift.toId, memberId), eq(s.shopGift.status, 'open')))
  return r?.n ?? 0
}

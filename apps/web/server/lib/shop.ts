/**
 * Punkteshop, Paket 3: Einstellungen, Katalog (Produkte und Tags verwalten), Shop-Ansicht für Mitglieder, Warenkorb
 * und Kauf. Ein Warenkorb ist eine Buchung (alles oder nichts): Produkte ohne Bestätigungspflicht werden in derselben
 * Transaktion abgebucht und sofort aktiv, Produkte mit Bestätigungspflicht werden vorgemerkt. Die Spieler-Items kommen
 * über den Spiegel in shop-arma.ts in die Arma-DB, Bibliothek, Abos und Rückgabe stehen in shop-library.ts.
 * Regeln: @eudef/domain shop.ts.
 */
import { and, asc, desc, eq, inArray, isNull, schema as s, sql } from '@eudef/db'
import {
  availableCredits, CART_TYPES, checkCheckout, type CheckoutProduct, CLASS_NAME_RE, DEFAULT_REQUEST_TERMS, normalizeCode, normalizeRequestTerms, normalizeShopSettings, OWNED_STATUSES, plusDays,
  priorityLabel, priorityOptions, priorityText, type RequestTerms,
  type ProductDraft, productError, productVisible, SHOP_SETTING, type ShopSettings, seasonState, seasonText, TAKEOVER_RANK_DEFAULT,
  applyTerm, bestPrice, isArsenalName, subscriptionTerms, trialApplies, WEAPON_POOLS, type WeaponScope,
} from '@eudef/domain'
import { book, loadCreditsSettings, placeHold } from './credits.ts'
import { afterProductSaved } from './credit-regulators.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { sniffImage } from './briefing-attachments.ts'
import { notifyMembers, resolveAudience } from './notifications.ts'
import { shopNotify } from './shop-notify.ts'
import { loadDiscounts, priceCart, pricesOf, targetOf } from './shop-discounts.ts'
import { type Db, loadRanks, today } from './people.ts'
import { deleteUploads, storeUpload } from './uploads.ts'

/* ------------------------------------------------------------------ Einstellungen */

export async function loadShopSettings(db: Db): Promise<ShopSettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, SHOP_SETTING)).limit(1)
  return normalizeShopSettings(row?.value)
}

export async function saveShopSettings(db: Db, actor: Actor, patch: Partial<ShopSettings>): Promise<ShopSettings> {
  const before = await loadShopSettings(db)
  if (patch.minRankId != null && !(await loadRanks(db)).byId.has(patch.minRankId)) throw new ServiceError('Diesen Rang gibt es nicht mehr.', 400)
  const next = normalizeShopSettings({ ...before, ...patch })
  await db.insert(s.setting).values({ key: SHOP_SETTING, value: next, updatedById: actor.id }).onDuplicateKeyUpdate({ set: { value: next, updatedById: actor.id } })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'shop.settings', entity: 'setting', entityId: SHOP_SETTING, data: { ...next } })
  return next
}

/** Darf die Person den Shop nutzen? Shop ab Rang (Standard Jäger), aktiv, kein Platzhalter; Steam getrennt geprüft */
export async function shopAccess(db: Db, memberId: number, settings?: ShopSettings) {
  const st = settings ?? await loadShopSettings(db)
  const [ranks, [m], [steam]] = await Promise.all([
    loadRanks(db),
    db.select({ kind: s.member.kind, rankId: s.member.rankId, dischargedOn: s.member.dischargedOn }).from(s.member).where(eq(s.member.id, memberId)).limit(1),
    db.select({ id: s.externalIdentity.externalId }).from(s.externalIdentity).where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'steam'))).limit(1),
  ])
  const min = st.minRankId ? ranks.byId.get(st.minRankId) : ranks.list.find(r => r.name === TAKEOVER_RANK_DEFAULT)
  const own = m?.rankId ? ranks.byId.get(m.rankId) : undefined
  const rankOk = !!m && m.kind === 'person' && !m.dischargedOn && !!own && (!min || own.key >= min.key)
  return { rankOk, steamOk: !st.requireSteam || !!steam, steamLinked: !!steam, minRank: min?.name ?? null, settings: st }
}

/** Alle, die den Shop nutzen dürfen (Auswahl beim Schenken), alphabetisch */
export async function shopMembers(db: Db) {
  const st = await loadShopSettings(db)
  const [ranks, rows] = await Promise.all([
    loadRanks(db),
    db.select({ id: s.member.id, callsign: s.member.callsign, rankId: s.member.rankId }).from(s.member).where(and(eq(s.member.kind, 'person'), isNull(s.member.dischargedOn))),
  ])
  const min = st.minRankId ? ranks.byId.get(st.minRankId) : ranks.list.find(r => r.name === TAKEOVER_RANK_DEFAULT)
  return rows.filter((m) => {
    const own = m.rankId ? ranks.byId.get(m.rankId) : undefined
    return !!own && (!min || own.key >= min.key)
  }).map(({ id, callsign }) => ({ id, callsign })).sort((a, b) => a.callsign.localeCompare(b.callsign, 'de'))
}

/** Personen mit dem Recht „Käufe bestätigen und erstatten“ (und Superuser) */
export async function purchaseStaff(db: Db): Promise<number[]> {
  return resolveAudience(db, { careerIds: [], postIds: [], memberIds: [], permissions: ['shop.purchases'] })
}

/** Eintrag im Kaufprotokoll (nur Anfügen) */
export async function logPurchase(db: Db, e: { memberId: number | null, purchaseId?: number | null, itemId?: number | null, action: string, actorId?: number | null, amount?: number | null, note?: string, data?: unknown }, now = new Date()) {
  await db.insert(s.shopPurchaseLog).values({
    memberId: e.memberId, purchaseId: e.purchaseId ?? null, itemId: e.itemId ?? null, action: e.action, actorId: e.actorId ?? null,
    amount: e.amount ?? null, note: (e.note ?? '').slice(0, 512), data: e.data ?? null, at: now,
  })
}

/* ------------------------------------------------------------------ Produkte laden */

export type ProductRow = typeof s.shopProduct.$inferSelect

const poolsOf = (v: string) => v.split(',').map(x => x.trim()).filter(Boolean)

async function productExtras(db: Db, ids: number[]) {
  if (!ids.length) return { classes: new Map<number, string[]>(), tags: new Map<number, number[]>() }
  const [cls, tags] = await Promise.all([
    db.select().from(s.shopProductClass).where(inArray(s.shopProductClass.productId, ids)).orderBy(asc(s.shopProductClass.sort), asc(s.shopProductClass.className)),
    db.select().from(s.shopProductTag).where(inArray(s.shopProductTag.productId, ids)),
  ])
  const classes = new Map<number, string[]>()
  for (const c of cls) classes.set(c.productId, [...classes.get(c.productId) ?? [], c.className])
  const tagMap = new Map<number, number[]>()
  for (const t of tags) tagMap.set(t.productId, [...tagMap.get(t.productId) ?? [], t.tagId])
  return { classes, tags: tagMap }
}

/** Adresse des Produktbilds; die Upload-ID im Query hält den Browser-Cache beim Austausch aktuell */
export const productImageUrl = (p: { id: number, imageUploadId: number | null }) => (p.imageUploadId ? `/api/shop-products/${p.id}/image?v=${p.imageUploadId}` : null)

export const PRODUCT_IMAGE_MAX_BYTES = 3 * 1024 * 1024

/** Produktbild hochladen (PNG, JPG, WebP bis 3 MB); ersetzt ein vorhandenes */
export async function setProductImage(db: Db, actor: Actor, id: number, base64: string) {
  const buf = Buffer.from(base64, 'base64')
  if (!buf.length) throw new ServiceError('Bitte ein Bild wählen.', 400)
  if (buf.length > PRODUCT_IMAGE_MAX_BYTES) throw new ServiceError('Das Bild ist größer als 3 MB.', 400)
  const mime = sniffImage(buf)
  if (!mime) throw new ServiceError('Bitte ein Bild wählen (PNG, JPG oder WebP).', 400)
  const [p] = await db.select({ id: s.shopProduct.id, old: s.shopProduct.imageUploadId }).from(s.shopProduct).where(eq(s.shopProduct.id, id)).limit(1)
  if (!p) throw new ServiceError('Dieses Produkt gibt es nicht mehr.', 404)
  const uploadId = await storeUpload(db, { kind: 'shop_product', mime, data: buf, uploadedById: actor.id })
  await db.update(s.shopProduct).set({ imageUploadId: uploadId }).where(eq(s.shopProduct.id, id))
  await deleteUploads(db, [p.old])
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'shop.product.image', entity: 'shop_product', entityId: String(id), data: { mime, bytes: buf.length } })
  return { image: productImageUrl({ id, imageUploadId: uploadId }) }
}

export async function removeProductImage(db: Db, actor: Actor, id: number) {
  const [p] = await db.select({ old: s.shopProduct.imageUploadId }).from(s.shopProduct).where(eq(s.shopProduct.id, id)).limit(1)
  if (!p) throw new ServiceError('Dieses Produkt gibt es nicht mehr.', 404)
  await db.update(s.shopProduct).set({ imageUploadId: null }).where(eq(s.shopProduct.id, id))
  await deleteUploads(db, [p.old])
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'shop.product.image.remove', entity: 'shop_product', entityId: String(id), data: {} })
}

export async function listTags(db: Db) {
  return db.select().from(s.shopTag).orderBy(asc(s.shopTag.sort), asc(s.shopTag.name))
}

function draftOf(p: ProductRow, classNames: string[], tagIds: number[]): ProductDraft {
  return {
    name: p.name, description: p.description, type: p.type, tagIds, classNames, scope: p.scope, scopeClasses: poolsOf(p.scopeClasses),
    alwaysAllowed: p.alwaysAllowed, price: p.price, minPrice: p.minPrice, maxPrice: p.maxPrice, limitPerMember: p.limitPerMember, stock: p.stock,
    requiresProductId: p.requiresProductId, requiresMode: p.requiresMode, confirm: p.confirm, confirmDays: p.confirmDays, returnable: p.returnable,
    returnDays: p.returnDays, refundMode: p.refundMode, refundValue: p.refundValue, periodDays: p.periodDays, trialDays: p.trialDays, trialOnce: p.trialOnce,
    periodOptions: p.periodOptions ?? [],
    resumeMode: p.resumeMode, availableFrom: p.availableFrom, availableTo: p.availableTo, hiddenOutside: p.hiddenOutside,
    terms: termsOf(p),
  }
}

/** Was Käufer vor einer Anfrage wissen müssen: Gebühren, Erstattung, wählbare Prioritäten */
function requestInfo(p: ProductRow, currency: string) {
  const t = termsOf(p)
  return {
    fee: p.type === 'service' ? t.requestFee : 0,
    rejectionFee: p.type === 'custom' ? t.rejectionFee : 0,
    refundPct: t.planningRefundPct,
    priorities: priorityOptions(t).map(k => ({ key: k, label: priorityLabel(k), text: k === 'normal' ? '' : priorityText(k === 'high' ? t.prioHigh : t.prioLow, k, currency) })),
  }
}

/** Bedingungen für Anfragen aus der Produktzeile */
export function termsOf(p: ProductRow): RequestTerms {
  return {
    rejectionFee: p.rejectionFee, requestFee: p.requestFee, planningRefundPct: p.planningRefundPct, maxRounds: p.maxRounds, deadlineDays: p.deadlineDays,
    providerId: p.providerId, prioHigh: { mode: p.prioHighMode, value: p.prioHighValue }, prioLow: { mode: p.prioLowMode, value: p.prioLowValue }, linkItem: p.linkItem,
  }
}

/* ------------------------------------------------------------------ Katalog verwalten (Recht shop.catalog) */

/** Alle Produkte mit Formularwerten, Tags, verkauften und aktiven Stück */
export async function catalogAdmin(db: Db) {
  const [products, tags, credits] = await Promise.all([
    // Marktplatz-Angebote verwalten ihre Anbieter (Adminpanel › Shop › Marktplatz gibt sie frei)
    db.select().from(s.shopProduct).where(isNull(s.shopProduct.marketStatus)).orderBy(asc(s.shopProduct.status), asc(s.shopProduct.sort), asc(s.shopProduct.name)),
    listTags(db),
    loadCreditsSettings(db),
  ])
  const ids = products.map(p => p.id)
  const [{ classes, tags: tagMap }, owners] = await Promise.all([
    productExtras(db, ids),
    ids.length
      ? db.select({ productId: s.shopPurchaseItem.productId, n: sql<number>`COUNT(*)`.mapWith(Number) }).from(s.shopPurchaseItem)
          .where(and(inArray(s.shopPurchaseItem.productId, ids), inArray(s.shopPurchaseItem.status, ['pending', 'active', 'paused']))).groupBy(s.shopPurchaseItem.productId)
      : [],
  ])
  const day = today()
  const providerIds = await resolveAudience(db, { careerIds: [], postIds: [], memberIds: [], permissions: ['shop.services'] })
  const providers = providerIds.length
    ? await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, providerIds)).orderBy(asc(s.member.callsign))
    : []
  return {
    currency: credits.currency,
    tags,
    providers,
    products: products.map(p => ({
      id: p.id,
      status: p.status,
      sold: p.sold,
      image: productImageUrl(p),
      owners: owners.find(o => o.productId === p.id)?.n ?? 0,
      season: seasonText(p, day),
      /** Paket 6: Preis folgt dem Inflationsindex (Adminpanel › Shop › Credits › Regler) */
      autoPrice: p.autoPrice,
      draft: draftOf(p, classes.get(p.id) ?? [], tagMap.get(p.id) ?? []),
    })),
  }
}

async function checkProductRefs(db: Db, id: number | null, d: ProductDraft) {
  if (d.tagIds.length) {
    const found = await db.select({ id: s.shopTag.id }).from(s.shopTag).where(inArray(s.shopTag.id, d.tagIds))
    if (found.length !== new Set(d.tagIds).size) throw new ServiceError('Einen der Tags gibt es nicht mehr.', 400)
  }
  if (d.requiresProductId != null) {
    if (d.requiresProductId === id) throw new ServiceError('Ein Produkt kann nicht sich selbst voraussetzen.', 400)
    const [req] = await db.select({ id: s.shopProduct.id }).from(s.shopProduct).where(eq(s.shopProduct.id, d.requiresProductId)).limit(1)
    if (!req) throw new ServiceError('Das vorausgesetzte Produkt gibt es nicht mehr.', 400)
  }
}

/** Was ein gekauftes Item im Arsenal ausmacht (Bezeichnung, Klassennamen, Waffenklassen, immer erlaubt) */
interface ArmaFields { name: string, classNames: string[], scope: 'alle' | 'nur' | 'ausser', scopeClasses: string, alwaysAllowed: boolean }
const sameClasses = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((c, i) => c === b[i])
const armaFieldsDiffer = (a: ArmaFields, b: ArmaFields) => a.name !== b.name || !sameClasses(a.classNames, b.classNames) || a.scope !== b.scope
  || a.scopeClasses !== b.scopeClasses || a.alwaysAllowed !== b.alwaysAllowed
/** Gekaufte Items, die einer Produktänderung folgen: alles, was (wieder) im Arsenal stehen kann; Beendetes bleibt Stand des Kaufs */
const FOLLOW_STATUSES = ['pending', 'active', 'paused', 'expired'] as const

/**
 * WUN-34: Gekaufte Items und offene Geschenke eines Warenkorb-Produkts übernehmen Bezeichnung, Klassennamen,
 * Waffenklassen und „immer erlaubt“ vom Produkt. Der Spiegel schreibt die Arma-DB beim nächsten Abgleich neu (wie beim
 * Ändern individueller Items): neue Klassennamen kommen dazu, entfernte gehen raus, bleibende Zeilen werden neu
 * geschrieben, wenn sich mehr als die Klassennamen geändert hat. Preis, Laufzeit und Rückgabe bleiben Stand des Kaufs.
 */
async function followProductChange(db: Db, actorId: number, productId: number, after: ArmaFields, now: Date): Promise<number> {
  const items = await db.select({
    id: s.shopPurchaseItem.id, memberId: s.shopPurchaseItem.memberId, purchaseId: s.shopPurchaseItem.purchaseId, name: s.shopPurchaseItem.name,
    classNames: s.shopPurchaseItem.classNames, scope: s.shopPurchaseItem.scope, scopeClasses: s.shopPurchaseItem.scopeClasses, alwaysAllowed: s.shopPurchaseItem.alwaysAllowed,
  }).from(s.shopPurchaseItem).where(and(
    eq(s.shopPurchaseItem.productId, productId),
    inArray(s.shopPurchaseItem.type, [...CART_TYPES]),
    inArray(s.shopPurchaseItem.status, [...FOLLOW_STATUSES]),
  ))
  const changed = items.filter(it => armaFieldsDiffer(it, after))
  const set = { name: after.name, classNames: after.classNames, scope: after.scope, scopeClasses: after.scopeClasses, alwaysAllowed: after.alwaysAllowed }
  for (const it of changed) {
    await db.transaction(async (tx) => {
      await tx.update(s.shopPurchaseItem).set(set).where(eq(s.shopPurchaseItem.id, it.id))
      // Bleibende Klassennamen: Spiegelzeile vergessen, damit der Abgleich sie mit Bezeichnung und Limitierung neu schreibt
      const rest = { ...it, classNames: after.classNames }
      if (armaFieldsDiffer(rest, after) && after.classNames.length) {
        await tx.delete(s.shopArmaItem).where(and(eq(s.shopArmaItem.itemId, it.id), inArray(s.shopArmaItem.className, after.classNames)))
      }
    })
    await logPurchase(db, {
      memberId: it.memberId, purchaseId: it.purchaseId, itemId: it.id, action: 'product.modified', actorId,
      note: `Produkt geändert: ${after.classNames.join(', ') || 'keine Klassennamen'}`,
      data: { before: { name: it.name, classNames: it.classNames, scope: it.scope, scopeClasses: it.scopeClasses, alwaysAllowed: it.alwaysAllowed } },
    }, now)
  }
  // Offene Geschenke werden beim Annehmen zum Item: dann gleich mit dem neuen Stand
  await db.update(s.shopGift).set(set).where(and(eq(s.shopGift.productId, productId), eq(s.shopGift.kind, 'item'), eq(s.shopGift.status, 'open'), inArray(s.shopGift.type, ['permanent', 'subscription', 'seasonal'])))
  return changed.length
}

/**
 * Produkt anlegen oder ändern. Preis, Laufzeit und Rückgabe gelten für neue Käufe; Bezeichnung, Klassennamen,
 * Waffenklassen und „immer erlaubt“ ziehen bei gekauften Items nach (WUN-34, `followed` = Anzahl angepasster Items).
 */
export async function saveProduct(db: Db, actor: Actor, id: number | null, input: ProductDraft, opts: { pools?: readonly string[] } = {}) {
  const d: ProductDraft = {
    ...input,
    name: input.name.trim(),
    description: input.description.trim(),
    classNames: [...new Set(input.classNames.map(c => c.trim()).filter(Boolean))],
    tagIds: [...new Set(input.tagIds)],
    scopeClasses: input.scope === 'alle' ? [] : [...new Set(input.scopeClasses)],
    periodDays: input.type === 'subscription' ? input.periodDays : null,
    periodOptions: input.type === 'subscription' ? [...(input.periodOptions ?? [])].sort((a, b) => a.days - b.days) : [],
    trialDays: input.type === 'subscription' ? input.trialDays : 0,
    availableFrom: input.type === 'seasonal' ? input.availableFrom : null,
    availableTo: input.type === 'seasonal' ? input.availableTo : null,
  }
  // Erlaubt: aktuelle Waffenklassen (Route) und was das Produkt schon nennt (z. B. eine inzwischen gelöschte Klasse)
  let pools = opts.pools ?? WEAPON_POOLS
  if (id != null && d.scope !== 'alle') {
    const [own] = await db.select({ scopeClasses: s.shopProduct.scopeClasses }).from(s.shopProduct).where(eq(s.shopProduct.id, id)).limit(1)
    pools = [...pools, ...(own?.scopeClasses ?? '').split(',').filter(isArsenalName)]
  }
  const err = productError(d, pools)
  if (err) throw new ServiceError(err, 400)
  if (id != null) {
    const [own] = await db.select({ market: s.shopProduct.marketStatus }).from(s.shopProduct).where(eq(s.shopProduct.id, id)).limit(1)
    if (own?.market != null) throw new ServiceError('Marktplatz-Angebote ändert nur ihr Anbieter.', 409)
  }
  await checkProductRefs(db, id, d)
  const t = normalizeRequestTerms(input.terms ?? DEFAULT_REQUEST_TERMS)
  if (d.type === 'service' && t.providerId != null) {
    const [m] = await db.select({ id: s.member.id }).from(s.member).where(and(eq(s.member.id, t.providerId), eq(s.member.kind, 'person'), isNull(s.member.dischargedOn))).limit(1)
    if (!m) throw new ServiceError('Die zuständige Person gibt es nicht (mehr).', 400)
  }
  d.terms = t
  const values = {
    name: d.name, description: d.description, type: d.type, price: d.price, minPrice: d.minPrice, maxPrice: d.maxPrice, scope: d.scope,
    scopeClasses: d.scopeClasses.join(','), alwaysAllowed: d.alwaysAllowed, limitPerMember: d.limitPerMember, stock: d.stock,
    requiresProductId: d.requiresProductId, requiresMode: d.requiresMode, confirm: d.confirm, confirmDays: d.confirmDays, returnable: d.returnable,
    returnDays: d.returnDays, refundMode: d.refundMode, refundValue: d.refundValue, periodDays: d.periodDays, trialDays: d.trialDays,
    periodOptions: d.periodOptions?.length ? d.periodOptions : null,
    trialOnce: d.trialOnce, resumeMode: d.resumeMode, availableFrom: d.availableFrom, availableTo: d.availableTo, hiddenOutside: d.hiddenOutside,
    rejectionFee: t.rejectionFee, requestFee: t.requestFee, planningRefundPct: t.planningRefundPct, maxRounds: t.maxRounds, deadlineDays: t.deadlineDays,
    providerId: d.type === 'service' ? t.providerId : null, prioHighMode: t.prioHigh.mode, prioHighValue: t.prioHigh.value, prioLowMode: t.prioLow.mode,
    prioLowValue: t.prioLow.value, linkItem: t.linkItem,
  }
  let before: { price: number } | null = null
  const productId = await db.transaction(async (tx) => {
    let pid = id
    if (pid == null) {
      const [ins] = await tx.insert(s.shopProduct).values({ ...values, createdById: actor.id })
      pid = (ins as unknown as { insertId: number }).insertId
    }
    else {
      const [row] = await tx.select({ price: s.shopProduct.price }).from(s.shopProduct).where(eq(s.shopProduct.id, pid)).limit(1)
      if (!row) throw new ServiceError('Dieses Produkt gibt es nicht mehr.', 404)
      before = row
      await tx.update(s.shopProduct).set(values).where(eq(s.shopProduct.id, pid))
      await tx.delete(s.shopProductClass).where(eq(s.shopProductClass.productId, pid))
      await tx.delete(s.shopProductTag).where(eq(s.shopProductTag.productId, pid))
    }
    if (d.classNames.length) await tx.insert(s.shopProductClass).values(d.classNames.map((className, sort) => ({ productId: pid!, className, sort })))
    if (d.tagIds.length) await tx.insert(s.shopProductTag).values(d.tagIds.map(tagId => ({ productId: pid!, tagId })))
    return pid
  })
  await afterProductSaved(db, actor.id, productId, before, d)
  const followed = id != null && CART_TYPES.includes(d.type)
    ? await followProductChange(db, actor.id, productId, { name: d.name, classNames: d.classNames, scope: d.scope, scopeClasses: d.scopeClasses.join(','), alwaysAllowed: d.alwaysAllowed }, new Date())
    : 0
  await db.insert(s.auditLog).values({ actorId: actor.id, action: id == null ? 'shop.product.create' : 'shop.product.update', entity: 'shop_product', entityId: String(productId), data: { ...d, followed } })
  return { id: productId, followed }
}

/** Tags anlegen, umbenennen, sortieren, löschen (Produkte verlieren den Tag) */
export async function saveTags(db: Db, actor: Actor, input: { tags: { id: number | null, name: string }[], removed: number[] }) {
  const names = input.tags.map(t => t.name.trim())
  if (names.some(n => !n || n.length > 48)) throw new ServiceError('Tags brauchen einen Namen (höchstens 48 Zeichen).', 400)
  if (new Set(names.map(n => n.toLowerCase())).size !== names.length) throw new ServiceError('Ein Tag steht doppelt.', 400)
  await db.transaction(async (tx) => {
    if (input.removed.length) await tx.delete(s.shopTag).where(inArray(s.shopTag.id, input.removed))
    // Erst umbenennen auf vorläufige Namen, damit Tauschen nicht am eindeutigen Namen scheitert
    for (const t of input.tags) if (t.id != null) await tx.update(s.shopTag).set({ name: `~${t.id}~` }).where(eq(s.shopTag.id, t.id))
    for (const [sort, t] of input.tags.entries()) {
      if (t.id != null) await tx.update(s.shopTag).set({ name: t.name.trim(), sort }).where(eq(s.shopTag.id, t.id))
      else await tx.insert(s.shopTag).values({ name: t.name.trim(), sort })
    }
  })
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'shop.tags', entity: 'shop_tag', entityId: '', data: input })
  return listTags(db)
}

/* ------------------------------------------------------------------ Shop für Mitglieder */

/** Sichtbare Produkte mit Stand für die Person (besitzt, im Warenkorb, Testphase, warum nicht kaufbar) */
export async function shopView(db: Db, memberId: number, opts: { market?: boolean } = {}) {
  const [access, credits, rows, tags, cart, items] = await Promise.all([
    shopAccess(db, memberId),
    loadCreditsSettings(db),
    db.select().from(s.shopProduct).where(eq(s.shopProduct.status, 'active')).orderBy(asc(s.shopProduct.sort), asc(s.shopProduct.name)),
    listTags(db),
    db.select({ productId: s.shopCartItem.productId, periodDays: s.shopCartItem.periodDays }).from(s.shopCartItem).where(eq(s.shopCartItem.memberId, memberId)),
    db.select({ productId: s.shopPurchaseItem.productId, status: s.shopPurchaseItem.status, trial: s.shopPurchaseItem.trial }).from(s.shopPurchaseItem).where(eq(s.shopPurchaseItem.memberId, memberId)),
  ])
  const now = new Date()
  const day = today(now)
  // Marktplatz-Angebote nur mit Schalter shop.market
  const visible = rows.filter(p => productVisible(p, day) && (opts.market || p.marketStatus == null))
  const rules = await loadDiscounts(db, now)
  const sellerIds = [...new Set(visible.map(p => p.sellerId).filter((x): x is number => x != null))]
  const sellers = new Map(sellerIds.length ? (await db.select({ id: s.member.id, callsign: s.member.callsign }).from(s.member).where(inArray(s.member.id, sellerIds))).map(m => [m.id, m.callsign]) : [])
  const [{ classes, tags: tagMap }, priced] = await Promise.all([productExtras(db, visible.map(p => p.id)), pricesOf(db, visible, now, { rules })])
  const nameOf = new Map(rows.map(p => [p.id, p.name]))
  const mine = items.filter((i): i is typeof i & { productId: number } => i.productId != null)
  return {
    currency: credits.currency,
    access: { rankOk: access.rankOk, steamOk: access.steamOk, steamLinked: access.steamLinked, minRank: access.minRank, requireSteam: access.settings.requireSteam },
    tags,
    cart: cart.map(c => c.productId),
    products: visible.map((p) => {
      const owned = mine.filter(i => i.productId === p.id && OWNED_STATUSES.includes(i.status))
      const st = seasonState(p, day)
      const pr = priced.get(p.id)!
      const rule = pr.rule ? rules.find(r => r.id === pr.rule!.id) ?? null : null
      return {
        id: p.id,
        name: p.name,
        description: p.description,
        image: productImageUrl(p),
        type: p.type,
        /** Preis nach Event bzw. Aktion; listPrice = regulärer Preis */
        price: pr.price,
        listPrice: p.price,
        discount: rule
          ? { kind: rule.kind, title: rule.title, endsAt: rule.endsAt?.toISOString() ?? null, left: rule.kind === 'offer' && rule.stock != null ? Math.max(0, rule.stock - rule.sold) : null }
          : null,
        periodDays: p.periodDays,
        /**
         * WUN-35: wählbare Laufzeiten (kürzeste zuerst) mit Preis nach Event bzw. Aktion; ein fester Sonderpreis gilt nur
         * für die Hauptlaufzeit. Leer = keine Wahl. `cartDays` = Laufzeit im Warenkorb.
         */
        terms: subscriptionTerms(p).length > 1
          ? subscriptionTerms(p).map(t => ({ days: t.days, pct: t.pct, main: t.main, listPrice: t.price, price: t.main ? pr.price : bestPrice(targetOf(applyTerm(p, t.days), tagMap), rules, now).price }))
          : [],
        cartDays: cart.find(c => c.productId === p.id)?.periodDays ?? null,
        trialDays: trialApplies(p, mine) ? p.trialDays : 0,
        tagIds: tagMap.get(p.id) ?? [],
        classNames: classes.get(p.id) ?? [],
        scope: p.scope as WeaponScope,
        scopeClasses: poolsOf(p.scopeClasses),
        alwaysAllowed: p.alwaysAllowed,
        confirm: p.confirm,
        returnable: p.returnable,
        returnDays: p.returnDays,
        refund: p.refundMode === 'pct' ? `${p.refundValue} %` : `${p.refundValue.toLocaleString('de-DE')} ${credits.currency}`,
        limitPerMember: p.limitPerMember,
        left: p.stock != null ? Math.max(0, p.stock - p.sold) : null,
        requires: p.requiresProductId != null ? { name: nameOf.get(p.requiresProductId) ?? 'unbekannt', mode: p.requiresMode } : null,
        season: seasonText(p, day),
        buyable: CART_TYPES.includes(p.type) && st !== 'before' && st !== 'after',
        request: p.type === 'custom' || p.type === 'service' ? requestInfo(p, credits.currency) : null,
        owned: owned.length > 0,
        ownedStatus: owned[0]?.status ?? null,
        /** Marktplatz: Angebot eines Mitglieds (eigene lassen sich nicht anfragen) */
        seller: p.sellerId != null ? { callsign: sellers.get(p.sellerId) ?? '', mine: p.sellerId === memberId } : null,
      }
    }),
  }
}

/* ------------------------------------------------------------------ Warenkorb */

/** In den Warenkorb; Abo mit gewählter Laufzeit (null = Hauptlaufzeit). Liegt es schon drin, ändert sich nur die Laufzeit. */
export async function addToCart(db: Db, memberId: number, productId: number, now = new Date(), periodDays: number | null = null) {
  const [p] = await db.select().from(s.shopProduct).where(eq(s.shopProduct.id, productId)).limit(1)
  if (!p || !productVisible(p, today(now))) throw new ServiceError('Dieses Produkt gibt es nicht (mehr).', 404)
  if (!CART_TYPES.includes(p.type)) throw new ServiceError('Dieses Produkt läuft als Anfrage, nicht über den Warenkorb.', 409)
  const term = periodDays == null ? null : subscriptionTerms(p).find(t => t.days === periodDays)
  if (periodDays != null && !term) throw new ServiceError('Diese Laufzeit gibt es bei diesem Produkt nicht (mehr).', 400)
  const days = term && !term.main ? term.days : null
  await db.insert(s.shopCartItem).values({ memberId, productId, periodDays: days, addedAt: now }).onDuplicateKeyUpdate({ set: { periodDays: days } })
  return cartView(db, memberId, now)
}

export async function removeFromCart(db: Db, memberId: number, productId: number, now = new Date()) {
  await db.delete(s.shopCartItem).where(and(eq(s.shopCartItem.memberId, memberId), eq(s.shopCartItem.productId, productId)))
  return cartView(db, memberId, now)
}

async function checkoutInput(db: Db, memberId: number, productIds: number[]) {
  const [products, items, [bal], all] = await Promise.all([
    productIds.length ? db.select().from(s.shopProduct).where(inArray(s.shopProduct.id, productIds)) : [],
    db.select({ productId: s.shopPurchaseItem.productId, status: s.shopPurchaseItem.status, trial: s.shopPurchaseItem.trial }).from(s.shopPurchaseItem).where(eq(s.shopPurchaseItem.memberId, memberId)),
    db.select({ balance: s.creditBalance.balance, held: s.creditBalance.held }).from(s.creditBalance).where(eq(s.creditBalance.memberId, memberId)).limit(1),
    db.select({ id: s.shopProduct.id, name: s.shopProduct.name }).from(s.shopProduct),
  ])
  return { products, items: items.filter((i): i is typeof i & { productId: number } => i.productId != null), bal, nameOf: new Map(all.map(p => [p.id, p.name])) }
}

/** Produkt mit gewählter Abo-Laufzeit (applyTerm) */
type TermedProduct = ProductRow & { onlyPct: boolean }

/** Laufzeiten zur Auswahl im Warenkorb (leer = keine Wahl) */
const termChoices = (p: ProductRow) => {
  const terms = subscriptionTerms(p)
  return terms.length > 1 ? terms.map(t => ({ days: t.days, price: t.price, main: t.main })) : []
}

const asCheckout = (p: ProductRow): CheckoutProduct => ({
  id: p.id, name: p.name, type: p.type, status: p.status, price: p.price, limitPerMember: p.limitPerMember, stock: p.stock, sold: p.sold,
  requiresProductId: p.requiresProductId, requiresMode: p.requiresMode, availableFrom: p.availableFrom, availableTo: p.availableTo,
  periodDays: p.periodDays, trialDays: p.trialDays, trialOnce: p.trialOnce,
})

/** Warenkorb mit Prüfung (dieselbe wie beim Kauf) */
export async function cartView(db: Db, memberId: number, now = new Date(), coupon: string | null = null) {
  const cart = await db.select({ productId: s.shopCartItem.productId, periodDays: s.shopCartItem.periodDays, addedAt: s.shopCartItem.addedAt }).from(s.shopCartItem)
    .where(eq(s.shopCartItem.memberId, memberId)).orderBy(asc(s.shopCartItem.addedAt))
  const [access, credits, input] = await Promise.all([shopAccess(db, memberId), loadCreditsSettings(db), checkoutInput(db, memberId, cart.map(c => c.productId))])
  const balance = input.bal?.balance ?? 0
  const available = availableCredits(balance, input.bal?.held ?? 0)
  // Abo-Laufzeit (WUN-35): Preis, Mindestpreis und Tage der gewählten Laufzeit; alles danach rechnet damit
  const ordered = cart.map((c) => {
    const p = input.products.find(x => x.id === c.productId)
    return p ? applyTerm(p, c.periodDays) : null
  }).filter((p): p is TermedProduct => !!p)
  const pricing = await priceCart(db, memberId, ordered, input.items, coupon, now)
  const check = checkCheckout(ordered.map(asCheckout), {
    today: today(now), rankOk: access.rankOk, steamOk: access.steamOk, account: !!input.bal, balance, available, items: input.items,
    productName: id => input.nameOf.get(id) ?? 'unbekannt', prices: pricing.prices,
  })
  return {
    currency: credits.currency,
    available,
    lines: ordered.map((p) => {
      const l = check.lines.find(x => x.productId === p.id)!
      const pl = pricing.lines.get(p.id)!
      return {
        productId: p.id, name: p.name, type: p.type, price: l.price, listPrice: p.price, trialDays: l.trialDays, periodDays: p.periodDays, confirm: p.confirm,
        discountNote: l.trialDays ? '' : pl.note, error: check.productErrors[p.id] ?? null,
        /** Wählbare Laufzeiten mit Listenpreis (leer = keine Wahl) */
        terms: termChoices(input.products.find(x => x.id === p.id)!),
      }
    }),
    total: check.total,
    /** Ersparnis gegenüber den Listenpreisen (Events, Aktionen, Gutschein) */
    discount: pricing.discount,
    coupon: pricing.coupon,
    couponError: pricing.couponError,
    /** Gutschein gilt noch (der Browser darf ihn sich weiter merken), auch wenn er auf nichts im Warenkorb passt */
    couponValid: pricing.couponValid,
    errors: check.errors,
    ok: check.ok && !pricing.couponError,
  }
}

/**
 * Kaufen: der ganze Warenkorb oder nichts. Prüft unter Sperre des Kontos erneut (Doppelklick, zwei Tabs), legt den Kauf
 * mit allen Items an, bucht den sofort fälligen Teil in einer Buchung ab und merkt Produkte mit Bestätigungspflicht vor.
 * `expect` = Produkt-IDs, die die Person gesehen hat; weicht der Korb ab, wird nichts gekauft.
 */
export async function checkout(db: Db, memberId: number, expect: number[], now = new Date(), opts: { coupon?: string | null, total?: number } = {}) {
  const cart = await db.select({ productId: s.shopCartItem.productId, periodDays: s.shopCartItem.periodDays }).from(s.shopCartItem).where(eq(s.shopCartItem.memberId, memberId))
  const ids = cart.map(c => c.productId)
  if ([...ids].sort().join(',') !== [...expect].sort().join(',')) throw new ServiceError('Der Warenkorb hat sich geändert. Bitte noch einmal prüfen.', 409)
  const [access, credits] = await Promise.all([shopAccess(db, memberId), loadCreditsSettings(db)])
  if (!credits.enabled) throw new ServiceError('Credits sind gerade ausgeschaltet.', 409)

  const res = await db.transaction(async (tx) => {
    // Konto sperren: parallele Käufe derselben Person warten hier
    await tx.select({ id: s.creditBalance.memberId }).from(s.creditBalance).where(eq(s.creditBalance.memberId, memberId)).for('update')
    const input = await checkoutInput(tx, memberId, ids)
    // Gesamtstückzahl: Produkte sperren, damit zwei Käufer nicht das letzte Stück bekommen
    if (ids.length) await tx.select({ id: s.shopProduct.id }).from(s.shopProduct).where(inArray(s.shopProduct.id, ids)).for('update')
    const products = cart.map((c) => {
      const p = input.products.find(x => x.id === c.productId)
      return p ? applyTerm(p, c.periodDays) : null
    }).filter((p): p is TermedProduct => !!p)
    // Aktionen (Stückzahl) und Gutschein sperren, dann Preise unter Sperre neu rechnen
    await tx.select({ id: s.shopDiscount.id }).from(s.shopDiscount).where(and(eq(s.shopDiscount.kind, 'offer'), eq(s.shopDiscount.active, true))).for('update')
    if (opts.coupon) await tx.select({ id: s.shopCoupon.id }).from(s.shopCoupon).where(eq(s.shopCoupon.code, normalizeCode(opts.coupon))).for('update')
    const pricing = await priceCart(tx, memberId, products, input.items, opts.coupon ?? null, now)
    if (pricing.couponError) throw new ServiceError(pricing.couponError, 409)
    const balance = input.bal?.balance ?? 0
    const check = checkCheckout(products.map(asCheckout), {
      today: today(now), rankOk: access.rankOk, steamOk: access.steamOk, account: !!input.bal, balance,
      available: availableCredits(balance, input.bal?.held ?? 0), items: input.items, productName: id => input.nameOf.get(id) ?? 'unbekannt',
      prices: pricing.prices,
    })
    if (!check.ok) {
      const first = check.errors[0] ?? Object.entries(check.productErrors).map(([id, e]) => `„${input.nameOf.get(Number(id))}“: ${e}`)[0]
      throw new ServiceError(first ?? 'Kauf nicht möglich.', 409)
    }
    if (opts.total != null && opts.total !== check.total) throw new ServiceError(`Der Preis hat sich geändert (jetzt ${check.total.toLocaleString('de-DE')} Credits). Bitte noch einmal prüfen.`, 409)
    const { classes } = await productExtras(tx, ids)
    const [ins] = await tx.insert(s.shopPurchase).values({ memberId, total: check.total, couponId: pricing.coupon?.id ?? null, discount: pricing.discount, createdAt: now })
    const purchaseId = (ins as unknown as { insertId: number }).insertId
    if (pricing.coupon) {
      await tx.insert(s.shopCouponRedemption).values({ couponId: pricing.coupon.id, memberId, purchaseId, amount: pricing.coupon.off, createdAt: now })
      await tx.update(s.shopCoupon).set({ used: sql`${s.shopCoupon.used} + 1` }).where(eq(s.shopCoupon.id, pricing.coupon.id))
    }
    const acc = { immediate: 0, held: [] as { itemId: number, price: number, name: string }[], names: [] as string[] }
    for (const p of products) {
      const line = check.lines.find(l => l.productId === p.id)!
      const pl = pricing.lines.get(p.id)!
      const pending = p.confirm
      // Aktion: ein Stück weniger (nicht in der Testphase)
      if (!line.trialDays && pl.base.rule?.kind === 'offer') await tx.update(s.shopDiscount).set({ sold: sql`${s.shopDiscount.sold} + 1` }).where(eq(s.shopDiscount.id, pl.base.rule.id))
      const [it] = await tx.insert(s.shopPurchaseItem).values({
        purchaseId, memberId, productId: p.id, name: p.name, type: p.type, price: line.price, listPrice: p.price, discountNote: line.trialDays ? '' : pl.note,
        status: pending ? 'pending' : 'active',
        classNames: classes.get(p.id) ?? [], scope: p.scope, scopeClasses: p.scopeClasses, alwaysAllowed: p.alwaysAllowed, trial: line.trialDays > 0,
        periodDays: p.type === 'subscription' && p.onlyPct ? p.periodDays : null,
        autoRenew: true, confirmBy: pending ? plusDays(now, p.confirmDays) : null, startedAt: pending ? null : now,
        expiresAt: !pending && p.type === 'subscription' ? plusDays(now, line.trialDays || p.periodDays || 30) : null, createdAt: now,
      })
      const itemId = (it as unknown as { insertId: number }).insertId
      await tx.update(s.shopProduct).set({ sold: sql`${s.shopProduct.sold} + 1` }).where(eq(s.shopProduct.id, p.id))
      if (pending) acc.held.push({ itemId, price: line.price, name: p.name })
      else acc.immediate += line.price
      acc.names.push(p.name)
      await logPurchase(tx, { memberId, purchaseId, itemId, action: pending ? 'ordered' : 'bought', actorId: memberId, amount: line.price, note: line.trialDays ? `Testphase ${line.trialDays} Tage` : pl.note ? `${pl.note} (statt ${p.price.toLocaleString('de-DE')})` : '' }, now)
    }
    if (acc.immediate > 0) {
      const entryId = await book(tx, { memberId, amount: -acc.immediate, source: 'purchase', ref: `purchase:${purchaseId}`, note: `Kauf: ${products.filter(p => !p.confirm).map(p => p.name).join(', ')}`.slice(0, 255), dedupeKey: `purchase:${purchaseId}` }, now)
      await tx.update(s.shopPurchase).set({ entryId }).where(eq(s.shopPurchase.id, purchaseId))
    }
    for (const h of acc.held) {
      if (h.price > 0) await placeHold(tx, { memberId, kind: 'purchase', ref: `item:${h.itemId}`, amount: h.price, note: `Kauf wartet auf Bestätigung: ${h.name}` }, now)
    }
    await tx.delete(s.shopCartItem).where(eq(s.shopCartItem.memberId, memberId))
    return { purchaseId, total: check.total, pending: acc.held.length, names: acc.names }
  })
  if (res.pending) {
    const staff = (await purchaseStaff(db)).filter(id => id !== memberId)
    if (staff.length) {
      await notifyMembers(db, staff, {
        title: 'Shop: Kauf wartet auf Bestätigung',
        body: `${res.pending} Item${res.pending === 1 ? '' : 's'} aus einem neuen Kauf warten auf Bestätigung.`,
        link: '/portal/admin/kaeufe',
        dedupeKey: `shop-pending:${res.purchaseId}`,
      }, now)
    }
  }
  return res
}

/** Einmalige Erinnerung an einen liegen gebliebenen Warenkorb (Job shop:tick) */
export async function remindCarts(db: Db, now = new Date()): Promise<number> {
  const st = await loadShopSettings(db)
  if (!st.cartReminderHours) return 0
  const due = new Date(now.getTime() - st.cartReminderHours * 3_600_000)
  const rows = await db.select({ memberId: s.shopCartItem.memberId, n: sql<number>`COUNT(*)`.mapWith(Number) }).from(s.shopCartItem)
    .where(and(sql`${s.shopCartItem.remindedAt} IS NULL`, sql`${s.shopCartItem.addedAt} <= ${due}`)).groupBy(s.shopCartItem.memberId)
  for (const r of rows) {
    await shopNotify(db, [r.memberId], {
      title: 'Dein Warenkorb wartet',
      body: `Im Shop liegen noch ${r.n} Produkt${r.n === 1 ? '' : 'e'} in deinem Warenkorb.`,
      link: '/portal/shop?warenkorb=1',
      dedupeKey: `shop-cart:${r.memberId}:${now.toISOString().slice(0, 10)}`,
    }, now)
    await db.update(s.shopCartItem).set({ remindedAt: now }).where(and(eq(s.shopCartItem.memberId, r.memberId), sql`${s.shopCartItem.remindedAt} IS NULL`))
  }
  return rows.length
}

/** Letzte Käufe einer Person (für die Statistik und Tests) */
export async function recentPurchases(db: Db, memberId: number, limit = 20) {
  return db.select().from(s.shopPurchase).where(eq(s.shopPurchase.memberId, memberId)).orderBy(desc(s.shopPurchase.createdAt)).limit(limit)
}

export { CLASS_NAME_RE }

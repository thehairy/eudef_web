/**
 * Punkteshop, Paket 6: Regler (nur Superuser). Einstellungen, Messung des Umlaufs, Inflationsindex mit Bezugs-Item,
 * Monatsabschluss (Verfall, Zinsen, Index-Stand, Preisautomatik), Preis übernehmen, Preisverlauf und die Ansicht fürs
 * Panel mit Vorschau und Vorschlägen. Regeln: @eudef/domain credit-regulators.ts. Die Gebühren für Geschenke und
 * Marktplatz bleiben in den Shop-Einstellungen; das Panel zeigt und speichert sie dort.
 */
import { and, desc, eq, gte, isNull, ne, schema as s, sql } from '@eudef/db'
import {
  autoPriceError, autoPriceFor, berlinDateTimeToUtc, DEPOSIT_HOLD, DEPOSIT_SETTING, normalizeDepositSettings, bpToIndex, CART_TYPES, creditIndex, decayAmount, formatCredits, interestAmount, indexToBp,
  lastClosedMonth, nextClosingDay, normalizeRegulatorSettings, normalizeShopSettings, periodLabel, purchasingPower, regulatorError,
  type RegulatorSettings, regulatorSuggestions, REGULATORS_SETTING, ruleAppliesTo, SHOP_SETTING, topShare,
} from '@eudef/domain'
import { book, loadCreditsSettings } from './credits.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import { notifyMembers } from './notifications.ts'
import type { Db } from './people.ts'

const DAY_MS = 24 * 60 * 60 * 1000

/* ------------------------------------------------------------------ Einstellungen */

export async function loadRegulators(db: Db): Promise<RegulatorSettings> {
  const [row] = await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, REGULATORS_SETTING)).limit(1)
  return normalizeRegulatorSettings(row?.value)
}

async function storeRegulators(db: Db, value: RegulatorSettings, actorId: number | null) {
  await db.insert(s.setting).values({ key: REGULATORS_SETTING, value, updatedById: actorId }).onDuplicateKeyUpdate({ set: { value, updatedById: actorId } })
}

/* ------------------------------------------------------------------ Messen */

interface Measure {
  accounts: number
  total: number
  /** Umlauf je Konto (Mittelwert, eine Nachkommastelle) */
  perAccount: number
  median: number
  values: number[]
  /** `deposit`: offen angelegtes Festgeld (ist Teil von `held`) */
  rows: { memberId: number, balance: number, held: number, deposit: number }[]
}

/**
 * Konten von Mitgliedern ohne Entlassung: Umlauf, Mittelwert und Median. Ist in den Festgeld-Einstellungen „Festgeld
 * zählt nicht zum Umlauf“ an, zählt angelegtes Festgeld nicht mit (Anlegen senkt den Index).
 */
async function measure(db: Db): Promise<Measure> {
  const [rows, deposits, [dep]] = await Promise.all([
    db.select({ memberId: s.creditBalance.memberId, balance: s.creditBalance.balance, held: s.creditBalance.held })
      .from(s.creditBalance).innerJoin(s.member, eq(s.member.id, s.creditBalance.memberId)).where(isNull(s.member.dischargedOn)),
    db.select({ memberId: s.creditHold.memberId, sum: sql<number>`SUM(${s.creditHold.amount})`.mapWith(Number) }).from(s.creditHold)
      .where(and(eq(s.creditHold.kind, DEPOSIT_HOLD), eq(s.creditHold.status, 'open'))).groupBy(s.creditHold.memberId),
    db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, DEPOSIT_SETTING)).limit(1),
  ])
  const depOf = new Map(deposits.map(r => [r.memberId, r.sum]))
  const exclude = normalizeDepositSettings(dep?.value).link.excludeFromIndex
  const list = rows.map(r => ({ ...r, deposit: depOf.get(r.memberId) ?? 0 }))
  const values = list.map(r => (exclude ? r.balance - r.deposit : r.balance))
  const total = values.reduce((a, b) => a + b, 0)
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const median = !sorted.length ? 0 : sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
  return { accounts: list.length, total, perAccount: list.length ? Math.round((total / list.length) * 10) / 10 : 0, median, values, rows: list }
}

/** Bezugs-Item: nur ein Katalog-Produkt (kein Marktplatz-Angebot) */
async function referenceProduct(db: Db, id: number | null) {
  if (!id) return null
  const [p] = await db.select({ id: s.shopProduct.id, name: s.shopProduct.name, price: s.shopProduct.price, autoPrice: s.shopProduct.autoPrice })
    .from(s.shopProduct).where(and(eq(s.shopProduct.id, id), isNull(s.shopProduct.marketStatus))).limit(1)
  return p ?? null
}

/** Inflationsindex jetzt (ohne Bezugs-Item oder Basis: null) */
export async function liveIndex(db: Db, st?: RegulatorSettings, m?: Measure) {
  const settings = st ?? await loadRegulators(db)
  const [ref, now] = await Promise.all([referenceProduct(db, settings.index.productId), m ?? measure(db)])
  return {
    product: ref ? { id: ref.id, name: ref.name, price: ref.price } : null,
    perAccount: now.perAccount,
    power: ref ? purchasingPower(now.perAccount, ref.price) : null,
    index: ref ? creditIndex({ perAccount: now.perAccount, price: ref.price }, settings.index.base) : null,
    base: settings.index.base,
  }
}

/** Ausgangswerte der Preisautomatik aller automatisch bepreisten Produkte neu setzen (jetziger Preis, Index 100) */
async function reanchorAutoPrices(db: Db) {
  await db.update(s.shopProduct).set({ autoBasePrice: sql`${s.shopProduct.price}`, autoBaseIndex: indexToBp(100) }).where(eq(s.shopProduct.autoPrice, true))
}

export interface RegulatorPatch {
  decay?: { enabled: boolean, pct: number, allowance: number }
  interest?: { enabled: boolean, pct: number, maxBalance: number, cap: number }
  index?: { productId: number | null }
  autoPrice?: { enabled: boolean, maxStepPct: number, roundTo: number }
  /** Basis des Index jetzt neu setzen (Index wieder 100) */
  rebase?: boolean
}

/**
 * Regler speichern. Verfall und Zinsen gelten ab dem ersten Monat, der nach dem Einschalten endet. Ein neues Bezugs-Item
 * oder „Basis neu setzen“ setzt den Index auf 100 (Umlauf je Konto und Preis von jetzt); die Preisautomatik rechnet dann
 * von den jetzigen Preisen aus weiter. Sind noch keine Credits im Umlauf, setzt der nächste Monatsabschluss die Basis.
 */
export async function saveRegulators(db: Db, actor: Actor, patch: RegulatorPatch, now = new Date()): Promise<RegulatorSettings> {
  const before = await loadRegulators(db)
  const productId = patch.index ? patch.index.productId : before.index.productId
  const since = (was: { enabled: boolean, since: string | null }, on: boolean | undefined) =>
    on === undefined ? was.since : on ? (was.enabled ? was.since : now.toISOString()) : null
  const next = normalizeRegulatorSettings({
    decay: patch.decay ? { ...patch.decay, since: since(before.decay, patch.decay.enabled) } : before.decay,
    interest: patch.interest ? { ...patch.interest, since: since(before.interest, patch.interest.enabled) } : before.interest,
    index: { productId, base: before.index.base },
    autoPrice: patch.autoPrice ?? before.autoPrice,
  })
  const err = regulatorError(next)
  if (err) throw new ServiceError(err, 400)
  const rebase = productId !== before.index.productId || !!patch.rebase
  if (rebase) {
    next.index.base = null
    if (productId) {
      const ref = await referenceProduct(db, productId)
      if (!ref) throw new ServiceError('Dieses Produkt gibt es nicht (mehr) im Katalog.', 400)
      if (ref.autoPrice) throw new ServiceError('Das Bezugs-Item bleibt fest. Schalte dort erst die Preisautomatik aus.', 409)
      if (ref.price <= 0) throw new ServiceError('Das Bezugs-Item braucht einen Preis über 0.', 400)
      const m = await measure(db)
      if (m.perAccount > 0) next.index.base = { at: now.toISOString(), perAccount: m.perAccount, price: ref.price }
    }
    await reanchorAutoPrices(db)
  }
  await storeRegulators(db, next, actor.id)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'credits.regulators', entity: 'setting', entityId: REGULATORS_SETTING, data: { ...next, rebase } })
  return next
}

/* ------------------------------------------------------------------ Preise */

/** Preisänderung festhalten; bei Preisautomatik rechnet sie ab jetzt vom neuen Preis */
export async function recordPriceChange(db: Db, c: { productId: number, oldPrice: number, newPrice: number, source: 'manual' | 'auto' | 'suggestion', actorId: number | null }, now = new Date()) {
  if (c.oldPrice === c.newPrice) return
  const [[p], live] = await Promise.all([
    db.select({ autoPrice: s.shopProduct.autoPrice }).from(s.shopProduct).where(eq(s.shopProduct.id, c.productId)).limit(1),
    liveIndex(db),
  ])
  const indexBp = live.index != null ? indexToBp(live.index) : null
  if (p?.autoPrice && c.source !== 'auto') {
    await db.update(s.shopProduct).set({ autoBasePrice: c.newPrice, ...(indexBp != null ? { autoBaseIndex: indexBp } : {}) }).where(eq(s.shopProduct.id, c.productId))
  }
  await db.insert(s.shopPriceChange).values({ productId: c.productId, oldPrice: c.oldPrice, newPrice: c.newPrice, source: c.source, indexBp, actorId: c.actorId, at: now })
}

/** Nach dem Speichern eines Produkts: Preisverlauf; ohne Mindest- oder Höchstpreis endet die Preisautomatik */
export async function afterProductSaved(db: Db, actorId: number, productId: number, before: { price: number } | null, after: { price: number, minPrice: number | null, maxPrice: number | null }, now = new Date()) {
  if (before && before.price !== after.price) await recordPriceChange(db, { productId, oldPrice: before.price, newPrice: after.price, source: 'manual', actorId }, now)
  if (after.minPrice == null || after.maxPrice == null) {
    await db.update(s.shopProduct).set({ autoPrice: false, autoBasePrice: null, autoBaseIndex: null }).where(and(eq(s.shopProduct.id, productId), eq(s.shopProduct.autoPrice, true)))
  }
}

async function productForPrice(db: Db, id: number) {
  const [p] = await db.select({
    id: s.shopProduct.id, name: s.shopProduct.name, price: s.shopProduct.price, minPrice: s.shopProduct.minPrice, maxPrice: s.shopProduct.maxPrice,
    marketStatus: s.shopProduct.marketStatus, autoPrice: s.shopProduct.autoPrice,
  }).from(s.shopProduct).where(eq(s.shopProduct.id, id)).limit(1)
  if (!p) throw new ServiceError('Dieses Produkt gibt es nicht mehr.', 404)
  return p
}

/** Preisautomatik je Produkt ein- oder ausschalten; beim Einschalten zählen jetziger Preis und Index als Ausgang */
export async function setAutoPrice(db: Db, actor: Actor, productId: number, on: boolean) {
  const p = await productForPrice(db, productId)
  if (on) {
    const st = await loadRegulators(db)
    const err = autoPriceError({ minPrice: p.minPrice, maxPrice: p.maxPrice, market: p.marketStatus != null, reference: st.index.productId === p.id })
    if (err) throw new ServiceError(err, 400)
    const live = await liveIndex(db, st)
    if (live.index == null) throw new ServiceError('Der Inflationsindex hat noch keinen Stand. Dafür braucht es ein Bezugs-Item und Credits im Umlauf.', 409)
    await db.update(s.shopProduct).set({ autoPrice: true, autoBasePrice: p.price, autoBaseIndex: indexToBp(live.index) }).where(eq(s.shopProduct.id, p.id))
  }
  else {
    await db.update(s.shopProduct).set({ autoPrice: false, autoBasePrice: null, autoBaseIndex: null }).where(eq(s.shopProduct.id, p.id))
  }
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'shop.product.auto-price', entity: 'shop_product', entityId: String(p.id), data: { on } })
  return { id: p.id, autoPrice: on }
}

/** Preis übernehmen (Vorschlag im Panel): nur innerhalb von Mindest- und Höchstpreis, nie bei Marktplatz-Angeboten */
export async function applyPrice(db: Db, actor: Actor, productId: number, price: number, now = new Date()) {
  const p = await productForPrice(db, productId)
  if (p.marketStatus != null) throw new ServiceError('Marktplatz-Angebote bepreist ihr Anbieter.', 409)
  if (!Number.isInteger(price) || price < 0) throw new ServiceError('Der Preis muss eine ganze Zahl ab 0 sein.', 400)
  if (p.minPrice != null && price < p.minPrice) throw new ServiceError(`Der Preis liegt unter dem Mindestpreis (${formatCredits(p.minPrice)}).`, 400)
  if (p.maxPrice != null && price > p.maxPrice) throw new ServiceError(`Der Preis liegt über dem Höchstpreis (${formatCredits(p.maxPrice)}).`, 400)
  if (price === p.price) return { id: p.id, price, changed: false }
  await db.update(s.shopProduct).set({ price }).where(eq(s.shopProduct.id, p.id))
  await recordPriceChange(db, { productId: p.id, oldPrice: p.price, newPrice: price, source: 'suggestion', actorId: actor.id }, now)
  await db.insert(s.auditLog).values({ actorId: actor.id, action: 'shop.product.price', entity: 'shop_product', entityId: String(p.id), data: { from: p.price, to: price } })
  return { id: p.id, price, changed: true }
}

/* ------------------------------------------------------------------ Monatsabschluss */

/** Erster Augenblick nach dem Monat „YYYY-MM“ (Berlin) */
function monthEnd(period: string): Date {
  const [y, m] = period.split('-').map(Number) as [number, number]
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
  return berlinDateTimeToUtc(next, '00:00')
}

export interface MonthlyResult {
  period: string
  interest: { count: number, sum: number }
  decay: { count: number, sum: number }
  index: number | null
  priceChanges: number
}

/**
 * Monatsabschluss (Job credits:monthly, täglich; arbeitet nur, wenn der zuletzt beendete Monat noch fehlt): Zinsen und
 * Verfall auf das verfügbare Guthaben, mit Schlüssel je Monat und Konto; eine Glocke je Konto mit Änderung; Stand des
 * Index (fehlt die Basis, wird sie jetzt gesetzt); Preisautomatik; Zeile in credit_period. Credits aus = nichts.
 */
export async function runMonthlyClose(db: Db, now = new Date(), opts: { period?: string } = {}): Promise<MonthlyResult | null> {
  const period = opts.period ?? lastClosedMonth(now)
  const [done] = await db.select({ period: s.creditPeriod.period }).from(s.creditPeriod).where(eq(s.creditPeriod.period, period)).limit(1)
  if (done) return null
  const credits = await loadCreditsSettings(db)
  if (!credits.enabled) return null
  const st = await loadRegulators(db)
  const end = monthEnd(period)
  const label = periodLabel(period)
  const decayOn = ruleAppliesTo(st.decay, end)
  const interestOn = ruleAppliesTo(st.interest, end)
  const res: MonthlyResult = { period, interest: { count: 0, sum: 0 }, decay: { count: 0, sum: 0 }, index: null, priceChanges: 0 }
  if (decayOn || interestOn) {
    const before = await measure(db)
    const pctText = (n: number) => String(n).replace('.', ',')
    for (const r of before.rows) {
      const available = r.balance - r.held
      const parts: string[] = []
      const i = interestOn ? interestAmount(available, st.interest) : 0
      // Festgeld zählt beim Verfall zum Guthaben über dem Freibetrag, abgezogen wird nur vom Verfügbaren
      const d = decayOn ? Math.min(Math.max(0, available), decayAmount(available + r.deposit, st.decay)) : 0
      if (i) {
        const id = await book(db, {
          memberId: r.memberId, amount: i, source: 'interest', ref: `month:${period}`, dedupeKey: `interest:${period}:${r.memberId}`,
          note: `Zinsen ${label}: ${pctText(st.interest.pct)} %${st.interest.maxBalance ? ` auf bis zu ${formatCredits(st.interest.maxBalance)}` : ''}`,
        }, now)
        if (id) {
          res.interest.count++
          res.interest.sum += i
          parts.push(`Zinsen ${formatCredits(i, { sign: true })}`)
        }
      }
      if (d) {
        const id = await book(db, {
          memberId: r.memberId, amount: -d, source: 'decay', ref: `month:${period}`, dedupeKey: `decay:${period}:${r.memberId}`,
          note: `Verfall ${label}: ${pctText(st.decay.pct)} % über ${formatCredits(st.decay.allowance)}`,
        }, now)
        if (id) {
          res.decay.count++
          res.decay.sum += d
          parts.push(`Verfall ${formatCredits(-d)}`)
        }
      }
      if (parts.length) {
        await notifyMembers(db, [r.memberId], {
          title: `${credits.currency}: Monatsabschluss ${label}`,
          body: `${parts.join(', ')} ${credits.currency}.`,
          link: '/portal/bibliothek?reiter=konto',
          dedupeKey: `credits-month:${period}:${r.memberId}`,
        }, now)
      }
    }
  }
  const after = await measure(db)
  const ref = await referenceProduct(db, st.index.productId)
  if (ref && !st.index.base && after.perAccount > 0 && ref.price > 0) {
    st.index.base = { at: now.toISOString(), perAccount: after.perAccount, price: ref.price }
    await storeRegulators(db, st, null)
    await reanchorAutoPrices(db)
  }
  res.index = ref ? creditIndex({ perAccount: after.perAccount, price: ref.price }, st.index.base) : null
  if (st.autoPrice.enabled && res.index != null) {
    const products = await db.select({
      id: s.shopProduct.id, price: s.shopProduct.price, minPrice: s.shopProduct.minPrice, maxPrice: s.shopProduct.maxPrice,
      basePrice: s.shopProduct.autoBasePrice, baseIndex: s.shopProduct.autoBaseIndex,
    }).from(s.shopProduct).where(and(eq(s.shopProduct.autoPrice, true), eq(s.shopProduct.status, 'active'), isNull(s.shopProduct.marketStatus)))
    for (const p of products) {
      if (p.id === ref?.id) continue
      const price = autoPriceFor({ ...p, baseIndex: p.baseIndex != null ? bpToIndex(p.baseIndex) : null }, res.index, st.autoPrice)
      if (price === p.price) continue
      await db.update(s.shopProduct).set({ price }).where(eq(s.shopProduct.id, p.id))
      await db.insert(s.shopPriceChange).values({ productId: p.id, oldPrice: p.price, newPrice: price, source: 'auto', indexBp: indexToBp(res.index), actorId: null, at: now })
      res.priceChanges++
    }
  }
  await db.insert(s.creditPeriod).ignore().values({
    period, accounts: after.accounts, total: after.total, median: Math.round(after.median), refProductId: ref?.id ?? null, refPrice: ref?.price ?? null,
    indexBp: res.index != null ? indexToBp(res.index) : null, decayCount: res.decay.count, decaySum: res.decay.sum,
    interestCount: res.interest.count, interestSum: res.interest.sum, priceChanges: res.priceChanges, ranAt: now,
  })
  return res
}

/* ------------------------------------------------------------------ Panel */

/** Alles fürs Regler-Panel: Einstellungen, Gebühren, Index, Vorschau des nächsten Abschlusses, Produkte, Verlauf, Vorschläge */
export async function regulatorsView(db: Db, now = new Date()) {
  const since90 = new Date(now.getTime() - 90 * DAY_MS)
  const [st, credits, shopRow, m] = await Promise.all([
    loadRegulators(db),
    loadCreditsSettings(db),
    db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, SHOP_SETTING)).limit(1),
    measure(db),
  ])
  const shop = normalizeShopSettings(shopRow[0]?.value)
  const [live, products, periods, flows, sold, giftFees, marketFees, lastChange] = await Promise.all([
    liveIndex(db, st, m),
    db.select({
      id: s.shopProduct.id, name: s.shopProduct.name, type: s.shopProduct.type, status: s.shopProduct.status, price: s.shopProduct.price,
      minPrice: s.shopProduct.minPrice, maxPrice: s.shopProduct.maxPrice, autoPrice: s.shopProduct.autoPrice, basePrice: s.shopProduct.autoBasePrice,
      baseIndex: s.shopProduct.autoBaseIndex, createdAt: s.shopProduct.createdAt,
    }).from(s.shopProduct).where(isNull(s.shopProduct.marketStatus)).orderBy(s.shopProduct.name),
    db.select().from(s.creditPeriod).orderBy(desc(s.creditPeriod.period)).limit(12),
    db.select({
      inflow: sql<number>`COALESCE(SUM(CASE WHEN ${s.creditEntry.amount} > 0 THEN ${s.creditEntry.amount} ELSE 0 END), 0)`.mapWith(Number),
      outflow: sql<number>`COALESCE(SUM(CASE WHEN ${s.creditEntry.amount} < 0 THEN -${s.creditEntry.amount} ELSE 0 END), 0)`.mapWith(Number),
    }).from(s.creditEntry).where(gte(s.creditEntry.createdAt, since90)),
    db.select({ productId: s.shopPurchaseItem.productId, n: sql<number>`COUNT(*)`.mapWith(Number) }).from(s.shopPurchaseItem)
      .where(and(gte(s.shopPurchaseItem.createdAt, since90), ne(s.shopPurchaseItem.status, 'rejected'))).groupBy(s.shopPurchaseItem.productId),
    db.select({ sum: sql<number>`COALESCE(SUM(${s.shopGift.fee}), 0)`.mapWith(Number) }).from(s.shopGift)
      .where(and(gte(s.shopGift.createdAt, since90), eq(s.shopGift.status, 'accepted'))),
    db.select({ sum: sql<number>`COALESCE(SUM(${s.shopRequest.marketFee}), 0)`.mapWith(Number) }).from(s.shopRequest)
      .where(and(eq(s.shopRequest.market, true), gte(s.shopRequest.updatedAt, since90))),
    // Nach einer Preisänderung 30 Tage keine Preisvorschläge
    db.select({ productId: s.shopPriceChange.productId, at: s.shopPriceChange.at }).from(s.shopPriceChange).where(gte(s.shopPriceChange.at, new Date(now.getTime() - 30 * DAY_MS))),
  ])
  const soldOf = new Map(sold.map(r => [r.productId, r.n]))
  const changedDays = new Map<number, number>()
  for (const r of lastChange) {
    const d = Math.floor((now.getTime() - r.at.getTime()) / DAY_MS)
    changedDays.set(r.productId, Math.min(d, changedDays.get(r.productId) ?? d))
  }
  const preview = (fn: (available: number, deposit: number) => number) => {
    let count = 0
    let sum = 0
    for (const r of m.rows) {
      const v = fn(r.balance - r.held, r.deposit)
      if (v) {
        count++
        sum += v
      }
    }
    return { count, sum }
  }
  const active = products.filter(p => p.status === 'active')
  const suggestions = regulatorSuggestions({
    currency: credits.currency,
    settings: st,
    index: live.index,
    accounts: m.accounts,
    median: m.median,
    inflow: flows[0]?.inflow ?? 0,
    outflow: flows[0]?.outflow ?? 0,
    top10Share: topShare(m.values),
    products: active.filter(p => (CART_TYPES as readonly string[]).includes(p.type)).map(p => ({
      id: p.id, name: p.name, price: p.price, minPrice: p.minPrice, maxPrice: p.maxPrice, autoPrice: p.autoPrice,
      ageDays: Math.floor((now.getTime() - p.createdAt.getTime()) / DAY_MS), sold90: soldOf.get(p.id) ?? 0, changedDays: changedDays.get(p.id) ?? null,
    })),
  })
  return {
    currency: credits.currency,
    creditsEnabled: credits.enabled,
    settings: st,
    fees: {
      giftFeePct: shop.giftFeePct, marketFeePct: shop.marketFeePct, giftCreditsMonthly: shop.giftCreditsMonthly,
      giftFees90: giftFees[0]?.sum ?? 0, marketFees90: marketFees[0]?.sum ?? 0,
    },
    measure: { accounts: m.accounts, total: m.total, perAccount: m.perAccount, median: m.median },
    index: live,
    preview: {
      nextClose: nextClosingDay(now),
      decay: preview((a, dep) => Math.min(Math.max(0, a), decayAmount(a + dep, { ...st.decay, enabled: true }))),
      interest: preview(a => interestAmount(a, { ...st.interest, enabled: true })),
    },
    references: active.filter(p => p.price > 0 && !p.autoPrice).map(p => ({ id: p.id, name: p.name, price: p.price })),
    products: active.filter(p => (p.minPrice != null && p.maxPrice != null) || p.autoPrice).map(p => ({
      id: p.id, name: p.name, type: p.type, price: p.price, minPrice: p.minPrice, maxPrice: p.maxPrice, autoPrice: p.autoPrice,
      basePrice: p.basePrice, baseIndex: p.baseIndex != null ? bpToIndex(p.baseIndex) : null,
      reference: p.id === st.index.productId,
      next: p.autoPrice ? autoPriceFor({ ...p, baseIndex: p.baseIndex != null ? bpToIndex(p.baseIndex) : null }, live.index, { ...st.autoPrice, enabled: true }) : null,
    })),
    periods: periods.map(p => ({ ...p, index: p.indexBp != null ? bpToIndex(p.indexBp) : null, label: periodLabel(p.period) })),
    suggestions,
  }
}

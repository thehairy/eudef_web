/**
 * Punkteshop Paket 6 gegen MySQL: Regler. Bezugs-Item setzt die Basis (Index 100), Preisautomatik nur mit Grenzen und
 * nie fürs Bezugs-Item, Monatsabschluss mit Zinsen und Verfall (einmal je Monat, Glocke), Index-Stand und
 * Preisautomatik, Preis übernehmen nur innerhalb der Grenzen, Preis von Hand im Katalog (Verlauf, neuer Ausgang, ohne
 * Grenze endet die Automatik), Vorschläge und erweiterte Statistik. Läuft für einen Monat weit in der Zukunft und
 * räumt dessen Buchungen bei allen Konten wieder ab. Ohne DATABASE_URL übersprungen. Nur erfundene Namen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { and, createDb, eq, inArray, isNull, like, schema as s } from '@eudef/db'
import {
  autoPriceFor, bpToIndex, CREDITS_SETTING, DEFAULT_CREDITS_CONFIG, type ProductDraft, REGULATORS_SETTING, SHOP_SETTING,
} from '@eudef/domain'
import {
  applyPrice, liveIndex, loadRegulators, regulatorsView, runMonthlyClose, saveRegulators, setAutoPrice,
} from '../../server/lib/credit-regulators.ts'
import { extendedCreditStats } from '../../server/lib/credit-stats.ts'
import { book, creditsSummary, saveCreditsSettings, verifyBalances } from '../../server/lib/credits.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { catalogAdmin, saveProduct, saveShopSettings } from '../../server/lib/shop.ts'

const url = process.env.DATABASE_URL
const PERIOD = '2099-01'

describe.skipIf(!url)('Regler gegen MySQL', { timeout: 60_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `rg${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
  }
  const draft = (patch: Partial<ProductDraft>): ProductDraft => ({
    name: `${tag} Produkt`, description: 'Testprodukt', type: 'permanent', tagIds: [], classNames: [`${tag}_item`], scope: 'alle', scopeClasses: [],
    alwaysAllowed: false, price: 100, minPrice: null, maxPrice: null, limitPerMember: null, stock: null, requiresProductId: null, requiresMode: 'own',
    confirm: false, confirmDays: 3, returnable: false, returnDays: 7, refundMode: 'pct', refundValue: 100, periodDays: null, trialDays: 0, trialOnce: true,
    resumeMode: 'auto', availableFrom: null, availableTo: null, hiddenOutside: true, ...patch,
  })
  const saved: Record<string, unknown> = {}
  const actor = () => ({ id: ids.admin!, callsign: `${tag}-Admin`, isSuperuser: true })
  const balance = async (id: number) => (await creditsSummary(db, id)).balance
  const product = async (id: number) => (await db.select().from(s.shopProduct).where(eq(s.shopProduct.id, id)))[0]!
  const changes = async (id: number) => db.select().from(s.shopPriceChange).where(eq(s.shopPriceChange.productId, id))

  beforeAll(async () => {
    for (const k of [CREDITS_SETTING, SHOP_SETTING, REGULATORS_SETTING]) saved[k] = (await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, k)))[0]?.value
    await db.delete(s.setting).where(eq(s.setting.key, REGULATORS_SETTING))
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Laufbahn` }))
    ids.group = await insertId(db.insert(s.rankGroup).values({ key: tag.slice(0, 16), name: `${tag} Gruppe`, color: '#888888' }))
    ids.track = await insertId(db.insert(s.rankTrack).values({ code: tag.slice(-4), name: `${tag} Track`, careerId: ids.career }))
    ids.rank = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Jäger`, sort: 1 }))
    ids.admin = await insertId(db.insert(s.member).values({ callsign: `${tag}-Admin`, isSuperuser: true }))
    ids.rich = await insertId(db.insert(s.member).values({ callsign: `${tag}-Reich`, careerId: ids.career, rankId: ids.rank }))
    ids.poor = await insertId(db.insert(s.member).values({ callsign: `${tag}-Knapp`, careerId: ids.career, rankId: ids.rank }))
    await saveCreditsSettings(db, actor(), { enabled: true, minRankId: ids.rank!, config: DEFAULT_CREDITS_CONFIG })
    await saveShopSettings(db, actor(), { minRankId: ids.rank!, requireSteam: false })
    await book(db, { memberId: ids.rich!, amount: 3000, source: 'manual', note: 'Startguthaben' })
    await book(db, { memberId: ids.poor!, amount: 100, source: 'manual', note: 'Startguthaben' })
    ids.ref = (await saveProduct(db, actor(), null, draft({ name: `${tag} Feldflasche`, price: 50 }))).id
    ids.net = (await saveProduct(db, actor(), null, draft({ name: `${tag} Tarnnetz`, price: 100, minPrice: 80, maxPrice: 150 }))).id
    ids.helmet = (await saveProduct(db, actor(), null, draft({ name: `${tag} Helm`, price: 60 }))).id
  })

  afterAll(async () => {
    // Monatsabschluss des Testmonats bei allen Konten zurücknehmen und die Zwischenspeicher korrigieren
    await db.delete(s.creditEntry).where(eq(s.creditEntry.ref, `month:${PERIOD}`))
    await db.delete(s.notification).where(like(s.notification.dedupeKey, `credits-month:${PERIOD}:%`))
    await db.delete(s.creditPeriod).where(eq(s.creditPeriod.period, PERIOD))
    for (const k of [CREDITS_SETTING, SHOP_SETTING, REGULATORS_SETTING]) {
      await db.delete(s.setting).where(eq(s.setting.key, k))
      if (saved[k] !== undefined) await db.insert(s.setting).values({ key: k, value: saved[k] as Record<string, unknown> })
    }
    await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${tag}%`))
    await db.delete(s.member).where(inArray(s.member.id, [ids.admin!, ids.rich!, ids.poor!]))
    await db.delete(s.rank).where(eq(s.rank.trackId, ids.track!))
    await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track!))
    await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group!))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await verifyBalances(db)
    await pool.end()
  })

  it('Bezugs-Item setzt die Basis; Preisautomatik nur mit Grenzen und nie fürs Bezugs-Item', async () => {
    await expectError(saveRegulators(db, actor(), { autoPrice: { enabled: true, maxStepPct: 10, roundTo: 5 } }), 400, 'Bezugs-Item')
    await expectError(setAutoPrice(db, actor(), ids.net!, true), 409, 'Inflationsindex')
    const st = await saveRegulators(db, actor(), { index: { productId: ids.ref! }, autoPrice: { enabled: true, maxStepPct: 10, roundTo: 5 } })
    expect(st.index.base).toMatchObject({ price: 50 })
    expect(st.index.base!.perAccount).toBeGreaterThan(0)
    expect((await liveIndex(db)).index).toBe(100)
    await expectError(setAutoPrice(db, actor(), ids.ref!, true), 400, 'Bezugs-Item')
    await expectError(setAutoPrice(db, actor(), ids.helmet!, true), 400, 'Mindest')
    await setAutoPrice(db, actor(), ids.net!, true)
    expect(await product(ids.net!)).toMatchObject({ autoPrice: true, autoBasePrice: 100, autoBaseIndex: 10000 })
    // Ein automatisch bepreistes Produkt kann nicht Bezugs-Item werden
    await expectError(saveRegulators(db, actor(), { index: { productId: ids.net! } }), 409, 'Preisautomatik')
  })

  it('Monatsabschluss: Zinsen und Verfall einmal je Monat, Glocke, Index-Stand und Preisautomatik', async () => {
    await saveRegulators(db, actor(), {
      decay: { enabled: true, pct: 10, allowance: 1000 },
      interest: { enabled: true, pct: 1, maxBalance: 500, cap: 3 },
    })
    const st = await loadRegulators(db)
    expect(st.decay.since).not.toBeNull()
    // Ein eingeschalteter Regler gilt nicht für Monate, die schon vorbei waren
    expect(await runMonthlyClose(db, new Date(), { period: '2000-01' })).toMatchObject({ interest: { count: 0 }, decay: { count: 0 } })
    await db.delete(s.creditPeriod).where(eq(s.creditPeriod.period, '2000-01'))
    // Viel mehr im Umlauf: der Index steigt, die Preisautomatik zieht an (höchstens 10 % je Monat)
    const before = await db.select({ b: s.creditBalance.balance }).from(s.creditBalance).innerJoin(s.member, eq(s.member.id, s.creditBalance.memberId)).where(isNull(s.member.dischargedOn))
    const total = before.reduce((a, r) => a + r.b, 0)
    await book(db, { memberId: ids.poor!, amount: total, source: 'manual', note: 'Geldschwemme', ref: `month:${PERIOD}` })
    const poorBefore = await balance(ids.poor!)
    const res = await runMonthlyClose(db, new Date(), { period: PERIOD })
    expect(res).not.toBeNull()
    // Reich: Zinsen 500 × 1 % = 5, Grenze 3; Verfall (3000 − 1000) × 10 % = 200
    expect(await balance(ids.rich!)).toBe(3000 + 3 - 200)
    const poorDecay = Math.round(((poorBefore - 1000) * 10) / 100)
    expect(await balance(ids.poor!)).toBe(poorBefore + 3 - poorDecay)
    const entries = await db.select({ source: s.creditEntry.source, amount: s.creditEntry.amount, note: s.creditEntry.note }).from(s.creditEntry)
      .where(and(eq(s.creditEntry.memberId, ids.rich!), eq(s.creditEntry.ref, `month:${PERIOD}`)))
    expect(entries.map(e => [e.source, e.amount]).sort()).toEqual([['decay', -200], ['interest', 3]])
    expect(entries.find(e => e.source === 'decay')!.note).toBe('Verfall Januar 2099: 10 % über 1.000')
    const [bell] = await db.select({ title: s.notification.title, body: s.notification.body }).from(s.notification).where(eq(s.notification.dedupeKey, `credits-month:${PERIOD}:${ids.rich}`))
    expect(bell).toMatchObject({ title: 'Credits: Monatsabschluss Januar 2099', body: 'Zinsen +3, Verfall −200 Credits.' })
    // Zweiter Lauf für denselben Monat tut nichts
    expect(await runMonthlyClose(db, new Date(), { period: PERIOD })).toBeNull()
    expect(await balance(ids.rich!)).toBe(2803)
    // Index-Stand und Preis
    const [row] = await db.select().from(s.creditPeriod).where(eq(s.creditPeriod.period, PERIOD))
    expect(row).toMatchObject({ refProductId: ids.ref, refPrice: 50, priceChanges: 1 })
    expect(bpToIndex(row!.indexBp!)).toBeGreaterThan(150)
    expect(res!.interest.count).toBeGreaterThanOrEqual(2)
    const net = await product(ids.net!)
    expect(net.price).toBe(autoPriceFor({ price: 100, minPrice: 80, maxPrice: 150, basePrice: 100, baseIndex: 100 }, bpToIndex(row!.indexBp!), st.autoPrice))
    expect(net.price).toBe(110)
    expect((await changes(ids.net!)).map(c => [c.oldPrice, c.newPrice, c.source])).toEqual([[100, 110, 'auto']])
  })

  it('Preis übernehmen nur innerhalb der Grenzen; Preis von Hand: Verlauf, neuer Ausgang, ohne Grenze endet die Automatik', async () => {
    await expectError(applyPrice(db, actor(), ids.net!, 200), 400, 'Höchstpreis')
    await expectError(applyPrice(db, actor(), ids.net!, 50), 400, 'Mindestpreis')
    expect(await applyPrice(db, actor(), ids.net!, 120)).toMatchObject({ changed: true })
    const live = (await liveIndex(db)).index!
    expect(await product(ids.net!)).toMatchObject({ price: 120, autoBasePrice: 120, autoBaseIndex: Math.round(live * 100) })
    const d = (await catalogAdmin(db)).products.find(p => p.id === ids.net)!
    expect(d.autoPrice).toBe(true)
    await saveProduct(db, actor(), ids.net!, { ...d.draft, price: 130 })
    expect(await product(ids.net!)).toMatchObject({ price: 130, autoPrice: true, autoBasePrice: 130 })
    await saveProduct(db, actor(), ids.net!, { ...d.draft, price: 130, minPrice: null })
    expect(await product(ids.net!)).toMatchObject({ autoPrice: false, autoBasePrice: null })
    expect((await changes(ids.net!)).map(c => [c.oldPrice, c.newPrice, c.source])).toEqual([[100, 110, 'auto'], [110, 120, 'suggestion'], [120, 130, 'manual']])
  })

  it('Panel: Vorschau, Produkte, Vorschläge; erweiterte Statistik', async () => {
    // Der Helm liegt seit 100 Tagen unverkauft im Katalog
    await db.update(s.shopProduct).set({ createdAt: new Date(Date.now() - 100 * 24 * 3600 * 1000) }).where(eq(s.shopProduct.id, ids.helmet!))
    const v = await regulatorsView(db)
    expect(v.settings.decay).toMatchObject({ enabled: true, pct: 10, allowance: 1000 })
    expect(v.preview.decay.count).toBeGreaterThanOrEqual(2)
    expect(v.references.some(r => r.id === ids.ref)).toBe(true)
    expect(v.products.find(p => p.id === ids.ref)).toBeUndefined() // ohne Grenzen nicht in der Automatik-Liste
    expect(v.periods[0]).toMatchObject({ period: PERIOD, label: 'Januar 2099' })
    expect(v.suggestions.find(x => x.key === `price-${ids.helmet}`)).toMatchObject({ productId: ids.helmet, price: 48 })
    expect(v.suggestions.some(x => x.key === 'index-high')).toBe(true)
    // Nach einer Preisänderung 30 Tage kein neuer Preisvorschlag
    await applyPrice(db, actor(), ids.helmet!, 48)
    expect((await regulatorsView(db)).suggestions.some(x => x.key === `price-${ids.helmet}`)).toBe(false)
    const x = await extendedCreditStats(db)
    expect(x.distribution.buckets.reduce((a, b) => a + b.n, 0)).toBeGreaterThanOrEqual(2)
    expect(x.index.history.at(-1)).toMatchObject({ period: PERIOD })
    expect(x.priceChanges.filter(c => c.productId === ids.net).map(c => c.source)).toEqual(['manual', 'suggestion', 'auto'])
  })
})

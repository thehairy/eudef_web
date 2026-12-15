/**
 * WUN-65 gegen MySQL: Items vergeben ohne Credits (Katalog-Produkt, Abo mit Verlängerung, individuelles Item mit Laufzeit
 * und Waffenklassen), Übersprungene (Rang, schon besessen), Bibliothek („Vergeben von“, keine Rückgabe), Kaufprotokoll,
 * Arsenal-Soll-Stand und Ablauf im Takt-Job. Ohne DATABASE_URL übersprungen. Nur erfundene Namen und SteamIDs.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { CREDITS_SETTING, DEFAULT_CREDITS_CONFIG, type GrantInput, type ProductDraft, SHOP_SETTING } from '@eudef/domain'
import { book, creditsSummary, saveCreditsSettings } from '../../server/lib/credits.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { saveProduct, saveShopSettings } from '../../server/lib/shop.ts'
import { shopArmaWants } from '../../server/lib/shop-arma.ts'
import { grantItems, grantOptions } from '../../server/lib/shop-grants.ts'
import { libraryView, purchaseLog, purchasesAdmin, returnItem, runShopTick } from '../../server/lib/shop-library.ts'

const url = process.env.DATABASE_URL
const DAY = 86_400_000

describe.skipIf(!url)('Items vergeben gegen MySQL', { timeout: 60_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `gr${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const actor = () => ({ id: ids.admin!, callsign: `${tag}-Admin`, isSuperuser: true })
  const mine = () => [ids.a!, ids.b!, ids.low!]
  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
  }
  const draft = (patch: Partial<ProductDraft>): ProductDraft => ({
    name: `${tag} Produkt`, description: 'Testprodukt', type: 'permanent', tagIds: [], classNames: [`${tag}_item`], scope: 'alle', scopeClasses: [],
    alwaysAllowed: false, price: 100, minPrice: null, maxPrice: null, limitPerMember: null, stock: null, requiresProductId: null, requiresMode: 'own',
    confirm: false, confirmDays: 3, returnable: true, returnDays: 7, refundMode: 'pct', refundValue: 100, periodDays: null, trialDays: 0, trialOnce: true,
    resumeMode: 'auto', availableFrom: null, availableTo: null, hiddenOutside: true, ...patch,
  })
  const product = (productId: number, periodDays: number | null = null): GrantInput['item'] => ({ kind: 'product', productId, periodDays })
  const itemsOf = async (memberId: number) => (await libraryView(db, memberId)).items
  const saved: Record<string, unknown> = {}

  beforeAll(async () => {
    for (const k of [CREDITS_SETTING, SHOP_SETTING]) saved[k] = (await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, k)))[0]?.value
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Laufbahn` }))
    ids.group = await insertId(db.insert(s.rankGroup).values({ key: tag.slice(0, 16), name: `${tag} Gruppe`, color: '#888888' }))
    ids.track = await insertId(db.insert(s.rankTrack).values({ code: tag.slice(-4), name: `${tag} Track`, careerId: ids.career }))
    ids.r1 = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Anwärter`, sort: 1 }))
    ids.r2 = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Jäger`, sort: 2 }))
    ids.admin = await insertId(db.insert(s.member).values({ callsign: `${tag}-Admin`, isSuperuser: true }))
    ids.a = await insertId(db.insert(s.member).values({ callsign: `${tag}-Sieger`, careerId: ids.career, rankId: ids.r2 }))
    ids.b = await insertId(db.insert(s.member).values({ callsign: `${tag}-Zweiter`, careerId: ids.career, rankId: ids.r2 }))
    ids.low = await insertId(db.insert(s.member).values({ callsign: `${tag}-Neu`, careerId: ids.career, rankId: ids.r1 }))
    await db.insert(s.externalIdentity).values({ memberId: ids.a, provider: 'steam', externalId: `7656117${String(Date.now()).slice(-10)}` })
    await saveCreditsSettings(db, actor(), { enabled: true, minRankId: ids.r2!, config: DEFAULT_CREDITS_CONFIG })
    await saveShopSettings(db, actor(), { minRankId: ids.r2!, requireSteam: true, cartReminderHours: 0, renewNoticeDays: 0 })
    await db.insert(s.creditBalance).values({ memberId: ids.a, openedAt: new Date() }).onDuplicateKeyUpdate({ set: { balance: 0 } })
    await book(db, { memberId: ids.a, amount: 50, source: 'manual', note: 'Startguthaben' })
    ids.perm = (await saveProduct(db, actor(), null, draft({ name: `${tag} Siegerhelm`, classNames: [`${tag}_helm`], stock: 1, limitPerMember: 1 }))).id
    ids.sub = (await saveProduct(db, actor(), null, draft({ name: `${tag} Abo-Visier`, type: 'subscription', price: 30, periodDays: 30, periodOptions: [{ days: 90, pct: 0 }], classNames: [`${tag}_visier`] }))).id
    ids.service = (await saveProduct(db, actor(), null, draft({ name: `${tag} Dienst`, type: 'service', classNames: [] }))).id
  })

  afterAll(async () => {
    for (const k of [CREDITS_SETTING, SHOP_SETTING]) {
      await db.delete(s.setting).where(eq(s.setting.key, k))
      if (saved[k] !== undefined) await db.insert(s.setting).values({ key: k, value: saved[k] as Record<string, unknown> })
    }
    await db.delete(s.shopPurchaseLog).where(inArray(s.shopPurchaseLog.memberId, mine()))
    await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${tag}%`))
    await db.delete(s.member).where(inArray(s.member.id, [ids.admin!, ...mine()]))
    await db.delete(s.rank).where(eq(s.rank.trackId, ids.track!))
    await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track!))
    await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group!))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await pool.end()
  })

  it('prüft Grund, Klassennamen und Produktart', async () => {
    await expectError(grantItems(db, actor(), { memberIds: [ids.a!], reason: ' ', item: product(ids.perm!) }), 400, 'Grund')
    await expectError(grantItems(db, actor(), { memberIds: [ids.a!], reason: 'Belohnung', item: { kind: 'custom', name: 'X', classNames: ['a b'], scope: 'alle', scopeClasses: [], alwaysAllowed: false, days: null } }), 400, 'kein gültiger')
    await expectError(grantItems(db, actor(), { memberIds: [ids.a!], reason: 'Belohnung', item: product(ids.service!) }), 409, 'Dienstleistungen')
    await expectError(grantItems(db, actor(), { memberIds: [ids.a!], reason: 'Belohnung', item: product(ids.sub!, 45) }), 400, 'Laufzeit')
    const opts = await grantOptions(db)
    expect(opts.members.map(m => m.id)).toEqual(expect.arrayContaining([ids.a, ids.b]))
    expect(opts.members.map(m => m.id)).not.toContain(ids.low)
  })

  it('vergibt ein Katalog-Produkt ohne Credits, über Bestand und Kaufgrenze hinweg, und überspringt Ungeeignete', async () => {
    const before = (await creditsSummary(db, ids.a!)).available
    const r = await grantItems(db, actor(), { memberIds: [ids.a!, ids.b!, ids.low!], reason: 'Gewinn Bingo', item: product(ids.perm!) })
    expect(r.granted).toBe(2)
    expect(r.skipped).toEqual([expect.objectContaining({ memberId: ids.low, reason: expect.stringContaining('Shop') })])
    expect((await creditsSummary(db, ids.a!)).available).toBe(before)
    const [it] = (await itemsOf(ids.a!)).filter(i => i.name === `${tag} Siegerhelm`)
    expect(it).toMatchObject({ status: 'active', price: 0, grantedBy: `${tag}-Admin`, grantNote: 'Gewinn Bingo', returnRefund: null, returnUntil: null })
    await expectError(returnItem(db, ids.a!, it!.id), 409, 'Vergebene')
    // Bestand bleibt unberührt (zählt nur Verkäufe)
    const [p] = await db.select({ sold: s.shopProduct.sold }).from(s.shopProduct).where(eq(s.shopProduct.id, ids.perm!))
    expect(p!.sold).toBe(0)
    // Arsenal: nur mit Steam
    const wants = await shopArmaWants(db, new Date(), mine())
    expect(wants.filter(w => w.className === `${tag}_helm`).map(w => w.itemId)).toEqual([it!.id])
    // Zweites Mal: schon besessen
    const again = await grantItems(db, actor(), { memberIds: [ids.a!], reason: 'Doppelt', item: product(ids.perm!) })
    expect(again).toMatchObject({ granted: 0, extended: 0, skipped: [expect.objectContaining({ reason: 'Besitzt das schon.' })] })
    const admin = await purchasesAdmin(db, { memberId: ids.a! })
    expect(admin.items.find(i => i.id === it!.id)).toMatchObject({ granted: true, grantNote: 'Gewinn Bingo' })
    const log = await purchaseLog(db, { memberId: ids.a! })
    expect(log.rows.some(l => l.action === 'granted' && l.note.includes('Gewinn Bingo') && l.actor === `${tag}-Admin`)).toBe(true)
  })

  it('Abo: vergibt mit gewählter Laufzeit ohne Auto-Verlängerung und verlängert ein laufendes', async () => {
    const now = new Date()
    await grantItems(db, actor(), { memberIds: [ids.a!], reason: 'Belohnung', item: product(ids.sub!, 90) }, {}, now)
    const [sub] = (await itemsOf(ids.a!)).filter(i => i.name === `${tag} Abo-Visier`)
    expect(sub).toMatchObject({ status: 'active', autoRenew: false, periodDays: 90 })
    expect(new Date(sub!.expiresAt!).getTime()).toBe(now.getTime() + 90 * DAY)
    const r = await grantItems(db, actor(), { memberIds: [ids.a!], reason: 'Nochmal', item: product(ids.sub!) }, {}, now)
    expect(r).toMatchObject({ granted: 0, extended: 1 })
    const [ext] = (await itemsOf(ids.a!)).filter(i => i.name === `${tag} Abo-Visier`)
    expect(new Date(ext!.expiresAt!).getTime()).toBe(now.getTime() + 120 * DAY)
  })

  it('individuelles Item mit Waffenklassen und Laufzeit läuft im Takt-Job ab', async () => {
    const now = new Date()
    const r = await grantItems(db, actor(), {
      memberIds: [ids.a!], reason: 'Turniersieg',
      item: { kind: 'custom', name: `${tag} Siegerwaffe`, classNames: [`${tag}_gold`, `${tag}_gold_mag`], scope: 'nur', scopeClasses: ['DMR'], alwaysAllowed: true, days: 10 },
    }, {}, now)
    expect(r.granted).toBe(1)
    const [it] = (await itemsOf(ids.a!)).filter(i => i.name === `${tag} Siegerwaffe`)
    expect(it).toMatchObject({ type: 'custom', status: 'active', classNames: [`${tag}_gold`, `${tag}_gold_mag`], scopeText: 'nur in DMR' })
    expect((await shopArmaWants(db, now, mine())).filter(w => w.itemId === it!.id)).toHaveLength(2)
    const later = new Date(now.getTime() + 11 * DAY)
    expect((await shopArmaWants(db, later, mine())).filter(w => w.itemId === it!.id)).toHaveLength(0)
    await runShopTick(db, later, { memberIds: mine() })
    const [gone] = (await itemsOf(ids.a!)).filter(i => i.name === `${tag} Siegerwaffe`)
    expect(gone!.status).toBe('expired')
  })
})

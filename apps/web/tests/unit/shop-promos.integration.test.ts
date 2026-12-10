/**
 * Punkteshop Paket 5 gegen MySQL: Events (bester Rabatt, Mindestpreis), Aktionen (Sonderpreis, Stückzahl unter Sperre),
 * Gutscheine (Prozent, fester Betrag, Zielgruppe, Einlösungen je Mitglied, Preisänderung bricht den Kauf ab), Abo-
 * Verlängerung zum Event-Preis, Geschenke (Credits mit Gebühr und Monatslimit, annehmen, ablehnen, zurückziehen,
 * Ablauf; Items mit Prüfung beim Beschenkten; individuelles Item über die Anfrage). Alle Rabatte zielen auf eigene Tags
 * bzw. Produkte, damit parallel laufende Tests ihre Preise behalten. Ohne DATABASE_URL übersprungen. Nur erfundene Namen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { CREDITS_SETTING, DEFAULT_CREDITS_CONFIG, DEFAULT_REQUEST_TERMS, type ProductDraft, SHOP_SETTING } from '@eudef/domain'
import { book, creditsSummary, saveCreditsSettings } from '../../server/lib/credits.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { addToCart, cartView, checkout, saveProduct, saveShopSettings, saveTags, shopView } from '../../server/lib/shop.ts'
import { deleteCoupon, deleteDiscount, discountsAdmin, saveCoupon, saveDiscount } from '../../server/lib/shop-discounts.ts'
import { acceptGift, declineGift, giftRecipients, giveCredits, giveItem, myGifts, withdrawGift } from '../../server/lib/shop-gifts.ts'
import { libraryView, renewItem, returnItem, runShopTick } from '../../server/lib/shop-library.ts'
import { actOnRequest, createRequest, type RequestActor } from '../../server/lib/shop-requests.ts'

const url = process.env.DATABASE_URL
const DAY = 86_400_000

describe.skipIf(!url)('Shop-Rabatte und Geschenke gegen MySQL', { timeout: 60_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `pr${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const actor = () => ({ id: ids.admin!, callsign: `${tag}-Admin`, isSuperuser: true })
  const mine = () => [ids.a!, ids.b!, ids.low!, ids.c!]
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
  const summary = (id: number) => creditsSummary(db, id)
  const saved: Record<string, unknown> = {}
  const now = Date.now()
  const window = { startsAt: new Date(now - DAY), endsAt: new Date(now + 10 * DAY) }
  const noTargets = { productIds: [] as number[], tagIds: [] as number[], types: [] as ('permanent' | 'subscription')[] }

  beforeAll(async () => {
    for (const k of [CREDITS_SETTING, SHOP_SETTING]) saved[k] = (await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, k)))[0]?.value
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Laufbahn` }))
    ids.group = await insertId(db.insert(s.rankGroup).values({ key: tag.slice(0, 16), name: `${tag} Gruppe`, color: '#888888' }))
    ids.track = await insertId(db.insert(s.rankTrack).values({ code: tag.slice(-4), name: `${tag} Track`, careerId: ids.career }))
    ids.r1 = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Anwärter`, sort: 1 }))
    ids.r2 = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Jäger`, sort: 2 }))
    ids.admin = await insertId(db.insert(s.member).values({ callsign: `${tag}-Admin`, isSuperuser: true }))
    ids.a = await insertId(db.insert(s.member).values({ callsign: `${tag}-Kunde`, careerId: ids.career, rankId: ids.r2 }))
    ids.b = await insertId(db.insert(s.member).values({ callsign: `${tag}-Zweit`, careerId: ids.career, rankId: ids.r2 }))
    ids.c = await insertId(db.insert(s.member).values({ callsign: `${tag}-Dritt`, careerId: ids.career, rankId: ids.r2 }))
    ids.low = await insertId(db.insert(s.member).values({ callsign: `${tag}-Neu`, careerId: ids.career, rankId: ids.r1 }))
    const n = String(Date.now()).slice(-10)
    await db.insert(s.externalIdentity).values([
      { memberId: ids.a, provider: 'steam', externalId: `7656117${n}` },
      { memberId: ids.b, provider: 'steam', externalId: `7656116${n}` },
    ])
    await saveCreditsSettings(db, actor(), { enabled: true, minRankId: ids.r2!, config: DEFAULT_CREDITS_CONFIG })
    await saveShopSettings(db, actor(), { minRankId: ids.r2!, requireSteam: true, giftCreditsMonthly: 150, giftFeePct: 10, giftExpiryDays: 14 })
    for (const id of [ids.a!, ids.b!, ids.c!, ids.low!]) {
      await db.insert(s.creditBalance).values({ memberId: id, openedAt: new Date() }).onDuplicateKeyUpdate({ set: { balance: 0 } })
      await book(db, { memberId: id, amount: 1000, source: 'manual', note: 'Startguthaben' })
    }
    await saveTags(db, actor(), { tags: [{ id: null, name: `${tag} Rabatt` }], removed: [] })
    ids.tag = (await db.select({ id: s.shopTag.id }).from(s.shopTag).where(eq(s.shopTag.name, `${tag} Rabatt`)))[0]!.id
    ids.p1 = (await saveProduct(db, actor(), null, draft({ name: `${tag} Tarnmuster`, price: 100, minPrice: 70, tagIds: [ids.tag] }))).id
    ids.p2 = (await saveProduct(db, actor(), null, draft({ name: `${tag} Abo`, type: 'subscription', price: 50, periodDays: 30, tagIds: [ids.tag] }))).id
    ids.p3 = (await saveProduct(db, actor(), null, draft({ name: `${tag} Sonderwaffe`, price: 200 }))).id
    ids.p4 = (await saveProduct(db, actor(), null, draft({ name: `${tag} Helm`, price: 60, limitPerMember: 1 }))).id
  })

  afterAll(async () => {
    for (const k of [CREDITS_SETTING, SHOP_SETTING]) {
      await db.delete(s.setting).where(eq(s.setting.key, k))
      if (saved[k] !== undefined) await db.insert(s.setting).values({ key: k, value: saved[k] as Record<string, unknown> })
    }
    await db.delete(s.shopDiscount).where(like(s.shopDiscount.title, `${tag}%`))
    await db.delete(s.shopCoupon).where(like(s.shopCoupon.code, `${tag.toUpperCase()}%`))
    await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${tag}%`))
    await db.delete(s.shopTag).where(like(s.shopTag.name, `${tag}%`))
    await db.delete(s.member).where(inArray(s.member.id, [ids.admin!, ...mine()]))
    await db.delete(s.rank).where(eq(s.rank.trackId, ids.track!))
    await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track!))
    await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group!))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await pool.end()
  })

  const priceOf = async (memberId: number, pid: number) => (await shopView(db, memberId)).products.find(p => p.id === pid)!

  it('Events und Aktionen: bester Rabatt, Mindestpreis, Sonderpreis mit Stückzahl unter Sperre', async () => {
    // Ungültiges: Event ohne Zeitraum, Aktion ohne Produkt, Dienstleistung
    await expectError(saveDiscount(db, actor(), null, { ...noTargets, kind: 'event', title: `${tag} Kaputt`, mode: 'pct', value: 10, startsAt: null, endsAt: null, stock: null, active: true }), 400, 'Beginn und Ende')
    await expectError(saveDiscount(db, actor(), null, { ...noTargets, kind: 'offer', title: `${tag} Kaputt`, mode: 'price', value: 10, ...window, stock: null, active: true }), 400, 'mindestens ein Produkt')
    ids.e1 = (await saveDiscount(db, actor(), null, { ...noTargets, tagIds: [ids.tag!], kind: 'event', title: `${tag} Winter`, mode: 'pct', value: 20, ...window, stock: null, active: true })).id
    ids.e2 = (await saveDiscount(db, actor(), null, { ...noTargets, tagIds: [ids.tag!], types: ['subscription'], kind: 'event', title: `${tag} Abo-Woche`, mode: 'pct', value: 40, ...window, stock: null, active: true })).id
    ids.o1 = (await saveDiscount(db, actor(), null, { ...noTargets, productIds: [ids.p3!], kind: 'offer', title: `${tag} Nur eins`, mode: 'price', value: 120, ...window, stock: 1, active: true })).id
    expect(await priceOf(ids.a!, ids.p1!)).toMatchObject({ price: 80, listPrice: 100, discount: { kind: 'event', title: `${tag} Winter` } })
    expect(await priceOf(ids.a!, ids.p2!)).toMatchObject({ price: 30, discount: { title: `${tag} Abo-Woche` } })
    expect(await priceOf(ids.a!, ids.p3!)).toMatchObject({ price: 120, discount: { kind: 'offer', left: 1 } })
    // Zweites Event mit 50 %: bester Rabatt, aber nie unter dem Mindestpreis
    ids.e3 = (await saveDiscount(db, actor(), null, { ...noTargets, productIds: [ids.p1!], kind: 'event', title: `${tag} Halb`, mode: 'pct', value: 50, ...window, stock: null, active: true })).id
    expect((await priceOf(ids.a!, ids.p1!)).price).toBe(70)
    await deleteDiscount(db, actor(), ids.e3)

    // Kauf: Summe muss zur gesehenen passen; Aktion zählt ein Stück
    for (const p of [ids.p1!, ids.p3!]) await addToCart(db, ids.a!, p)
    const cart = await cartView(db, ids.a!)
    expect(cart.total).toBe(200)
    expect(cart.discount).toBe(100)
    expect(cart.lines.find(l => l.productId === ids.p3)!.discountNote).toBe(`Aktion ${tag} Nur eins`)
    await expectError(checkout(db, ids.a!, [ids.p1!, ids.p3!], new Date(), { total: 300 }), 409, 'Preis hat sich geändert')
    await checkout(db, ids.a!, [ids.p1!, ids.p3!], new Date(), { total: 200 })
    expect((await summary(ids.a!)).balance).toBe(800)
    const items = (await libraryView(db, ids.a!)).items
    expect(items.find(i => i.name.endsWith('Sonderwaffe'))).toMatchObject({ price: 120, listPrice: 200, discountNote: `Aktion ${tag} Nur eins` })
    // Ausverkauft: B zahlt den Listenpreis
    expect(await priceOf(ids.b!, ids.p3!)).toMatchObject({ price: 200, discount: null })
    const admin = await discountsAdmin(db)
    expect(admin.discounts.find(d => d.id === ids.o1)).toMatchObject({ sold: 1, state: 'soldout' })
  })

  it('Gutscheine: Prozent und fester Betrag, Zielgruppe, je Mitglied, nie unter dem Mindestpreis', async () => {
    const code = (x: string) => `${tag.toUpperCase()}${x}`
    await expectError(saveCoupon(db, actor(), null, { ...noTargets, code: 'x', title: '', mode: 'pct', value: 10, memberIds: [], ...window, maxTotal: null, maxPerMember: null, active: true }), 400, 'Code')
    ids.c1 = (await saveCoupon(db, actor(), null, { ...noTargets, productIds: [ids.p1!, ids.p2!, ids.p4!], code: code('ZEHN'), title: 'Zehn Prozent', mode: 'pct', value: 10, memberIds: [], ...window, maxTotal: 10, maxPerMember: 1, active: true })).id
    ids.c2 = (await saveCoupon(db, actor(), null, { ...noTargets, tagIds: [ids.tag!], code: code('FEST'), title: 'Fest', mode: 'fixed', value: 25, memberIds: [ids.b!], ...window, maxTotal: null, maxPerMember: null, active: true })).id
    await expectError(saveCoupon(db, actor(), null, { ...noTargets, code: code('zehn'), title: '', mode: 'pct', value: 5, memberIds: [], ...window, maxTotal: null, maxPerMember: null, active: true }), 409, 'gibt es schon')
    for (const p of [ids.p1!, ids.p2!]) await addToCart(db, ids.b!, p)
    expect((await cartView(db, ids.b!, new Date(), 'GIBTSNICHT')).couponError).toBe('Diesen Gutschein gibt es nicht.')
    expect((await cartView(db, ids.a!, new Date(), code('fest'))).couponError).toBe('Dieser Gutschein gilt nicht für dich.')
    // Fester Betrag: 80 + 30 = 110 → teuerste Zeile zuerst bis zum Mindestpreis (80 → 70), Rest auf das Abo (30 → 15)
    const fixed = await cartView(db, ids.b!, new Date(), code('fest'))
    expect(fixed.coupon).toMatchObject({ code: code('FEST'), off: 25 })
    expect(fixed.lines.map(l => l.price)).toEqual([70, 15])
    expect(fixed.total).toBe(85)
    expect(fixed.lines[0]!.discountNote).toBe(`Event ${tag} Winter, Gutschein ${code('FEST')}`)
    // Prozent: 10 % auf 80 → 72, auf 30 → 27
    const pct = await cartView(db, ids.b!, new Date(), code('zehn'))
    expect(pct.total).toBe(99)
    await checkout(db, ids.b!, [ids.p1!, ids.p2!], new Date(), { coupon: code('zehn'), total: 99 })
    expect((await summary(ids.b!)).balance).toBe(901)
    // Je Mitglied nur einmal; löschen geht nach einer Einlösung nicht mehr
    await addToCart(db, ids.b!, ids.p4!)
    expect((await cartView(db, ids.b!, new Date(), code('zehn'))).couponError).toContain('schon einmal eingelöst')
    await expectError(checkout(db, ids.b!, [ids.p4!], new Date(), { coupon: code('zehn') }), 409, 'schon einmal')
    await expectError(deleteCoupon(db, actor(), ids.c1!), 409, 'abschalten')
    const admin = await discountsAdmin(db)
    expect(admin.coupons.find(c => c.id === ids.c1)).toMatchObject({ used: 1, redemptions: [{ memberId: ids.b, amount: 11 }] })
    await deleteCoupon(db, actor(), ids.c2!)
    // Abo-Verlängerung zum Event-Preis (ohne Gutschein)
    const sub = (await libraryView(db, ids.b!)).items.find(i => i.name.endsWith('Abo'))!
    expect(sub.renewPrice).toBe(30)
    await renewItem(db, ids.b!, sub.id)
    expect((await summary(ids.b!)).balance).toBe(871)
  })

  it('Credits verschenken: Gebühr, Monatslimit, annehmen, ablehnen, zurückziehen, Ablauf', async () => {
    expect((await giftRecipients(db, ids.a!)).map(m => m.id)).toEqual(expect.arrayContaining([ids.b, ids.c]))
    expect((await giftRecipients(db, ids.a!)).map(m => m.id)).not.toContain(ids.low)
    await expectError(giveCredits(db, ids.a!, { toId: ids.low!, amount: 10 }), 409, 'noch nicht nutzen')
    await expectError(giveCredits(db, ids.a!, { toId: ids.a!, amount: 10 }), 400, 'selbst')
    const { id } = await giveCredits(db, ids.a!, { toId: ids.b!, amount: 100, message: 'Danke fürs Fahren!' })
    // 100 + 10 % Gebühr vorgemerkt
    expect(await summary(ids.a!)).toMatchObject({ balance: 800, available: 690 })
    await expectError(giveCredits(db, ids.a!, { toId: ids.c!, amount: 60 }), 409, 'noch 50 Credits')
    const view = await myGifts(db, ids.b!)
    expect(view.received[0]).toMatchObject({ id, status: 'open', amount: 100, message: 'Danke fürs Fahren!', actions: ['accept', 'decline'] })
    await expectError(acceptGift(db, ids.c!, id), 404)
    await acceptGift(db, ids.b!, id)
    await expectError(acceptGift(db, ids.b!, id), 409)
    expect((await summary(ids.a!)).balance).toBe(690)
    expect((await summary(ids.b!)).balance).toBe(971)
    // Ablehnen und Zurückziehen geben alles frei
    const g2 = await giveCredits(db, ids.a!, { toId: ids.c!, amount: 20 })
    await declineGift(db, ids.c!, g2.id)
    const g3 = await giveCredits(db, ids.a!, { toId: ids.c!, amount: 20 })
    await withdrawGift(db, ids.a!, g3.id)
    expect(await summary(ids.a!)).toMatchObject({ balance: 690, available: 690 })
    // Ablauf nach 14 Tagen
    const g4 = await giveCredits(db, ids.a!, { toId: ids.c!, amount: 10 })
    expect((await runShopTick(db, new Date(Date.now() + 15 * DAY), { memberIds: mine() })).giftsExpired).toBe(1)
    expect((await myGifts(db, ids.a!)).sent.find(g => g.id === g4.id)!.status).toBe('expired')
    expect((await summary(ids.a!)).available).toBe(690)
  })

  it('Items verschenken: Prüfung beim Beschenkten, Steam zum Annehmen, nicht zurückgebbar; individuelles Item über die Anfrage', async () => {
    await expectError(giveItem(db, ids.a!, { toId: ids.b!, productId: ids.p1! }), 409, 'besitzt das schon')
    const { id } = await giveItem(db, ids.a!, { toId: ids.c!, productId: ids.p4!, message: 'Für dich' })
    expect((await summary(ids.a!)).available).toBe(630)
    await expectError(giveItem(db, ids.b!, { toId: ids.c!, productId: ids.p4! }), 409, 'schon als offenes Geschenk')
    // C hat kein Steam: Annehmen geht erst nach dem Verknüpfen
    await expectError(acceptGift(db, ids.c!, id), 409, 'Steam')
    await db.insert(s.externalIdentity).values({ memberId: ids.c!, provider: 'steam', externalId: `7656115${String(Date.now()).slice(-10)}` })
    await acceptGift(db, ids.c!, id)
    expect((await summary(ids.a!)).balance).toBe(630)
    const item = (await libraryView(db, ids.c!)).items.find(i => i.name.endsWith('Helm'))!
    expect(item).toMatchObject({ status: 'active', giftFrom: `${tag}-Kunde`, returnRefund: null })
    await expectError(returnItem(db, ids.c!, item.id), 409, 'Geschenke')
    // Kaufgrenze gilt beim Beschenkten
    await expectError(giveItem(db, ids.b!, { toId: ids.c!, productId: ids.p4! }), 409, 'besitzt das schon')

    // Individuelles Item als Geschenk: Anfrage von A für B, beim Freischalten wird es ein Geschenk
    ids.custom = (await saveProduct(db, actor(), null, draft({ name: `${tag} Eigene Waffe`, type: 'custom', classNames: [], price: 150, terms: DEFAULT_REQUEST_TERMS }))).id
    await expectError(createRequest(db, ids.a!, { productId: ids.custom!, title: 'Geschenkgewehr', description: '', className: `${tag}_gift`, giftToId: ids.low! }), 409, 'noch nicht nutzen')
    const req = await createRequest(db, ids.a!, { productId: ids.custom!, title: 'Geschenkgewehr', description: '', className: `${tag}_gift`, giftToId: ids.b!, giftMessage: 'Alles Gute' })
    const reviewer: RequestActor = { id: ids.admin!, callsign: `${tag}-Admin`, isSuperuser: true, permissions: [] }
    await actOnRequest(db, reviewer, req.id, 'provider', { action: 'unlock' })
    expect((await summary(ids.a!)).available).toBe(480)
    const gift = (await myGifts(db, ids.b!)).received.find(g => g.name === 'Geschenkgewehr')!
    expect(gift).toMatchObject({ status: 'open', amount: 150, message: 'Alles Gute', type: 'custom' })
    await acceptGift(db, ids.b!, gift.id)
    expect((await summary(ids.a!)).balance).toBe(480)
    expect((await libraryView(db, ids.b!)).items.find(i => i.name === 'Geschenkgewehr')).toMatchObject({ status: 'active', classNames: [`${tag}_gift`], giftFrom: `${tag}-Kunde` })
  })
})

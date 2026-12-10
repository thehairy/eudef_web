/**
 * Punkteshop Paket 6 gegen MySQL: Marktplatz. Angebot einstellen (nur mit Recht), Freigabe (nicht das eigene), nur
 * freigegeben im Shop, eigenes nicht anfragbar, Höchstpreis, Treuhand bei Zustimmung, Auszahlung nach Gebühr beim
 * Abschluss, Storno durch Käufer (Erstattungsanteil, Rest an Anbieter) und Anbieter (alles zurück), Streit melden,
 * abweisen und klären (Aufteilung), neue Freigabe nach Änderung, Dienstleistungs-Liste ohne Marktplatz.
 * Ohne DATABASE_URL übersprungen. Nur erfundene Namen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { CREDITS_SETTING, DEFAULT_CREDITS_CONFIG, SHOP_SETTING } from '@eudef/domain'
import { book, creditsSummary, saveCreditsSettings } from '../../server/lib/credits.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { saveShopSettings, shopView } from '../../server/lib/shop.ts'
import {
  deleteOffer, marketAdmin, marketRequestView, myOffers, reviewOffer, saveOffer, sellerAct, sellerRequests, settleDispute,
} from '../../server/lib/shop-market.ts'
import { actOnRequest, createRequest, type RequestActor, requestsAdmin, requestView } from '../../server/lib/shop-requests.ts'

const url = process.env.DATABASE_URL

describe.skipIf(!url)('Marktplatz gegen MySQL', { timeout: 60_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `mk${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const expectError = async (p: Promise<unknown>, status: number, text?: string) => {
    const e = await p.then(() => null, (err: unknown) => err)
    expect(e).toBeInstanceOf(ServiceError)
    expect((e as ServiceError).status).toBe(status)
    if (text) expect((e as ServiceError).message).toContain(text)
  }
  const saved: Record<string, unknown> = {}
  const balance = async (id: number) => (await creditsSummary(db, id)).balance
  const admin = (): RequestActor => ({ id: ids.admin!, callsign: `${tag}-Admin`, isSuperuser: true, permissions: [] })
  const seller = (): RequestActor => ({ id: ids.seller!, callsign: `${tag}-Anbieter`, isSuperuser: false, permissions: ['shop.market'] })
  const buyer = (): RequestActor => ({ id: ids.buyer!, callsign: `${tag}-Kunde`, isSuperuser: false, permissions: [] })
  const staff = (): RequestActor => ({ id: ids.staff!, callsign: `${tag}-Prüfer`, isSuperuser: false, permissions: ['shop.services', 'shop.market'] })
  const mine = () => [ids.seller!, ids.buyer!, ids.staff!]
  const offer = { name: `${tag} Reskin`, description: 'Ich passe eine Uniform nach euren Wünschen an.', price: 200, refundPct: 50 }

  beforeAll(async () => {
    for (const k of [CREDITS_SETTING, SHOP_SETTING]) saved[k] = (await db.select({ value: s.setting.value }).from(s.setting).where(eq(s.setting.key, k)))[0]?.value
    ids.career = await insertId(db.insert(s.career).values({ name: `${tag} Laufbahn` }))
    ids.group = await insertId(db.insert(s.rankGroup).values({ key: tag.slice(0, 16), name: `${tag} Gruppe`, color: '#888888' }))
    ids.track = await insertId(db.insert(s.rankTrack).values({ code: tag.slice(-4), name: `${tag} Track`, careerId: ids.career }))
    ids.rank = await insertId(db.insert(s.rank).values({ trackId: ids.track, groupId: ids.group, name: `${tag} Jäger`, sort: 1 }))
    ids.admin = await insertId(db.insert(s.member).values({ callsign: `${tag}-Admin`, isSuperuser: true }))
    for (const k of ['seller', 'buyer', 'staff']) ids[k] = await insertId(db.insert(s.member).values({ callsign: `${tag}-${k}`, careerId: ids.career, rankId: ids.rank }))
    await saveCreditsSettings(db, admin(), { enabled: true, minRankId: ids.rank!, config: DEFAULT_CREDITS_CONFIG })
    await saveShopSettings(db, admin(), { minRankId: ids.rank!, requireSteam: false, marketFeePct: 10, marketMaxPrice: 500 })
    for (const id of mine()) {
      await db.insert(s.creditBalance).values({ memberId: id, openedAt: new Date() }).onDuplicateKeyUpdate({ set: { balance: 0 } })
    }
    await book(db, { memberId: ids.buyer!, amount: 1000, source: 'manual', note: 'Startguthaben' })
  })

  afterAll(async () => {
    for (const k of [CREDITS_SETTING, SHOP_SETTING]) {
      await db.delete(s.setting).where(eq(s.setting.key, k))
      if (saved[k] !== undefined) await db.insert(s.setting).values({ key: k, value: saved[k] as Record<string, unknown> })
    }
    await db.delete(s.shopRequest).where(inArray(s.shopRequest.memberId, mine()))
    await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${tag}%`))
    await db.delete(s.member).where(inArray(s.member.id, [ids.admin!, ...mine()]))
    await db.delete(s.rank).where(eq(s.rank.trackId, ids.track!))
    await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track!))
    await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group!))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await pool.end()
  })

  it('Angebot: nur mit Recht, Höchstpreis, Freigabe nicht durch den Anbieter selbst, erst dann im Shop', async () => {
    await expectError(saveOffer(db, buyer(), null, offer), 403)
    await expectError(saveOffer(db, seller(), null, { ...offer, price: 501 }), 400, 'Höchstens')
    ids.offer = (await saveOffer(db, seller(), null, offer)).id
    const mineView = await myOffers(db, seller())
    expect(mineView).toMatchObject({ canOffer: true, feePct: 10, maxPrice: 500 })
    expect(mineView.offers[0]).toMatchObject({ id: ids.offer, marketStatus: 'pending', visible: false })
    const inShop = async (id: number) => (await shopView(db, id, { market: true })).products.find(p => p.id === ids.offer)
    expect(await inShop(ids.buyer!)).toBeUndefined()
    // Prüfer ohne Recht, Ablehnen nur mit Begründung
    await expectError(reviewOffer(db, buyer(), ids.offer!, { approve: true }), 403)
    await expectError(reviewOffer(db, staff(), ids.offer!, { approve: false, note: '' }), 400)
    await reviewOffer(db, staff(), ids.offer!, { approve: true })
    expect(await inShop(ids.buyer!)).toMatchObject({ type: 'service', seller: { callsign: `${tag}-seller`, mine: false }, request: { fee: 0, refundPct: 50 } })
    expect(await inShop(ids.seller!)).toMatchObject({ seller: { mine: true } })
    // Ohne Schalter shop.market nicht zu sehen und nicht anfragbar
    expect((await shopView(db, ids.buyer!)).products.some(p => p.id === ids.offer)).toBe(false)
    await expectError(createRequest(db, ids.buyer!, { productId: ids.offer!, title: 'Reskin', description: 'Bitte eine Wüstenuniform mit Abzeichen.' }, new Date(), { market: false }), 404)
    await expectError(createRequest(db, ids.seller!, { productId: ids.offer!, title: 'Selbst', description: 'Mein eigenes Angebot anfragen geht nicht.' }), 409, 'eigenes')
    // Eigenes Angebot freigeben geht nicht (außer Superuser)
    const own = (await saveOffer(db, staff(), null, { ...offer, name: `${tag} Eigenes` })).id
    await expectError(reviewOffer(db, staff(), own, { approve: true }), 409)
    await reviewOffer(db, admin(), own, { approve: false, note: 'Doppelt.' })
    await deleteOffer(db, staff(), own)
  })

  it('Treuhand: Zustimmung bucht ab, Abschluss zahlt nach Gebühr aus', async () => {
    const { id } = await createRequest(db, ids.buyer!, { productId: ids.offer!, title: 'Wüstenuniform', description: 'Bitte eine Wüstenuniform mit Abzeichen.' })
    ids.r1 = id
    expect((await sellerRequests(db, seller())).requests.map(r => r.id)).toContain(id)
    // Fremde (auch Prüfer) können als Anbieter nur kommentieren; Dienstleistungs-Liste zeigt Marktplatz nicht
    expect((await requestView(db, id, staff(), 'provider')).actions).toEqual(['comment'])
    await expectError(sellerAct(db, staff(), id, { action: 'offer', price: 100, estimate: '1 Woche' }), 404)
    expect((await requestsAdmin(db, 'service', admin())).requests.some(r => r.id === id)).toBe(false)
    await expectError(sellerAct(db, seller(), id, { action: 'offer', price: 600, estimate: '1 Woche' }), 400, 'höchstens')
    await sellerAct(db, seller(), id, { action: 'offer', price: 200, estimate: '1 Woche' })
    await actOnRequest(db, buyer(), id, 'buyer', { action: 'agree' })
    expect(await balance(ids.buyer!)).toBe(800)
    let v = await requestView(db, id, buyer(), 'buyer')
    expect(v.marketInfo).toMatchObject({ feePct: 10, escrow: 200, cancelBuyer: { buyer: 100, seller: 90, fee: 10 }, complete: { seller: 180, fee: 20 } })
    expect((await marketAdmin(db, admin())).escrow).toBeGreaterThanOrEqual(200)
    await sellerAct(db, seller(), id, { action: 'start' })
    await sellerAct(db, seller(), id, { action: 'complete', comment: 'Fertig.' })
    expect(await balance(ids.seller!)).toBe(180)
    v = await requestView(db, id, buyer(), 'buyer')
    expect(v).toMatchObject({ status: 'done', marketInfo: { escrow: 0, payout: 180, fee: 20 } })
    expect(v.entries.map(e => e.kind).slice(-2)).toEqual(['complete', 'payout'])
  })

  it('Storno: Käufer in Planung bekommt den Erstattungsanteil, der Anbieter den Rest; Anbieter-Storno gibt alles zurück', async () => {
    const a = await createRequest(db, ids.buyer!, { productId: ids.offer!, title: 'Storno Käufer', description: 'Bitte eine Wüstenuniform mit Abzeichen.' })
    await sellerAct(db, seller(), a.id, { action: 'offer', price: 100, estimate: '3 Tage' })
    await actOnRequest(db, buyer(), a.id, 'buyer', { action: 'agree' })
    expect((await requestView(db, a.id, buyer(), 'buyer')).cancelRefund).toBe(50)
    await actOnRequest(db, buyer(), a.id, 'buyer', { action: 'cancel' })
    // 800 − 100 + 50; Anbieter 180 + 45 (Gebühr 5)
    expect(await balance(ids.buyer!)).toBe(750)
    expect(await balance(ids.seller!)).toBe(225)

    const b = await createRequest(db, ids.buyer!, { productId: ids.offer!, title: 'Storno Anbieter', description: 'Bitte eine Wüstenuniform mit Abzeichen.' })
    await sellerAct(db, seller(), b.id, { action: 'offer', price: 100, estimate: '3 Tage' })
    await actOnRequest(db, buyer(), b.id, 'buyer', { action: 'agree' })
    await sellerAct(db, seller(), b.id, { action: 'start' })
    await sellerAct(db, seller(), b.id, { action: 'cancel', comment: 'Schaffe ich nicht.' })
    expect(await balance(ids.buyer!)).toBe(750)
    expect(await balance(ids.seller!)).toBe(225)
  })

  it('Streit: melden sperrt Schritte, abweisen lässt weiterlaufen, klären teilt auf', async () => {
    const { id } = await createRequest(db, ids.buyer!, { productId: ids.offer!, title: 'Streit', description: 'Bitte eine Wüstenuniform mit Abzeichen.' })
    await sellerAct(db, seller(), id, { action: 'offer', price: 100, estimate: '3 Tage' })
    await actOnRequest(db, buyer(), id, 'buyer', { action: 'agree' })
    await sellerAct(db, seller(), id, { action: 'start' })
    expect(await balance(ids.buyer!)).toBe(650)
    await expectError(actOnRequest(db, buyer(), id, 'buyer', { action: 'dispute', comment: '' }), 400)
    await actOnRequest(db, buyer(), id, 'buyer', { action: 'dispute', comment: 'Die Farben passen nicht zur Beschreibung.' })
    let v = await requestView(db, id, buyer(), 'buyer')
    expect(v).toMatchObject({ statusLabel: 'Streitfall', dispute: 'buyer', actions: ['undispute', 'comment'] })
    await expectError(sellerAct(db, seller(), id, { action: 'complete' }), 409)
    // Klären nur mit Recht laut Einstellung (Standard: Käufe bestätigen und erstatten), nie durch Beteiligte
    await expectError(settleDispute(db, staff(), id, { action: 'dismiss', comment: 'Passt so.' }), 403)
    await expectError(settleDispute(db, { ...seller(), permissions: ['shop.purchases'] }, id, { action: 'dismiss', comment: 'Passt so.' }), 409)
    expect((await marketRequestView(db, admin(), id)).mediate).toBe(true)
    await settleDispute(db, admin(), id, { action: 'dismiss', comment: 'Die Farben stehen so im Angebot.' })
    v = await requestView(db, id, buyer(), 'buyer')
    expect(v).toMatchObject({ dispute: null, statusLabel: 'In Arbeit' })
    // Anbieter meldet, Klärung: Käufer bekommt 30 von 100, Anbieter 70 − 7 Gebühr
    await sellerAct(db, seller(), id, { action: 'dispute', comment: 'Der Käufer antwortet nicht mehr.' })
    await expectError(settleDispute(db, admin(), id, { action: 'resolve', buyer: 101, comment: 'Zu viel.' }), 400)
    const res = await settleDispute(db, { id: ids.staff!, callsign: 'x', isSuperuser: false, permissions: ['shop.purchases'] }, id, { action: 'resolve', buyer: 30, comment: 'Halb fertig, fair geteilt.' })
    expect(res).toMatchObject({ buyer: 30, seller: 63, fee: 7 })
    expect(await balance(ids.buyer!)).toBe(680)
    expect(await balance(ids.seller!)).toBe(288)
    v = await requestView(db, id, buyer(), 'buyer')
    expect(v).toMatchObject({ status: 'done', dispute: null, marketInfo: { escrow: 0 } })
    expect(v.closeReason).toContain('Streit geklärt')
  })

  it('Änderung am Inhalt braucht eine neue Freigabe; Löschen nur ohne Aufträge', async () => {
    await saveOffer(db, seller(), ids.offer!, { ...offer })
    expect((await myOffers(db, seller())).offers.find(o => o.id === ids.offer)!.marketStatus).toBe('approved')
    await saveOffer(db, seller(), ids.offer!, { ...offer, price: 250 })
    expect((await myOffers(db, seller())).offers.find(o => o.id === ids.offer)).toMatchObject({ marketStatus: 'pending', visible: false, requests: { open: 0, total: 4 } })
    await expectError(deleteOffer(db, seller(), ids.offer!), 409)
    await expectError(saveOffer(db, staff(), ids.offer!, offer), 404)
  })
})

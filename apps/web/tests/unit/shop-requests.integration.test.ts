/**
 * Punkteshop Paket 4 gegen MySQL: Anfragen. Individuelle Items (Vormerkung, Limitierung, Runden, Annehmen, Ablehnen mit
 * Gebühr, Frist beim Käufer mit Gebühr und beim Prüfer ohne) und Dienstleistungen (Anfragegebühr, Priorität, erstes Angebot
 * vom Anbieter, Rückfrage sperrt Zustimmen, Gegenvorschlag, Runden, Zustimmung bucht ab, Zeitplan, In Arbeit, Prerelease,
 * Abschluss mit Item, Storno durch Käufer und Anbieter), Rechte je Art, nachträgliche Änderung freigeschalteter Items
 * (Paket 6), freigeschaltete Items deaktivieren, wieder aktivieren und löschen (WUN-36). Ohne DATABASE_URL übersprungen.
 * Nur erfundene Namen.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { CREDITS_SETTING, DEFAULT_CREDITS_CONFIG, DEFAULT_REQUEST_TERMS, type ProductDraft, SHOP_SETTING } from '@eudef/domain'
import { book, creditsSummary, saveCreditsSettings } from '../../server/lib/credits.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { saveProduct, saveShopSettings } from '../../server/lib/shop.ts'
import { planShopArma } from '../../server/lib/shop-arma.ts'
import { libraryView, runShopTick } from '../../server/lib/shop-library.ts'
import { actOnRequest, changeUnlockedItem, createRequest, myRequests, type RequestActor, requestsAdmin, requestView } from '../../server/lib/shop-requests.ts'
import { setUnlockedItemState } from '../../server/lib/shop-request-items.ts'
import { acceptGift, myGifts } from '../../server/lib/shop-gifts.ts'

const url = process.env.DATABASE_URL
const DAY = 86_400_000

describe.skipIf(!url)('Shop-Anfragen gegen MySQL', { timeout: 60_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `rq${Date.now().toString(36)}`
  const ids: Record<string, number> = {}
  const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId
  const actor = () => ({ id: ids.admin!, callsign: `${tag}-Admin`, isSuperuser: true })
  const mine = () => [ids.a!, ids.b!, ids.low!, ids.helper!]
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
  const available = async (id: number) => (await creditsSummary(db, id)).available
  const saved: Record<string, unknown> = {}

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
    ids.low = await insertId(db.insert(s.member).values({ callsign: `${tag}-Neu`, careerId: ids.career, rankId: ids.r1 }))
    ids.helper = await insertId(db.insert(s.member).values({ callsign: `${tag}-Helfer`, careerId: ids.career, rankId: ids.r2 }))
    const n = String(Date.now()).slice(-10)
    await db.insert(s.externalIdentity).values([
      { memberId: ids.a, provider: 'steam', externalId: `7656119${n}` },
      { memberId: ids.b, provider: 'steam', externalId: `7656118${n}` },
    ])
    await saveCreditsSettings(db, actor(), { enabled: true, minRankId: ids.r2!, config: DEFAULT_CREDITS_CONFIG })
    await saveShopSettings(db, actor(), { minRankId: ids.r2!, requireSteam: true, requestRounds: 2, requestDeadlineDays: 7, requestReminderHours: 24 })
    for (const id of [ids.a!, ids.b!]) {
      await db.insert(s.creditBalance).values({ memberId: id, openedAt: new Date() }).onDuplicateKeyUpdate({ set: { balance: 0 } })
      await book(db, { memberId: id, amount: 500, source: 'manual', note: 'Startguthaben' })
    }
  })

  afterAll(async () => {
    for (const k of [CREDITS_SETTING, SHOP_SETTING]) {
      await db.delete(s.setting).where(eq(s.setting.key, k))
      if (saved[k] !== undefined) await db.insert(s.setting).values({ key: k, value: saved[k] as Record<string, unknown> })
    }
    await db.delete(s.setting).where(eq(s.setting.key, 'shop.arma'))
    await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${tag}%`))
    await db.delete(s.shopTag).where(like(s.shopTag.name, `${tag}%`))
    await db.delete(s.member).where(inArray(s.member.id, [ids.admin!, ...mine()]))
    await db.delete(s.rank).where(eq(s.rank.trackId, ids.track!))
    await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track!))
    await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group!))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await pool.end()
  })

  const buyer = (id: number): RequestActor => ({ id, callsign: `${tag}-K`, isSuperuser: false, permissions: [] })
  const reviewer = (): RequestActor => ({ id: ids.helper!, callsign: `${tag}-Helfer`, isSuperuser: false, permissions: ['shop.custom', 'shop.services'] })
  const balance = async (id: number) => (await creditsSummary(db, id)).balance

  it('Individuelles Item: Vormerkung, Limitierung, Runden, Annehmen', async () => {
    ids.custom = (await saveProduct(db, actor(), null, draft({ name: `${tag} Eigene Waffe`, type: 'custom', classNames: [], price: 150, limitPerMember: 3, terms: { ...DEFAULT_REQUEST_TERMS, rejectionFee: 20 } }))).id
    await expectError(createRequest(db, ids.a!, { productId: ids.custom!, title: 'Testgewehr', description: 'Bitte', className: 'mit leerzeichen' }), 400, 'kein gültiger')
    await expectError(createRequest(db, ids.low!, { productId: ids.custom!, title: 'Testgewehr', description: 'Bitte', className: 'x_1' }), 403)
    const { id } = await createRequest(db, ids.a!, { productId: ids.custom!, title: 'Testgewehr', description: 'Ein erfundenes Gewehr.', className: `${tag}_rifle` })
    expect(await available(ids.a!)).toBe(350)
    expect(await balance(ids.a!)).toBe(500)
    let v = await requestView(db, id, reviewer(), 'provider')
    expect(v.statusLabel).toBe('In Prüfung')
    expect(v.actions).toEqual(['unlock', 'limit', 'reject', 'comment'])
    // Käufer ist nicht am Zug, fremde Anfrage gibt es nicht, ohne Recht kein Zugriff
    await expectError(actOnRequest(db, buyer(ids.a!), id, 'buyer', { action: 'accept' }), 409)
    await expectError(requestView(db, id, buyer(ids.b!), 'buyer'), 404)
    await expectError(requestView(db, id, buyer(ids.b!), 'provider'), 403)
    await expectError(actOnRequest(db, reviewer(), id, 'provider', { action: 'limit', scope: 'nur', scopeClasses: [] }), 400, 'Waffenklasse')
    await actOnRequest(db, reviewer(), id, 'provider', { action: 'limit', scope: 'nur', scopeClasses: ['Kompakt1', 'Kompakt2'], comment: 'Nur kompakt.' })
    v = await requestView(db, id, buyer(ids.a!), 'buyer')
    expect(v.statusLabel).toBe('Limitierung vorgeschlagen')
    expect(v.scopeText).toBe('nur in Kompakt1, Kompakt2')
    await actOnRequest(db, buyer(ids.a!), id, 'buyer', { action: 'decline', comment: 'Lieber auch DMR.' })
    await actOnRequest(db, reviewer(), id, 'provider', { action: 'limit', scope: 'nur', scopeClasses: ['Kompakt1', 'DMR'] })
    await actOnRequest(db, buyer(ids.a!), id, 'buyer', { action: 'accept' })
    v = await requestView(db, id, buyer(ids.a!), 'buyer')
    expect(v.status).toBe('done')
    expect(v.statusLabel).toBe('Freigeschaltet')
    expect(await balance(ids.a!)).toBe(350)
    expect(await available(ids.a!)).toBe(350)
    const item = (await libraryView(db, ids.a!)).items.find(i => i.id === v.itemId)!
    expect(item).toMatchObject({ status: 'active', type: 'custom', classNames: [`${tag}_rifle`] })
    // Steht im Soll-Stand für die Arma-DB, mit Limitierung
    const plan = await planShopArma(db, new Date(), [ids.a!])
    expect(plan.insert.some(w => w.className === `${tag}_rifle` && w.scope === 'nur' && w.scopeClasses === 'Kompakt1,DMR')).toBe(true)
    expect(v.entries.map(e => e.kind)).toEqual(['request', 'limit', 'decline', 'limit', 'accept'])
  })

  it('Individuelles Item: Runden erschöpft, Ablehnung mit Gebühr, Frist', async () => {
    // Runde 2 von 2: Ablehnen beendet ohne Gebühr
    const a = await createRequest(db, ids.b!, { productId: ids.custom!, title: 'Runden', description: '', className: `${tag}_r1` })
    await actOnRequest(db, reviewer(), a.id, 'provider', { action: 'limit', scope: 'ausser', scopeClasses: ['MG'] })
    await actOnRequest(db, buyer(ids.b!), a.id, 'buyer', { action: 'decline', comment: 'Nein danke.' })
    await actOnRequest(db, reviewer(), a.id, 'provider', { action: 'limit', scope: 'ausser', scopeClasses: ['MG', 'LAT'] })
    await actOnRequest(db, buyer(ids.b!), a.id, 'buyer', { action: 'decline', comment: 'Immer noch nicht.' })
    expect((await requestView(db, a.id, buyer(ids.b!), 'buyer')).closeReason).toContain('2 Runden')
    expect(await available(ids.b!)).toBe(500)
    // Ablehnung mit Gebühr
    const b = await createRequest(db, ids.b!, { productId: ids.custom!, title: 'Geht nicht', description: '', className: `${tag}_r2` })
    await expectError(actOnRequest(db, reviewer(), b.id, 'provider', { action: 'reject', comment: '' }), 400)
    await actOnRequest(db, reviewer(), b.id, 'provider', { action: 'reject', comment: 'Nicht umsetzbar.', chargeFee: true })
    expect(await balance(ids.b!)).toBe(480)
    expect(await available(ids.b!)).toBe(480)
    // Frist: Käufer am Zug → Gebühr; Prüfer am Zug → keine
    const c = await createRequest(db, ids.b!, { productId: ids.custom!, title: 'Frist Käufer', description: '', className: `${tag}_r3` })
    await actOnRequest(db, reviewer(), c.id, 'provider', { action: 'limit', scope: 'nur', scopeClasses: ['DMR'] })
    const d = await createRequest(db, ids.b!, { productId: ids.custom!, title: 'Frist Prüfer', description: '', className: `${tag}_r4` })
    const tick = await runShopTick(db, new Date(Date.now() + 8 * DAY), { memberIds: [ids.b!] })
    expect(tick.requestsExpired).toBe(2)
    expect(await balance(ids.b!)).toBe(460)
    expect(await available(ids.b!)).toBe(460)
    expect((await requestView(db, d.id, buyer(ids.b!), 'buyer')).status).toBe('rejected')
    // Kaufgrenze 3 je Mitglied: abgelehnte zählen nicht, eine freigeschaltete schon
    const mineList = await myRequests(db, ids.b!)
    expect(mineList.requests).toHaveLength(4)
  })

  it('Dienstleistung: Gebühr, Priorität, Rückfrage, Gegenvorschlag, Zustimmung, Zeitplan, Abschluss mit Item', async () => {
    ids.service = (await saveProduct(db, actor(), null, draft({
      name: `${tag} Reskin`, type: 'service', classNames: [], price: 300,
      terms: { ...DEFAULT_REQUEST_TERMS, requestFee: 10, planningRefundPct: 50, maxRounds: 3, providerId: ids.helper!, prioHigh: { mode: 'pct', value: 10 }, prioLow: { mode: 'fixed', value: 20 } },
    }))).id
    await expectError(createRequest(db, ids.a!, { productId: ids.service!, title: 'Reskin', description: 'zu kurz' }), 400, 'ausführlich')
    const { id } = await createRequest(db, ids.a!, { productId: ids.service!, title: 'Reskin', description: 'Bitte eine Uniform in Oliv mit eigenem Abzeichen.', priority: 'high' })
    expect(await balance(ids.a!)).toBe(340)
    let v = await requestView(db, id, reviewer(), 'provider')
    expect(v.statusLabel).toBe('Angefragt')
    expect(v.provider?.id).toBe(ids.helper)
    // Käufer kann ohne Angebot nicht zustimmen
    await expectError(actOnRequest(db, buyer(ids.a!), id, 'buyer', { action: 'agree' }), 409)
    await actOnRequest(db, reviewer(), id, 'provider', { action: 'info', comment: 'Welches Abzeichen genau?' })
    v = await requestView(db, id, buyer(ids.a!), 'buyer')
    expect(v.statusLabel).toBe('Weitere Infos benötigt')
    expect(v.actions).toEqual(['answer', 'comment', 'cancel'])
    await actOnRequest(db, buyer(ids.a!), id, 'buyer', { action: 'answer', comment: 'Das Staffelabzeichen.' })
    await actOnRequest(db, reviewer(), id, 'provider', { action: 'offer', price: 200, estimate: 'etwa 2 Wochen', comment: 'Machbar.' })
    v = await requestView(db, id, buyer(ids.a!), 'buyer')
    expect(v.offerTotal).toBe(220)
    await actOnRequest(db, buyer(ids.a!), id, 'buyer', { action: 'counter', price: 150, comment: 'Geht es günstiger?' })
    await actOnRequest(db, reviewer(), id, 'provider', { action: 'offer', price: 180, estimate: 'etwa 2 Wochen' })
    await actOnRequest(db, buyer(ids.a!), id, 'buyer', { action: 'agree' })
    v = await requestView(db, id, buyer(ids.a!), 'buyer')
    expect(v.status).toBe('planning')
    expect(v.paid).toBe(198)
    expect(v.cancelRefund).toBe(99)
    expect(await balance(ids.a!)).toBe(142)
    await expectError(actOnRequest(db, reviewer(), id, 'provider', { action: 'steps', steps: [{ title: '', dueOn: null, status: 'open' }] }), 400)
    await actOnRequest(db, reviewer(), id, 'provider', { action: 'steps', steps: [{ title: 'Entwurf', dueOn: '2026-12-20', status: 'doing' }, { title: 'Fertig', dueOn: null, status: 'open' }] })
    await actOnRequest(db, reviewer(), id, 'provider', { action: 'start' })
    await expectError(actOnRequest(db, reviewer(), id, 'provider', { action: 'prerelease', url: 'ftp://x' }), 400)
    await actOnRequest(db, reviewer(), id, 'provider', { action: 'prerelease', url: 'https://example.invalid/test.zip', comment: 'Bitte testen.' })
    await actOnRequest(db, buyer(ids.a!), id, 'buyer', { action: 'comment', comment: 'Sieht gut aus.' })
    await actOnRequest(db, reviewer(), id, 'provider', { action: 'complete', classNames: [`${tag}_uniform`] })
    v = await requestView(db, id, buyer(ids.a!), 'buyer')
    expect(v.status).toBe('done')
    expect(v.steps.map(x => x.title)).toEqual(['Entwurf', 'Fertig'])
    const item = (await libraryView(db, ids.a!)).items.find(i => i.id === v.itemId)!
    expect(item).toMatchObject({ status: 'active', type: 'service', classNames: [`${tag}_uniform`] })
    const admin = await requestsAdmin(db, 'service', reviewer(), 'closed')
    expect(admin.requests.some(r => r.id === id)).toBe(true)
  })

  it('Dienstleistung: Storno durch Käufer in Planung und durch Anbieter, Runden, fremde Anbieter', async () => {
    const before = await balance(ids.b!)
    const a = await createRequest(db, ids.b!, { productId: ids.service!, title: 'Storno Käufer', description: 'Eine erfundene Dienstleistung für den Test.', priority: 'low' })
    await actOnRequest(db, reviewer(), a.id, 'provider', { action: 'offer', price: 100, estimate: '3 Tage' })
    expect((await requestView(db, a.id, buyer(ids.b!), 'buyer')).offerTotal).toBe(80)
    await actOnRequest(db, buyer(ids.b!), a.id, 'buyer', { action: 'agree' })
    expect(await balance(ids.b!)).toBe(before - 10 - 80)
    await actOnRequest(db, buyer(ids.b!), a.id, 'buyer', { action: 'cancel', comment: 'Doch nicht.' })
    expect(await balance(ids.b!)).toBe(before - 10 - 40)
    // Anbieter storniert: alles zurück
    const b = await createRequest(db, ids.b!, { productId: ids.service!, title: 'Storno Anbieter', description: 'Noch eine erfundene Dienstleistung.' })
    await actOnRequest(db, reviewer(), b.id, 'provider', { action: 'offer', price: 50, estimate: '1 Tag' })
    await actOnRequest(db, buyer(ids.b!), b.id, 'buyer', { action: 'agree' })
    await actOnRequest(db, reviewer(), b.id, 'provider', { action: 'cancel', comment: 'Nicht umsetzbar.' })
    expect(await balance(ids.b!)).toBe(before - 10 - 40)
    // Jemand anderes mit Recht: nur kommentieren, die zuständige Person handelt
    const other: RequestActor = { id: ids.admin!, callsign: `${tag}-Admin`, isSuperuser: false, permissions: ['shop.services'] }
    const c = await createRequest(db, ids.b!, { productId: ids.service!, title: 'Runden', description: 'Eine dritte erfundene Dienstleistung.' })
    expect((await requestView(db, c.id, other, 'provider')).actions).toEqual(['comment'])
    await expectError(actOnRequest(db, other, c.id, 'provider', { action: 'offer', price: 10, estimate: 'x' }), 409)
    // Drei Runden, dann beendet der nächste Gegenvorschlag die Anfrage
    for (let i = 0; i < 3; i++) {
      await actOnRequest(db, reviewer(), c.id, 'provider', { action: 'offer', price: 100 - i, estimate: '1 Tag' })
      await actOnRequest(db, buyer(ids.b!), c.id, 'buyer', { action: 'counter', price: 10 })
    }
    expect((await requestView(db, c.id, buyer(ids.b!), 'buyer')).status).toBe('rejected')
  })

  it('Freigeschaltetes individuelles Item ändern: Klassenname und Limitierung, Spiegel schreibt neu', async () => {
    const { id } = await createRequest(db, ids.b!, { productId: ids.custom!, title: 'Änderbar', description: 'Wird später geändert.', className: `${tag}_old` })
    await actOnRequest(db, reviewer(), id, 'provider', { action: 'unlock' })
    let v = await requestView(db, id, reviewer(), 'provider')
    expect(v.canModify).toBe(true)
    expect((await requestView(db, id, buyer(ids.b!), 'buyer')).canModify).toBe(false)
    const itemId = v.itemId!
    let plan = await planShopArma(db, new Date(), [ids.b!])
    expect(plan.insert.some(w => w.itemId === itemId && w.className === `${tag}_old`)).toBe(true)
    // Spiegel tut so, als stünde die Zeile schon in der Arma-DB
    await db.insert(s.shopArmaItem).values({ itemId, className: `${tag}_old`, steamId: 'x', until: null })
    // Ohne Recht nicht, ungültig nicht, ohne Änderung nicht
    const noRight: RequestActor = { id: ids.helper!, callsign: 'x', isSuperuser: false, permissions: ['shop.services'] }
    await expectError(changeUnlockedItem(db, noRight, id, { className: `${tag}_new`, scope: 'alle', scopeClasses: [] }), 403)
    await expectError(changeUnlockedItem(db, reviewer(), id, { className: 'mit leerzeichen', scope: 'alle', scopeClasses: [] }), 400)
    await expectError(changeUnlockedItem(db, reviewer(), id, { className: `${tag}_old`, scope: 'nur', scopeClasses: [] }), 400, 'Waffenklasse')
    await expectError(changeUnlockedItem(db, reviewer(), id, { className: `${tag}_old`, scope: 'alle', scopeClasses: [] }), 400, 'nichts geändert')
    // Neuer Klassenname mit Limitierung: alte Zeile raus, neue rein
    await changeUnlockedItem(db, reviewer(), id, { className: `${tag}_new`, scope: 'nur', scopeClasses: ['DMR'], comment: 'Neue Version im Modset.' })
    const item = (await libraryView(db, ids.b!)).items.find(i => i.id === itemId)!
    expect(item).toMatchObject({ classNames: [`${tag}_new`], scopeText: 'nur in DMR' })
    plan = await planShopArma(db, new Date(), [ids.b!])
    expect(plan.remove).toContainEqual({ itemId, className: `${tag}_old` })
    expect(plan.insert.some(w => w.itemId === itemId && w.className === `${tag}_new` && w.scopeClasses === 'DMR')).toBe(true)
    // Gleicher Klassenname, nur Limitierung: Spiegelzeile wird vergessen und neu geschrieben
    await db.insert(s.shopArmaItem).values({ itemId, className: `${tag}_new`, steamId: 'x', until: null })
    await changeUnlockedItem(db, reviewer(), id, { className: `${tag}_new`, scope: 'ausser', scopeClasses: ['MG'] })
    plan = await planShopArma(db, new Date(), [ids.b!])
    expect(plan.insert.some(w => w.itemId === itemId && w.scope === 'ausser' && w.scopeClasses === 'MG')).toBe(true)
    v = await requestView(db, id, buyer(ids.b!), 'buyer')
    expect(v).toMatchObject({ className: `${tag}_new`, scope: 'ausser', scopeText: 'in allen außer MG' })
    expect(v.entries.filter(e => e.kind === 'modify')).toHaveLength(2)
    // Nicht mehr in der Bibliothek: keine Änderung
    await db.update(s.shopPurchaseItem).set({ status: 'removed' }).where(eq(s.shopPurchaseItem.id, itemId))
    expect((await requestView(db, id, reviewer(), 'provider')).canModify).toBe(false)
    await expectError(changeUnlockedItem(db, reviewer(), id, { className: `${tag}_x`, scope: 'alle', scopeClasses: [] }), 409)
    await db.delete(s.shopArmaItem).where(eq(s.shopArmaItem.itemId, itemId))
  })

  it('Freigeschaltetes individuelles Item deaktivieren, wieder aktivieren, löschen; Geschenk zurückziehen (WUN-36)', async () => {
    const pid = (await saveProduct(db, actor(), null, draft({ name: `${tag} Abschaltbar`, type: 'custom', classNames: [], price: 150, terms: DEFAULT_REQUEST_TERMS }))).id
    await book(db, { memberId: ids.a!, amount: 600, source: 'manual', note: 'Aufstocken' })
    const { id } = await createRequest(db, ids.a!, { productId: pid, title: 'Abschaltbar', description: 'Wird deaktiviert.', className: `${tag}_off` })
    await actOnRequest(db, reviewer(), id, 'provider', { action: 'unlock' })
    let v = await requestView(db, id, reviewer(), 'provider')
    expect(v.canItemState).toBe(true)
    expect(v.unlocked).toMatchObject({ state: 'active', maxRefund: 150, owner: null })
    expect((await requestView(db, id, buyer(ids.a!), 'buyer')).canItemState).toBe(false)
    const itemId = v.itemId!
    // Spiegel tut so, als stünde die Zeile schon in der Arma-DB
    await db.insert(s.shopArmaItem).values({ itemId, className: `${tag}_off`, steamId: 'x', until: null })

    // Ohne Recht nicht, ohne Grund nicht, Aktivieren nur wenn deaktiviert
    const noRight: RequestActor = { id: ids.helper!, callsign: 'x', isSuperuser: false, permissions: ['shop.services'] }
    await expectError(setUnlockedItemState(db, noRight, id, { action: 'disable', reason: 'Test' }), 403)
    await expectError(setUnlockedItemState(db, reviewer(), id, { action: 'disable' }), 400, 'Grund')
    await expectError(setUnlockedItemState(db, reviewer(), id, { action: 'enable' }), 409, 'nicht deaktiviert')

    // Deaktivieren: bleibt in der Bibliothek, der Abgleich nimmt die Zeile aus der Arma-DB
    await setUnlockedItemState(db, reviewer(), id, { action: 'disable', reason: 'Modell fehlerhaft' })
    let plan = await planShopArma(db, new Date(), [ids.a!])
    expect(plan.remove).toContainEqual({ itemId, className: `${tag}_off` })
    expect(plan.insert.some(w => w.itemId === itemId)).toBe(false)
    const lib = (await libraryView(db, ids.a!)).items.find(i => i.id === itemId)!
    expect(lib).toMatchObject({ status: 'active', disabledNote: 'Modell fehlerhaft' })
    expect(lib.disabledAt).not.toBeNull()
    expect((await requestsAdmin(db, 'custom', reviewer(), 'closed')).requests.find(x => x.id === id)?.itemState).toBe('disabled')
    expect((await requestView(db, id, buyer(ids.a!), 'buyer')).unlocked).toMatchObject({ state: 'disabled', label: 'Deaktiviert', note: 'Modell fehlerhaft' })
    await expectError(setUnlockedItemState(db, reviewer(), id, { action: 'disable', reason: 'nochmal' }), 409, 'schon deaktiviert')
    // Ändern geht auch im deaktivierten Zustand
    expect((await requestView(db, id, reviewer(), 'provider')).canModify).toBe(true)

    // Wieder aktiv: der Abgleich schreibt die Zeile neu
    await db.delete(s.shopArmaItem).where(eq(s.shopArmaItem.itemId, itemId))
    await setUnlockedItemState(db, reviewer(), id, { action: 'enable' })
    plan = await planShopArma(db, new Date(), [ids.a!])
    expect(plan.insert.some(w => w.itemId === itemId && w.className === `${tag}_off`)).toBe(true)
    expect((await libraryView(db, ids.a!)).items.find(i => i.id === itemId)?.disabledAt).toBeNull()

    // Löschen mit Teil-Erstattung an den Käufer; Anfrage und Verlauf bleiben
    const before = await balance(ids.a!)
    await expectError(setUnlockedItemState(db, reviewer(), id, { action: 'remove', reason: 'Fällt weg', refund: 151 }), 400, 'Höchstens')
    const res = await setUnlockedItemState(db, reviewer(), id, { action: 'remove', reason: 'Fällt weg', refund: 100 })
    expect(res.refund).toBe(100)
    expect(await balance(ids.a!)).toBe(before + 100)
    expect((await libraryView(db, ids.a!)).items.find(i => i.id === itemId)).toMatchObject({ status: 'removed', refunded: 100, disabledAt: null })
    v = await requestView(db, id, reviewer(), 'provider')
    expect(v).toMatchObject({ status: 'done', canModify: false, refunded: 100, unlocked: { state: 'ended', label: 'Entfernt', maxRefund: 0 } })
    expect(v.entries.map(e => e.kind)).toEqual(expect.arrayContaining(['disable', 'enable', 'remove']))
    expect((await requestsAdmin(db, 'custom', reviewer(), 'closed')).requests.find(x => x.id === id)?.itemState).toBe('removed')
    await expectError(setUnlockedItemState(db, reviewer(), id, { action: 'remove', reason: 'nochmal' }), 409, 'schon gelöscht')

    // Geschenk noch offen: nur Löschen (zieht das Geschenk zurück, Vormerkung beim Schenker frei)
    const g = await createRequest(db, ids.a!, { productId: pid, title: 'Geschenk weg', description: '', className: `${tag}_g`, giftToId: ids.b! })
    const avail = await available(ids.a!)
    await actOnRequest(db, reviewer(), g.id, 'provider', { action: 'unlock' })
    expect((await requestView(db, g.id, reviewer(), 'provider')).unlocked).toMatchObject({ state: 'gift', label: 'Geschenk offen' })
    await expectError(setUnlockedItemState(db, reviewer(), g.id, { action: 'disable', reason: 'Test' }), 409, 'nur löschen')
    await setUnlockedItemState(db, reviewer(), g.id, { action: 'remove', reason: 'Doch nicht' })
    expect(await available(ids.a!)).toBe(avail + 150)
    expect((await requestView(db, g.id, reviewer(), 'provider')).unlocked).toMatchObject({ state: 'ended', label: 'Geschenk zurückgezogen' })
    expect((await myGifts(db, ids.b!)).received.find(x => x.name === 'Geschenk weg')?.status).toBe('withdrawn')

    // Geschenk angenommen, dann gelöscht: Erstattung an den Schenker, nicht an den Besitzer
    const h = await createRequest(db, ids.a!, { productId: pid, title: 'Geschenk da', description: '', className: `${tag}_h`, giftToId: ids.b! })
    await actOnRequest(db, reviewer(), h.id, 'provider', { action: 'unlock' })
    await acceptGift(db, ids.b!, (await myGifts(db, ids.b!)).received.find(x => x.name === 'Geschenk da')!.id)
    expect((await requestView(db, h.id, reviewer(), 'provider')).unlocked).toMatchObject({ state: 'active', owner: `${tag}-Zweit` })
    const [a0, b0] = [await balance(ids.a!), await balance(ids.b!)]
    await setUnlockedItemState(db, reviewer(), h.id, { action: 'remove', reason: 'Weg damit', refund: 150 })
    expect(await balance(ids.a!)).toBe(a0 + 150)
    expect(await balance(ids.b!)).toBe(b0)
    expect((await libraryView(db, ids.b!)).items.find(i => i.name === 'Geschenk da')?.status).toBe('removed')
  })
})

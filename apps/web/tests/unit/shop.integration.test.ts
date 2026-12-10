/**
 * Punkteshop Paket 3 gegen MySQL: Katalog (Prüfung, Tags), Warenkorb und Kauf (alles oder nichts, Testphase, Bestätigung
 * mit Vormerkung, Voraussetzung, Kaufgrenze, Stückzahl, nicht genug Credits), Bestätigen und automatisches Ablehnen,
 * Rückgabe mit Erstattung, Abos (verlängern, pausieren, fortsetzen, ablaufen), Deaktivieren mit Erstattung nach
 * Besitzdauer, Erstatten und Entfernen, Kaufprotokoll und der Abgleich in die Spieler-Items (eigene Tabelle mit Präfix).
 * Jobs laufen nur über die eigenen Mitglieder. Ohne DATABASE_URL übersprungen. Nur erfundene Namen und SteamIDs.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb, eq, inArray, like, schema as s } from '@eudef/db'
import { ARSENAL_DEFAULTS, type ArsenalSettings, arsenalTable, CREDITS_SETTING, DEFAULT_CREDITS_CONFIG, type ProductDraft, SHOP_SETTING } from '@eudef/domain'
import { book, creditsSummary, saveCreditsSettings } from '../../server/lib/credits.ts'
import { ServiceError } from '../../server/lib/member-admin.ts'
import { addToCart, cartView, catalogAdmin, checkout, saveProduct, saveShopSettings, saveTags, shopView } from '../../server/lib/shop.ts'
import { planShopArma, runShopArma } from '../../server/lib/shop-arma.ts'
import {
  confirmItem, libraryView, purchaseLog, purchasesAdmin, refundItem, rejectItem, removeItem, renewItem, returnItem, runShopTick, setAutoRenew, setProductStatus,
} from '../../server/lib/shop-library.ts'

const url = process.env.DATABASE_URL
const DAY = 86_400_000

describe.skipIf(!url)('Shop gegen MySQL', { timeout: 60_000 }, () => {
  const { db, pool } = createDb({ url: url ?? '', connectionLimit: 4 })
  const tag = `sh${Date.now().toString(36)}`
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
    confirm: false, confirmDays: 3, returnable: false, returnDays: 7, refundMode: 'pct', refundValue: 100, periodDays: null, trialDays: 0, trialOnce: true,
    resumeMode: 'auto', availableFrom: null, availableTo: null, hiddenOutside: true, ...patch,
  })
  const available = async (id: number) => (await creditsSummary(db, id)).available
  const itemsOf = async (memberId: number) => (await libraryView(db, memberId)).items
  const prefix = `t${tag}_`
  const players = `\`${arsenalTable(prefix, 'Spieler')}\``
  const arsenal: ArsenalSettings = { ...ARSENAL_DEFAULTS, prefix, syncEnabled: true }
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
    const n = String(Date.now()).slice(-10)
    await db.insert(s.externalIdentity).values([
      { memberId: ids.a, provider: 'steam', externalId: `7656119${n}` },
      { memberId: ids.b, provider: 'steam', externalId: `7656118${n}` },
    ])
    await saveCreditsSettings(db, actor(), { enabled: true, minRankId: ids.r2!, config: DEFAULT_CREDITS_CONFIG })
    await saveShopSettings(db, actor(), { minRankId: ids.r2!, requireSteam: true, cartReminderHours: 24, renewNoticeDays: 3, removalRefund: [{ days: 7, pct: 100 }, { days: 30, pct: 50 }] })
    for (const id of [ids.a!, ids.b!]) {
      await db.insert(s.creditBalance).values({ memberId: id, openedAt: new Date() }).onDuplicateKeyUpdate({ set: { balance: 0 } })
      await book(db, { memberId: id, amount: 500, source: 'manual', note: 'Startguthaben' })
    }
    await pool.query(`CREATE TABLE ${players} (id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NULL, created_by VARCHAR(255), updated_by VARCHAR(255),
      SteamID VARCHAR(32) NOT NULL, Spieler VARCHAR(255) NULL, Bezeichnung TEXT NULL, Klassenname VARCHAR(255) NOT NULL, Alle TINYINT(1) NOT NULL DEFAULT 0, Nur_Waffenklassen TEXT NULL,
      Ausser_Waffenklassen TEXT NULL, Immer_erlaubt TINYINT(1) NOT NULL DEFAULT 0, Gueltig_bis DATETIME NULL, Herkunft VARCHAR(64) NOT NULL DEFAULT '', Portal_Ref VARCHAR(64) NULL)`)
  })

  afterAll(async () => {
    for (const k of [CREDITS_SETTING, SHOP_SETTING]) {
      await db.delete(s.setting).where(eq(s.setting.key, k))
      if (saved[k] !== undefined) await db.insert(s.setting).values({ key: k, value: saved[k] as Record<string, unknown> })
    }
    await db.delete(s.setting).where(eq(s.setting.key, 'shop.arma'))
    await pool.query(`DROP TABLE IF EXISTS ${players}`)
    await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${tag}%`))
    await db.delete(s.shopTag).where(like(s.shopTag.name, `${tag}%`))
    await db.delete(s.member).where(inArray(s.member.id, [ids.admin!, ...mine()]))
    await db.delete(s.rank).where(eq(s.rank.trackId, ids.track!))
    await db.delete(s.rankTrack).where(eq(s.rankTrack.id, ids.track!))
    await db.delete(s.rankGroup).where(eq(s.rankGroup.id, ids.group!))
    await db.delete(s.career).where(eq(s.career.id, ids.career!))
    await pool.end()
  })

  it('Katalog: Prüfung, Tags, Produkte anlegen und ändern', async () => {
    await expectError(saveProduct(db, actor(), null, draft({ classNames: [] })), 400, 'Klassennamen')
    await expectError(saveProduct(db, actor(), null, draft({ classNames: ['a b'] })), 400, 'kein gültiger Klassenname')
    await expectError(saveProduct(db, actor(), null, draft({ type: 'seasonal' })), 400, 'Zeitfenster')
    await expectError(saveProduct(db, actor(), null, draft({ type: 'subscription' })), 400, 'Laufzeit')
    await expectError(saveProduct(db, actor(), null, draft({ price: 10, minPrice: 20 })), 400, 'Mindestpreis')
    const tags = await saveTags(db, actor(), { tags: [{ id: null, name: `${tag} Uniform` }], removed: [] })
    const t1 = tags.find(t => t.name === `${tag} Uniform`)!.id
    ids.perm = (await saveProduct(db, actor(), null, draft({ name: `${tag} Tarnanzug`, tagIds: [t1], classNames: [`${tag}_uni_a`, `${tag}_uni_b`], returnable: true, returnDays: 7, refundValue: 50, scope: 'nur', scopeClasses: ['DMR', 'Sniper'] }))).id
    ids.sub = (await saveProduct(db, actor(), null, draft({ name: `${tag} Abo-Visier`, type: 'subscription', price: 30, periodDays: 30, trialDays: 7, classNames: [`${tag}_visier`] }))).id
    ids.conf = (await saveProduct(db, actor(), null, draft({ name: `${tag} Sondergewehr`, price: 40, confirm: true, confirmDays: 2, classNames: [`${tag}_gewehr`] }))).id
    ids.req = (await saveProduct(db, actor(), null, draft({ name: `${tag} Abzeichen`, price: 10, requiresProductId: ids.perm!, classNames: [`${tag}_abz`] }))).id
    ids.rare = (await saveProduct(db, actor(), null, draft({ name: `${tag} Einzelstück`, price: 20, stock: 1, classNames: [`${tag}_rar`] }))).id
    ids.pricey = (await saveProduct(db, actor(), null, draft({ name: `${tag} Teuer`, price: 9000, classNames: [`${tag}_teuer`] }))).id
    await expectError(saveProduct(db, actor(), ids.req!, draft({ requiresProductId: ids.req! })), 400, 'sich selbst')
    const admin = await catalogAdmin(db)
    const perm = admin.products.find(p => p.id === ids.perm)!
    expect(perm.draft).toMatchObject({ classNames: [`${tag}_uni_a`, `${tag}_uni_b`], tagIds: [t1], scope: 'nur', scopeClasses: ['DMR', 'Sniper'] })
  })

  it('Shop-Ansicht: Rang und Steam; Warenkorb prüft wie der Kauf', async () => {
    const low = await shopView(db, ids.low!)
    expect(low.access).toMatchObject({ rankOk: false, steamOk: false })
    const view = await shopView(db, ids.a!)
    expect(view.access).toMatchObject({ rankOk: true, steamOk: true })
    expect(view.products.find(p => p.id === ids.sub)!.trialDays).toBe(7)
    await addToCart(db, ids.low!, ids.perm!)
    const lowCart = await cartView(db, ids.low!)
    expect(lowCart.ok).toBe(false)
    expect(lowCart.errors.join(' ')).toContain('Rang')
    await expectError(checkout(db, ids.low!, [ids.perm!]), 409)
  })

  it('Kauf: alles oder nichts, Testphase, Bestätigung vorgemerkt, Voraussetzung, Stückzahl', async () => {
    for (const p of [ids.perm!, ids.sub!, ids.conf!, ids.pricey!]) await addToCart(db, ids.a!, p)
    let cart = await cartView(db, ids.a!)
    expect(cart.ok).toBe(false)
    expect(cart.errors.join(' ')).toContain('Nicht genug verfügbare Credits')
    await expectError(checkout(db, ids.a!, [ids.perm!, ids.sub!, ids.conf!, ids.pricey!]), 409, 'Nicht genug')
    expect(await available(ids.a!)).toBe(500)
    expect((await itemsOf(ids.a!)).length).toBe(0)
    // Voraussetzung fehlt noch
    await addToCart(db, ids.a!, ids.req!)
    expect((await cartView(db, ids.a!)).lines.find(l => l.productId === ids.req)!.error).toContain('Voraussetzung')

    await db.delete(s.shopCartItem).where(eq(s.shopCartItem.memberId, ids.a!))
    for (const p of [ids.perm!, ids.sub!, ids.conf!]) await addToCart(db, ids.a!, p)
    cart = await cartView(db, ids.a!)
    expect(cart).toMatchObject({ ok: true, total: 140 })
    await expectError(checkout(db, ids.a!, [ids.perm!]), 409, 'geändert')
    const res = await checkout(db, ids.a!, [ids.perm!, ids.sub!, ids.conf!])
    expect(res).toMatchObject({ total: 140, pending: 1 })
    expect(await creditsSummary(db, ids.a!)).toMatchObject({ balance: 400, held: 40, available: 360 })
    const items = await itemsOf(ids.a!)
    expect(items.map(i => [i.name.replace(`${tag} `, ''), i.status])).toEqual(expect.arrayContaining([['Tarnanzug', 'active'], ['Abo-Visier', 'active'], ['Sondergewehr', 'pending']]))
    const sub = items.find(i => i.type === 'subscription')!
    expect(sub.trial).toBe(true)
    expect(new Date(sub.expiresAt!).getTime() - Date.now()).toBeGreaterThan(6.9 * DAY)
    expect((await db.select().from(s.shopCartItem).where(eq(s.shopCartItem.memberId, ids.a!))).length).toBe(0)

    // Nochmal kaufen geht nicht, Voraussetzung jetzt erfüllt
    await addToCart(db, ids.a!, ids.perm!)
    await addToCart(db, ids.a!, ids.req!)
    cart = await cartView(db, ids.a!)
    expect(cart.lines.find(l => l.productId === ids.perm)!.error).toContain('besitzt')
    expect(cart.lines.find(l => l.productId === ids.req)!.error).toBeNull()
    await db.delete(s.shopCartItem).where(eq(s.shopCartItem.memberId, ids.a!))

    // Einzelstück: nur einer bekommt es
    await addToCart(db, ids.b!, ids.rare!)
    await checkout(db, ids.b!, [ids.rare!])
    await addToCart(db, ids.a!, ids.rare!)
    expect((await cartView(db, ids.a!)).lines[0]!.error).toBe('Ausverkauft.')
    await db.delete(s.shopCartItem).where(eq(s.shopCartItem.memberId, ids.a!))
  })

  it('Bestätigen bucht die Vormerkung ab; Ablehnen und Fristablauf geben sie frei', async () => {
    const pending = await purchasesAdmin(db, { status: 'open', memberId: ids.a! })
    expect(pending.items.length).toBe(1)
    await confirmItem(db, actor(), pending.items[0]!.id)
    expect(await creditsSummary(db, ids.a!)).toMatchObject({ balance: 360, held: 0 })
    await expectError(confirmItem(db, actor(), pending.items[0]!.id), 409)

    // B kauft zweimal mit Bestätigung: einmal abgelehnt, einmal läuft die Frist ab
    await addToCart(db, ids.b!, ids.conf!)
    await checkout(db, ids.b!, [ids.conf!])
    const first = (await itemsOf(ids.b!)).find(i => i.status === 'pending')!
    await expectError(rejectItem(db, actor(), first.id, ''), 400)
    await rejectItem(db, actor(), first.id, 'Passt nicht zur Rolle.')
    expect(await creditsSummary(db, ids.b!)).toMatchObject({ held: 0 })
    await addToCart(db, ids.b!, ids.conf!)
    await checkout(db, ids.b!, [ids.conf!])
    const second = (await itemsOf(ids.b!)).find(i => i.status === 'pending')!
    const tick = await runShopTick(db, new Date(Date.now() + 3 * DAY), { memberIds: [ids.b!] })
    expect(tick.autoRejected).toBe(1)
    expect((await itemsOf(ids.b!)).find(i => i.id === second.id)!.status).toBe('rejected')
    expect(await creditsSummary(db, ids.b!)).toMatchObject({ held: 0, balance: 480 })
  })

  it('Rückgabe binnen der Frist mit Erstattung laut Produkt, danach nicht mehr', async () => {
    const perm = (await itemsOf(ids.a!)).find(i => i.name === `${tag} Tarnanzug`)!
    expect(perm.returnRefund).toBe(50)
    const before = await available(ids.a!)
    await expect(returnItem(db, ids.a!, perm.id)).resolves.toEqual({ refund: 50 })
    expect(await available(ids.a!)).toBe(before + 50)
    expect((await itemsOf(ids.a!)).find(i => i.id === perm.id)!.status).toBe('returned')
    await expectError(returnItem(db, ids.a!, perm.id), 409)
    await expectError(returnItem(db, ids.b!, perm.id), 403)
  })

  it('Abo: automatisch verlängern, ohne Credits pausieren, von selbst fortsetzen, ohne Verlängerung ablaufen', async () => {
    let sub = (await itemsOf(ids.a!)).find(i => i.type === 'subscription')!
    const end1 = new Date(sub.expiresAt!)
    let tick = await runShopTick(db, new Date(end1.getTime() - DAY), { memberIds: [ids.a!] })
    expect(tick.notices).toBe(1)
    const before = (await creditsSummary(db, ids.a!)).balance
    tick = await runShopTick(db, new Date(end1.getTime() + 60_000), { memberIds: [ids.a!] })
    expect(tick.renewed).toBe(1)
    sub = (await itemsOf(ids.a!)).find(i => i.id === sub.id)!
    expect(new Date(sub.expiresAt!).getTime()).toBe(end1.getTime() + 30 * DAY)
    expect((await creditsSummary(db, ids.a!)).balance).toBe(before - 30)

    // Kein Geld mehr: pausiert
    await book(db, { memberId: ids.a!, amount: -((await creditsSummary(db, ids.a!)).balance), source: 'manual', note: 'leer' })
    const end2 = new Date(sub.expiresAt!)
    tick = await runShopTick(db, new Date(end2.getTime() + 60_000), { memberIds: [ids.a!] })
    expect(tick.paused).toBe(1)
    await expectError(renewItem(db, ids.a!, sub.id), 409, 'Nicht genug')
    // Wieder Geld: läuft von selbst weiter
    await book(db, { memberId: ids.a!, amount: 100, source: 'manual', note: 'nachgelegt' })
    tick = await runShopTick(db, new Date(end2.getTime() + 120_000), { memberIds: [ids.a!] })
    expect(tick.resumed).toBe(1)
    expect((await creditsSummary(db, ids.a!)).balance).toBe(70)
    // Von Hand verlängern, dann Verlängerung aus: läuft ab
    await renewItem(db, ids.a!, sub.id)
    expect((await creditsSummary(db, ids.a!)).balance).toBe(40)
    await setAutoRenew(db, ids.a!, sub.id, false)
    sub = (await itemsOf(ids.a!)).find(i => i.id === sub.id)!
    tick = await runShopTick(db, new Date(new Date(sub.expiresAt!).getTime() + 60_000), { memberIds: [ids.a!] })
    expect(tick.expired).toBe(1)
    expect((await itemsOf(ids.a!)).find(i => i.id === sub.id)!.status).toBe('expired')
  })

  it('Abgleich: aktive Items je Klassenname in die Spieler-Items, Beendetes wieder heraus', async () => {
    const now = new Date()
    const plan = await planShopArma(db, now, [ids.a!, ids.b!])
    // A: Sondergewehr (Tarnanzug zurückgegeben, Abo abgelaufen); B: Einzelstück
    expect(plan.insert.map(w => w.className).sort()).toEqual([`${tag}_gewehr`, `${tag}_rar`])
    expect(await runShopArma(db, null, now, { pool, settings: arsenal, scope: [ids.a!, ids.b!] })).toMatchObject({ inserted: 2, removed: 0 })
    const [rows] = await pool.query(`SELECT Klassenname, Herkunft, Portal_Ref, Alle FROM ${players} ORDER BY Klassenname`) as unknown as [{ Klassenname: string, Herkunft: string, Portal_Ref: string, Alle: number }[]]
    expect(rows.map(r => [r.Klassenname, r.Herkunft, r.Alle])).toEqual([[`${tag}_gewehr`, 'Shop', 1], [`${tag}_rar`, 'Shop', 1]])
    expect(await runShopArma(db, null, now, { pool, settings: arsenal, scope: [ids.a!, ids.b!] })).toMatchObject({ inserted: 0, updated: 0, removed: 0 })

    // Erstatten (Recht) und ganz entfernen (Superuser): Zeilen verschwinden
    const gun = (await itemsOf(ids.a!)).find(i => i.name === `${tag} Sondergewehr`)!
    await expectError(refundItem(db, actor(), gun.id, { amount: 999, reason: 'zu viel' }), 400)
    await refundItem(db, actor(), gun.id, { amount: 40, reason: 'Fehlkauf' })
    const rare = (await itemsOf(ids.b!)).find(i => i.name === `${tag} Einzelstück`)!
    await removeItem(db, actor(), rare.id, { amount: 0, reason: 'Regelverstoß' })
    expect(await runShopArma(db, null, now, { pool, settings: arsenal, scope: [ids.a!, ids.b!] })).toMatchObject({ removed: 2 })
    const [left] = await pool.query(`SELECT COUNT(*) AS n FROM ${players}`) as unknown as [{ n: number }[]]
    expect(Number(left[0]!.n)).toBe(0)
  })

  it('Produkt ändern: gekaufte Items und ihre Arma-Zeilen ziehen nach, Preis nicht (WUN-34)', async () => {
    const now = new Date()
    const scope = [ids.a!, ids.b!]
    const sync = () => runShopArma(db, null, now, { pool, settings: arsenal, scope })
    const base = { name: `${tag} Funkgerät`, price: 5, classNames: [`${tag}_funk_a`, `${tag}_funk_b`] }
    const pid = (await saveProduct(db, actor(), null, draft(base))).id
    await addToCart(db, ids.a!, pid)
    await checkout(db, ids.a!, [pid])
    const [item] = await db.select().from(s.shopPurchaseItem).where(eq(s.shopPurchaseItem.productId, pid))
    expect(await sync()).toMatchObject({ inserted: 2, removed: 0 })

    // Nur der Preis: nichts zieht nach, nichts wird neu geschrieben
    expect((await saveProduct(db, actor(), pid, draft({ ...base, price: 6 }))).followed).toBe(0)
    expect(await sync()).toMatchObject({ inserted: 0, updated: 0, removed: 0 })

    // Name, Klassennamen (b raus, c dazu), Waffenklassen und „immer erlaubt“
    const after = { ...base, name: `${tag} Funkgerät II`, price: 7, classNames: [`${tag}_funk_a`, `${tag}_funk_c`], scope: 'nur' as const, scopeClasses: ['DMR', 'MG'], alwaysAllowed: true }
    expect((await saveProduct(db, actor(), pid, draft(after))).followed).toBe(1)
    const [changed] = await db.select().from(s.shopPurchaseItem).where(eq(s.shopPurchaseItem.id, item!.id))
    expect(changed).toMatchObject({ name: after.name, classNames: after.classNames, scope: 'nur', scopeClasses: 'DMR,MG', alwaysAllowed: true, price: 5 })
    expect(await sync()).toMatchObject({ inserted: 2, removed: 1 })
    const [rows] = await pool.query(`SELECT Klassenname, Bezeichnung, Alle, Nur_Waffenklassen, Immer_erlaubt FROM ${players} WHERE Portal_Ref = ? ORDER BY Klassenname`, [`shop:${item!.id}`]) as unknown as [{ Klassenname: string, Bezeichnung: string, Alle: number, Nur_Waffenklassen: string | null, Immer_erlaubt: number }[]]
    expect(rows.map(r => [r.Klassenname, r.Bezeichnung, r.Alle, r.Nur_Waffenklassen, r.Immer_erlaubt])).toEqual([
      [`${tag}_funk_a`, after.name, 0, 'DMR,MG', 1],
      [`${tag}_funk_c`, after.name, 0, 'DMR,MG', 1],
    ])
    expect((await purchaseLog(db, { memberId: ids.a! })).rows.some(r => r.action === 'product.modified')).toBe(true)

    // Beendete Items behalten den Stand des Kaufs
    await removeItem(db, actor(), item!.id, { amount: 0, reason: 'Test' })
    expect(await sync()).toMatchObject({ removed: 2 })
    expect((await saveProduct(db, actor(), pid, draft({ ...after, classNames: [`${tag}_funk_d`] }))).followed).toBe(0)
    const [ended] = await db.select({ classNames: s.shopPurchaseItem.classNames }).from(s.shopPurchaseItem).where(eq(s.shopPurchaseItem.id, item!.id))
    expect(ended!.classNames).toEqual(after.classNames)
  })

  it('Abo mit mehreren Laufzeiten: Wahl im Warenkorb, Kauf und Verlängerung in derselben Laufzeit (WUN-35)', async () => {
    const now = new Date()
    const pid = (await saveProduct(db, actor(), null, draft({
      name: `${tag} Funkabo`, type: 'subscription', price: 180, periodDays: 180, classNames: [`${tag}_funkabo`],
      periodOptions: [{ days: 365, pct: -20 }, { days: 30, pct: 25 }],
    }))).id
    const shown = (await shopView(db, ids.a!)).products.find(p => p.id === pid)!
    expect(shown.terms.map(t => [t.days, t.price, t.main])).toEqual([[30, 38, false], [180, 180, true], [365, 292, false]])
    await expectError(addToCart(db, ids.a!, pid, now, 45), 400, 'Laufzeit')
    await addToCart(db, ids.a!, pid, now, 30)
    let cart = await cartView(db, ids.a!, now)
    expect(cart.lines.find(l => l.productId === pid)).toMatchObject({ price: 38, listPrice: 38, periodDays: 30 })
    // Laufzeit im Warenkorb wechseln: dieselbe Zeile, neuer Preis
    cart = await addToCart(db, ids.a!, pid, now, 365)
    expect(cart.lines.filter(l => l.productId === pid)).toHaveLength(1)
    expect(cart.lines.find(l => l.productId === pid)).toMatchObject({ price: 292, periodDays: 365 })
    await book(db, { memberId: ids.a!, amount: 700, source: 'manual', note: 'Aufladung Laufzeiten' })
    const before = await available(ids.a!)
    await checkout(db, ids.a!, cart.lines.map(l => l.productId), now)
    expect(await available(ids.a!)).toBe(before - 292)
    const [item] = await db.select().from(s.shopPurchaseItem).where(eq(s.shopPurchaseItem.productId, pid))
    expect(item).toMatchObject({ price: 292, listPrice: 292, periodDays: 365 })
    expect(Math.round((item!.expiresAt!.getTime() - now.getTime()) / DAY)).toBe(365)
    // Bibliothek und Verlängerung bleiben bei 365 Tagen zum Preis der Laufzeit
    const lib = (await itemsOf(ids.a!)).find(i => i.id === item!.id)!
    expect(lib).toMatchObject({ periodDays: 365, renewPrice: 292 })
    await renewItem(db, ids.a!, item!.id, now)
    expect(await available(ids.a!)).toBe(before - 584)
    const [renewed] = await db.select({ expiresAt: s.shopPurchaseItem.expiresAt }).from(s.shopPurchaseItem).where(eq(s.shopPurchaseItem.id, item!.id))
    expect(Math.round((renewed!.expiresAt!.getTime() - now.getTime()) / DAY)).toBe(730)
    await removeItem(db, actor(), item!.id, { amount: 0, reason: 'Test' })
  })

  it('Deaktivieren: behalten oder verlieren mit Erstattung nach Besitzdauer; Protokoll hält alles fest', async () => {
    await addToCart(db, ids.b!, ids.perm!)
    await checkout(db, ids.b!, [ids.perm!])
    const before = await available(ids.b!)
    await setProductStatus(db, actor(), ids.perm!, { active: false, keep: true })
    expect((await itemsOf(ids.b!)).find(i => i.name === `${tag} Tarnanzug` && i.status === 'active')).toBeTruthy()
    expect((await shopView(db, ids.b!)).products.some(p => p.id === ids.perm)).toBe(false)
    const res = await setProductStatus(db, actor(), ids.perm!, { active: false, keep: false })
    expect(res).toEqual({ ended: 1, refunded: 100 })
    expect(await available(ids.b!)).toBe(before + 100)
    const log = await purchaseLog(db, { memberId: ids.b! })
    expect(log.rows.map(r => r.action)).toEqual(expect.arrayContaining(['bought', 'ordered', 'rejected', 'rejected.auto', 'removed', 'unavailable']))
  })
})

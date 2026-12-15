import { crc32, deflateSync } from 'node:zlib'
import { expect, type Page, test } from '@playwright/test'
import { eq, inArray, like, schema as s } from '@eudef/db'
import type { ProductDraft } from '@eudef/domain'
import { login, openNav, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Punkteshop Paket 2, Credits: Adminpanel › Shop › Credits (Hauptschalter, Regeln speichern, Jetzt abrechnen, manuelle
 * Buchung, Meilenstein-Regel, Statistik), Kontostand oben neben der Glocke, Kontoauszug und Meilensteine unter Meine
 * Bibliothek. Ein Mitglied ohne Schalter sieht
 * nichts und kommt nicht an die Schnittstellen. Hauptschalter und Feature-Schalter gelten für alle, darum nur im
 * Desktop-Projekt und am Ende wieder aus. Die Abrechnung von Einsätzen prüft tests/unit/credits.integration.test.ts.
 */

const SHOTS = process.env.CREDITS_SHOTS_DIR
const RULE = 'E2E-Regel'
const SHOP = 'E2E-Shop'
const ASK = 'E2E-Anfrage'
const PROMO = 'E2E-Rabatt'
const COUPON = 'E2EWINTER'
const MARKET = 'E2E-Markt'
const REG = 'E2E-Regler'
/** datetime-local in Berliner Zeit */
const berlinInput = (d: Date) => d.toLocaleString('sv-SE', { timeZone: 'Europe/Berlin' }).replace(' ', 'T').slice(0, 16)

/** Erfundenes Produktbild: PNG mit Farbverlauf in Oliv (16:9) */
function testPng(w = 320, h = 180): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(w, 0)
  head.writeUInt32BE(h, 4)
  head[8] = 8
  head[9] = 2
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3
      raw[o] = 60 + Math.round((x / w) * 60)
      raw[o + 1] = 75 + Math.round((y / h) * 50)
      raw[o + 2] = 40
    }
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
const DB_URL = (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!
const toast = (page: Page, text: string | RegExp) => page.locator('[data-slot="title"]').filter({ hasText: text })
const desktop = (name: string) => name !== 'mobile'

async function withDb<T>(fn: (db: ReturnType<typeof openDb>['db']) => Promise<T>): Promise<T> {
  const { db, pool } = openDb(DB_URL)
  try {
    return await fn(db)
  }
  finally {
    await pool.end()
  }
}

test.describe('Credits', () => {
  // Beide Tests ändern die gemeinsamen Einstellungen credits/shop und die Feature-Schalter: nacheinander
  test.describe.configure({ mode: 'serial' })

  test('Superuser schaltet Credits ein, bucht von Hand und sieht Kontostand und Kontoauszug', async ({ page }, info) => {
    test.skip(!desktop(info.project.name), 'gemeinsame Einstellung, nur im Desktop-Projekt')
    const me = await reset('banker', info)
    const saver = await reset('saver', info)
    const rankId = await withDb(async (db) => {
      await db.delete(s.setting).where(eq(s.setting.key, 'credits'))
      await db.delete(s.creditRule).where(like(s.creditRule.name, `${RULE}%`))
      await db.delete(s.creditEntry).where(inArray(s.creditEntry.memberId, [me.memberId!, saver.memberId!]))
      await db.delete(s.creditBalance).where(inArray(s.creditBalance.memberId, [me.memberId!, saver.memberId!]))
      return (await db.select({ rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, me.memberId!)))[0]!.rankId!
    })
    try {
      await login(page, 'banker', info)
      expect((await page.request.post('/api/dev/flags', { data: { op: 'stage', key: 'shop.credits', stage: 'su' } })).status()).toBe(200)

      await page.goto('/portal/admin/credits')
      await expect(page.getByTestId('credits-state')).toHaveText('Aus')
      await expect(page.getByTestId('credits-run')).toBeDisabled()
      await page.getByTestId('credits-min-rank').selectOption(String(rankId))
      await page.getByTestId('credits-rate-main_event').fill('12')
      await page.getByTestId('credits-fee-main_event').fill('5')
      await page.getByTestId('credits-save').click()
      await expect(toast(page, 'Gespeichert.')).toBeVisible()
      await page.getByTestId('credits-toggle').click()
      await expect(toast(page, 'Credits sind an.')).toBeVisible()
      await expect(page.getByTestId('credits-state')).toHaveText('An')
      await page.getByTestId('credits-run').click()
      await expect(page.getByTestId('credits-run-result')).toContainText('Konten eröffnet')
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/credits-regeln.png`, fullPage: true })

      // Gespeichert und neu geladen
      await page.reload()
      await expect(page.getByTestId('credits-rate-main_event')).toHaveValue('12')
      // Ungültiges globales Event lehnt der Server ab
      const bad = await page.request.patch('/api/admin/credits/settings', { data: { config: { ...(await (await page.request.get('/api/admin/credits')).json()).settings.config, events: [{ id: 'x', title: 'Falsch', from: '2026-12-10', to: '2026-12-01', factor: 200, types: [] }] } } })
      expect(bad.status()).toBe(400)

      // Manuelle Buchung an sich selbst
      await page.getByTestId('credits-tab-konten').click()
      await page.getByTestId('credits-manual-member').selectOption(String(me.memberId))
      await page.getByTestId('credits-manual-amount').fill('50')
      await page.getByTestId('credits-manual-reason').fill('Startguthaben Test')
      await page.getByTestId('credits-manual-book').click()
      await expect(toast(page, 'Gebucht.')).toBeVisible()
      const row = page.getByTestId('credits-account').filter({ hasText: me.callsign })
      await expect(row).toContainText('50')
      await row.getByTestId('credits-account-open').click()
      await expect(page.getByTestId('credits-entry').first()).toContainText('Startguthaben Test')
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/credits-konten.png`, fullPage: true })

      // Kopfleiste → Kontoauszug
      await page.goto('/portal')
      await expect(page.getByTestId('credits-balance-value')).toHaveText('50')
      // Handy: Kontostand steht im Schnellzugriff oben in der Navigation
      await openNav(page)
      await page.getByTestId('credits-balance').click()
      await expect(page).toHaveURL(/\/portal\/bibliothek\?reiter=konto/)
      await expect(page.getByTestId('credits-available')).toContainText('50')
      await expect(page.getByTestId('credits-entry').first()).toContainText('+50')
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/credits-kontoauszug.png`, fullPage: true })

      // Meilenstein-Regel anlegen, im eigenen Konto mit Fortschritt sehen; Statistik
      await page.goto('/portal/admin/credits?reiter=meilensteine')
      await expect(page.getByTestId('credits-ms-empty')).toBeVisible()
      await page.getByTestId('credits-ms-new').click()
      await page.getByTestId('credits-ms-name').fill(`${RULE} Treue`)
      await page.getByTestId('credits-ms-amount').fill('30')
      await page.getByTestId('credits-ms-kind-0').selectOption('ops_total')
      await page.getByTestId('credits-ms-value-0').fill('5')
      await page.getByTestId('credits-ms-add-cond').click()
      await page.getByTestId('credits-ms-kind-1').selectOption('member_days')
      await page.getByTestId('credits-ms-value-1').fill('365')
      await page.getByTestId('credits-ms-save').click()
      await expect(toast(page, 'Gespeichert.')).toBeVisible()
      const rule = page.getByTestId('credits-ms-rule').filter({ hasText: `${RULE} Treue` })
      await expect(rule).toContainText('Alle 5 Teilnahmen und 365 Tage Mitglied: 30 Credits')
      // Geänderte Bedingung → Hinweis auf Neustart
      await rule.getByTestId('credits-ms-edit').click()
      await page.getByTestId('credits-ms-value-0').fill('10')
      await expect(page.getByText('Regel beginnt neu')).toBeVisible()
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/credits-meilensteine.png`, fullPage: true })
      await page.getByTestId('credits-ms-save').click()
      await expect(rule).toContainText('Alle 10 Teilnahmen')
      // Leere Regel lehnt der Server ab
      expect((await page.request.post('/api/admin/credits/rules', { data: { name: 'Leer', amount: 5, repeat: false, active: true, conditions: [] } })).status()).toBe(400)

      await page.getByTestId('credits-tab-statistik').click()
      await expect(page.getByTestId('credits-stats-total')).toBeVisible()
      // Die Statistik zählt alle Konten der Datenbank (auch aus anderen Läufen): nur das Vorzeichen prüfen
      await expect(page.getByTestId('credits-stats-source').filter({ hasText: 'Manuell' })).toContainText(/\+\d/)
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/credits-statistik.png`, fullPage: true })

      await page.goto('/portal/bibliothek?reiter=meilensteine')
      const mine = page.getByTestId('my-milestone').filter({ hasText: `${RULE} Treue` })
      await expect(mine).toContainText('Bis zur nächsten Stufe')
      await expect(mine).toContainText('Teilnahmen gesamt')
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/credits-meine-meilensteine.png`, fullPage: true })

      // Mitglied ohne Schalter: kein Kontostand, keine Schnittstellen
      await page.context().clearCookies()
      await login(page, 'saver', info)
      await page.goto('/portal')
      await expect(page.getByTestId('notification-bell')).toBeVisible()
      await expect(page.getByTestId('credits-balance')).toHaveCount(0)
      expect((await page.request.get('/api/credits/summary')).status()).toBe(404)
      expect((await page.request.get('/api/admin/credits')).status()).toBe(403)
      expect((await page.request.post('/api/admin/credits/manual', { data: { memberId: saver.memberId, amount: 5, reason: 'Selbst' } })).status()).toBe(403)
      expect((await page.request.get('/api/admin/credits/rules')).status()).toBe(403)
      expect((await page.request.get('/api/admin/credits/stats')).status()).toBe(403)
      expect((await page.request.get('/api/credits/milestones')).status()).toBe(404)
      await page.goto('/portal/bibliothek')
      await expect(page.getByTestId('library-off')).toBeVisible()
    }
    finally {
      await withDb(async (db) => {
        await db.delete(s.setting).where(eq(s.setting.key, 'credits'))
        await db.delete(s.featureFlag).where(eq(s.featureFlag.key, 'shop.credits'))
        await db.delete(s.creditRule).where(like(s.creditRule.name, `${RULE}%`))
      })
    }
  })

  test('Shop: Superuser legt Produkte an, Mitglied kauft, Bibliothek, Bestätigung und Protokoll', async ({ page }, info) => {
    test.skip(!desktop(info.project.name), 'gemeinsame Einstellung, nur im Desktop-Projekt')
    const keeper = await reset('shopkeeper', info)
    const shopper = await reset('shopper', info)
    const rankId = await withDb(async (db) => {
      await db.delete(s.setting).where(inArray(s.setting.key, ['credits', 'shop']))
      await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${SHOP}%`))
      return (await db.select({ rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, shopper.memberId!)))[0]!.rankId!
    })
    const SHOTS_SHOP = process.env.SHOP_SHOTS_DIR
    try {
      await login(page, 'shopkeeper', info)
      for (const key of ['shop.credits', 'shop.catalog']) expect((await page.request.post('/api/dev/flags', { data: { op: 'stage', key, stage: 'test' } })).status()).toBe(200)
      expect((await page.request.post('/api/dev/flags', { data: { op: 'tester-add', memberId: shopper.memberId } })).status()).toBe(200)
      expect((await page.request.patch('/api/admin/credits/settings', { data: { enabled: true, minRankId: rankId } })).status()).toBe(200)
      expect((await page.request.post('/api/admin/credits/run')).status()).toBe(200)
      expect((await page.request.post('/api/admin/credits/manual', { data: { memberId: shopper.memberId, amount: 300, reason: 'Startguthaben Test' } })).status()).toBe(200)

      // Einstellungen: ohne Steam kaufen (die Attrappe hat keine Arma-DB), Shop ab dem Rang der Testperson
      await page.goto('/portal/admin/produkte?reiter=einstellungen')
      // Shop ab dem Rang der Testperson (andere Tests legen evtl. einen „Jäger“ an)
      await page.getByTestId('shop-setting-rank').selectOption(String(rankId))
      await page.getByTestId('catalog-settings').getByText('Kaufen nur mit verknüpftem Steam-Konto').click()
      await page.getByTestId('shop-settings-save').click()
      await expect(toast(page, 'Einstellungen gespeichert.')).toBeVisible()

      // Produkt im Formular anlegen
      await page.getByTestId('catalog-tab-produkte').click()
      await page.getByTestId('catalog-new').click()
      await page.getByTestId('product-name').fill(`${SHOP} Tarnmuster`)
      await page.getByTestId('product-description').fill('Ein erfundenes Tarnmuster für den Test.')
      await page.getByTestId('product-class-input').fill('e2e_camo_01')
      await page.getByTestId('product-class-add').click()
      await expect(page.getByTestId('product-class')).toHaveText(/e2e_camo_01/)
      await page.getByTestId('product-price').fill('120')
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/shop-produkt-formular.png`, fullPage: true })
      await page.getByTestId('product-save').click()
      await expect(toast(page, /^Gespeichert\.$/)).toBeVisible()
      // Bild direkt danach im offenen Formular
      await page.getByTestId('product-image-file').setInputFiles({ name: 'tarnmuster.png', mimeType: 'image/png', buffer: testPng() })
      await expect(toast(page, 'Bild gespeichert.')).toBeVisible()
      await expect(page.getByTestId('product-image')).toBeVisible()
      // Kein Bild: Text statt PNG
      const fake = await page.request.get('/api/admin/shop/products')
      const camo = ((await fake.json()) as { products: { id: number, draft: { name: string } }[] }).products.find(p => p.draft.name === `${SHOP} Tarnmuster`)!
      expect((await page.request.post(`/api/admin/shop/products/${camo.id}/image`, { data: { data: Buffer.from('kein Bild').toString('base64') } })).status()).toBe(400)
      // Zweites Produkt mit Bestätigung über die Schnittstelle
      const special: ProductDraft = {
        name: `${SHOP} Sonderwaffe`, description: 'Nur nach Freigabe.', type: 'permanent', tagIds: [], classNames: ['e2e_rifle_01'], scope: 'nur',
        scopeClasses: ['DMR'], alwaysAllowed: false, price: 80, minPrice: null, maxPrice: null, limitPerMember: 1, stock: 5, requiresProductId: null,
        requiresMode: 'own', confirm: true, confirmDays: 3, returnable: true, returnDays: 7, refundMode: 'pct', refundValue: 50, periodDays: null,
        trialDays: 0, trialOnce: true, resumeMode: 'auto', availableFrom: null, availableTo: null, hiddenOutside: true,
      }
      expect((await page.request.post('/api/admin/shop/products', { data: special })).status()).toBe(200)
      // Ungültiges Produkt lehnt der Server ab
      expect((await page.request.post('/api/admin/shop/products', { data: { ...special, name: `${SHOP} Kaputt`, classNames: ['mit leerzeichen'] } })).status()).toBe(400)
      await page.reload()
      await expect(page.getByTestId('catalog-product').filter({ hasText: SHOP })).toHaveCount(2)
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/shop-katalog.png`, fullPage: true })

      // Mitglied kauft beides (alles oder nichts)
      await page.context().clearCookies()
      await login(page, 'shopper', info)
      await page.goto('/portal/shop')
      await page.getByTestId('shop-search').fill(SHOP)
      const cards = page.getByTestId('shop-product')
      await expect(cards).toHaveCount(2)
      await expect(cards.filter({ hasText: 'Tarnmuster' }).getByTestId('shop-product-image')).toBeVisible()
      for (const name of ['Tarnmuster', 'Sonderwaffe']) {
        await cards.filter({ hasText: name }).getByTestId('shop-add').click()
        await expect(page.getByTestId('shop-cart-line').filter({ hasText: name })).toBeVisible()
      }
      await expect(page.getByTestId('shop-cart-total')).toContainText('200')
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/shop-warenkorb.png`, fullPage: true })
      await page.getByTestId('shop-buy').click()
      await expect(page.getByTestId('shop-buy')).toContainText('Jetzt für 200')
      await page.getByTestId('shop-buy').click()
      await expect(toast(page, 'Gekauft.')).toBeVisible()
      // Schon im Besitz: kein zweiter Kauf über die Schnittstelle
      const camoId = (await (await page.request.get('/api/shop')).json() as { products: { id: number, name: string }[] }).products.find(p => p.name.endsWith('Tarnmuster'))!.id
      expect((await page.request.post('/api/shop/cart', { data: { productId: camoId } })).status()).toBe(200)
      expect((await page.request.post('/api/shop/checkout', { data: { productIds: [camoId] } })).ok()).toBe(false)
      expect((await page.request.delete(`/api/shop/cart/${camoId}`)).status()).toBe(200)

      await page.goto('/portal/bibliothek?reiter=items')
      const items = page.getByTestId('library-item')
      await expect(items.filter({ hasText: 'Tarnmuster' }).getByTestId('library-item-status')).toHaveText(/Aktiv/i)
      await expect(items.filter({ hasText: 'Sonderwaffe' }).getByTestId('library-item-status')).toHaveText(/Wartet auf Bestätigung/i)
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/shop-bibliothek.png`, fullPage: true })
      // 120 abgebucht, 80 vorgemerkt
      await page.goto('/portal/bibliothek?reiter=konto')
      await expect(page.getByTestId('credits-available')).toContainText('100')
      // Keine Verwaltung für Mitglieder
      expect((await page.request.get('/api/admin/shop/products')).status()).toBe(403)
      expect((await page.request.get('/api/admin/shop/purchases')).status()).toBe(403)

      // Superuser bestätigt, Protokoll
      await page.context().clearCookies()
      await login(page, 'shopkeeper', info)
      await page.goto('/portal/admin/kaeufe')
      const row = page.getByTestId('purchase-row').filter({ hasText: `${SHOP} Sonderwaffe` })
      await expect(row).toContainText(shopper.callsign)
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/shop-kaeufe-offen.png`, fullPage: true })
      await row.getByTestId('purchase-confirm').click()
      await expect(toast(page, 'Bestätigt.')).toBeVisible()
      await expect(row).toHaveCount(0)
      await page.getByTestId('purchases-tab-protokoll').click()
      await expect(page.getByTestId('purchases-log-row').filter({ hasText: 'Bestätigt' }).first()).toContainText(keeper.callsign)
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/shop-protokoll.png`, fullPage: true })
      await page.getByTestId('purchases-tab-bibliothek').click()
      await page.getByTestId('purchases-library-member').selectOption(String(shopper.memberId))
      await expect(page.getByTestId('library-item')).toHaveCount(2)
      await expect(page.getByTestId('library-admin-refund').first()).toBeVisible()
    }
    finally {
      await withDb(async (db) => {
        await db.delete(s.setting).where(inArray(s.setting.key, ['credits', 'shop']))
        await db.delete(s.featureFlag).where(inArray(s.featureFlag.key, ['shop.credits', 'shop.catalog']))
        await db.delete(s.featureTester).where(eq(s.featureTester.memberId, shopper.memberId!))
        await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${SHOP}%`))
        // Die Statistik im ersten Test zählt alle Buchungen: eigene wieder weg
        await db.delete(s.shopPurchase).where(inArray(s.shopPurchase.memberId, [keeper.memberId!, shopper.memberId!]))
        await db.delete(s.creditEntry).where(inArray(s.creditEntry.memberId, [keeper.memberId!, shopper.memberId!]))
        await db.delete(s.creditBalance).where(inArray(s.creditBalance.memberId, [keeper.memberId!, shopper.memberId!]))
      })
    }
  })

  test('Anfragen: individuelles Item prüfen und Dienstleistung verhandeln', async ({ page }, info) => {
    test.skip(!desktop(info.project.name), 'gemeinsame Einstellung, nur im Desktop-Projekt')
    const keeper = await reset('shopkeeper', info)
    const shopper = await reset('shopper', info)
    const rankId = await withDb(async (db) => {
      await db.delete(s.setting).where(inArray(s.setting.key, ['credits', 'shop']))
      await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${ASK}%`))
      return (await db.select({ rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, shopper.memberId!)))[0]!.rankId!
    })
    const SHOTS_SHOP = process.env.SHOP_SHOTS_DIR
    const flags = ['shop.credits', 'shop.catalog', 'shop.requests']
    try {
      await login(page, 'shopkeeper', info)
      for (const key of flags) expect((await page.request.post('/api/dev/flags', { data: { op: 'stage', key, stage: 'test' } })).status()).toBe(200)
      expect((await page.request.post('/api/dev/flags', { data: { op: 'tester-add', memberId: shopper.memberId } })).status()).toBe(200)
      expect((await page.request.patch('/api/admin/credits/settings', { data: { enabled: true, minRankId: rankId } })).status()).toBe(200)
      expect((await page.request.post('/api/admin/credits/run')).status()).toBe(200)
      expect((await page.request.post('/api/admin/credits/manual', { data: { memberId: shopper.memberId, amount: 400, reason: 'Startguthaben Test' } })).status()).toBe(200)
      expect((await page.request.patch('/api/admin/shop/settings', { data: { minRankId: rankId, requireSteam: false } })).status()).toBe(200)

      // Individuelles Item über die Schnittstelle (Festpreis 150, Ablehnungsgebühr 20)
      const custom: ProductDraft = {
        name: `${ASK} Eigene Waffe`, description: 'Wünsch dir eine Waffe aus dem Modset.', type: 'custom', tagIds: [], classNames: [], scope: 'alle',
        scopeClasses: [], alwaysAllowed: false, price: 150, minPrice: null, maxPrice: null, limitPerMember: null, stock: null, requiresProductId: null,
        requiresMode: 'own', confirm: false, confirmDays: 3, returnable: false, returnDays: 7, refundMode: 'pct', refundValue: 100, periodDays: null,
        trialDays: 0, trialOnce: true, resumeMode: 'auto', availableFrom: null, availableTo: null, hiddenOutside: true,
        terms: { rejectionFee: 20, requestFee: 0, planningRefundPct: 50, maxRounds: null, deadlineDays: null, providerId: null, prioHigh: { mode: 'pct', value: 0 }, prioLow: { mode: 'pct', value: 0 }, linkItem: true },
      }
      expect((await page.request.post('/api/admin/shop/products', { data: custom })).status()).toBe(200)
      // Dienstleistung im Formular: Richtpreis 200, Anfragegebühr 10, Priorität hoch +50 %
      await page.goto('/portal/admin/produkte')
      await page.getByTestId('catalog-new').click()
      await page.getByTestId('product-name').fill(`${ASK} Missionsbau`)
      await page.getByTestId('product-type').selectOption('service')
      await page.getByTestId('product-description').fill('Eine Mission nach deinen Wünschen.')
      await page.getByTestId('product-price').fill('200')
      await expect(page.getByTestId('product-terms')).toBeVisible()
      await page.getByTestId('product-request-fee').fill('10')
      await page.getByTestId('product-prio-high').fill('50')
      if (SHOTS_SHOP) await page.getByTestId('product-terms').screenshot({ path: `${SHOTS_SHOP}/anfrage-produkt-bedingungen.png` })
      await page.getByTestId('product-save').click()
      await expect(toast(page, /^Gespeichert\.$/)).toBeVisible()

      // Mitglied fragt beides an
      await page.context().clearCookies()
      await login(page, 'shopper', info)
      await page.goto('/portal/shop')
      await page.getByTestId('shop-search').fill(ASK)
      const cards = page.getByTestId('shop-product')
      await expect(cards).toHaveCount(2)
      await cards.filter({ hasText: 'Eigene Waffe' }).getByTestId('shop-request').click()
      const form = page.getByTestId('shop-request-form')
      await form.getByTestId('shop-request-title').fill('Testgewehr Mk2')
      await form.getByTestId('shop-request-class').fill('e2e_custom_rifle')
      await form.getByTestId('shop-request-description').fill('Ein erfundenes Gewehr für den Test.')
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/anfrage-individuell-formular.png`, fullPage: true })
      await form.getByTestId('shop-request-submit').click()
      await expect(page).toHaveURL(/reiter=anfragen&anfrage=\d+/)
      await expect(page.getByTestId('request-thread')).toBeVisible()
      await expect(page.getByTestId('request-status')).toHaveText('In Prüfung')

      await page.goto('/portal/shop')
      await page.getByTestId('shop-search').fill(ASK)
      await cards.filter({ hasText: 'Missionsbau' }).getByTestId('shop-request').click()
      await form.getByTestId('shop-request-title').fill('Kampagnenauftakt')
      await form.getByTestId('shop-request-description').fill('Eine Nachtmission mit zwei Trupps und Funkplan.')
      await form.getByTestId('shop-request-priority').selectOption('high')
      await expect(form.getByTestId('shop-request-submit')).toContainText('10')
      await form.getByTestId('shop-request-submit').click()
      await expect(page.getByTestId('request-status')).toHaveText('Angefragt')
      // 150 vorgemerkt, 10 Anfragegebühr abgebucht
      expect(((await (await page.request.get('/api/credits/summary')).json()) as { available: number }).available).toBe(240)

      // Prüfer schlägt eine Limitierung vor, Mitglied nimmt an
      await page.context().clearCookies()
      await login(page, 'shopkeeper', info)
      await page.goto('/portal/admin/individuell')
      await page.getByTestId('request-row').filter({ hasText: 'Testgewehr Mk2' }).click()
      await expect(page.getByTestId('request-class')).toHaveText('e2e_custom_rifle')
      await page.getByTestId('request-act-limit').click()
      await page.getByTestId('request-pool-DMR').click()
      await page.getByTestId('request-comment').fill('Nur als DMR umsetzbar.')
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/anfrage-individuell-pruefen.png`, fullPage: true })
      await page.getByTestId('request-submit').click()
      await expect(page.getByTestId('request-status')).toHaveText('Limitierung vorgeschlagen')

      // Anbieter macht das erste Angebot
      await page.goto('/portal/admin/dienstleistungen')
      await page.getByTestId('request-row').filter({ hasText: 'Kampagnenauftakt' }).click()
      await page.getByTestId('request-act-take').click()
      await page.getByTestId('request-submit').click()
      await expect(page.getByTestId('request-act-offer')).toBeVisible()
      await page.getByTestId('request-act-offer').click()
      await page.getByTestId('request-price-input').fill('100')
      await page.getByTestId('request-estimate').fill('2 Wochen')
      await page.getByTestId('request-submit').click()
      await expect(page.getByTestId('request-status')).toHaveText('Angebot liegt vor')
      await expect(page.getByTestId('request-offer')).toContainText('150')

      // Mitglied nimmt beides an
      await page.context().clearCookies()
      await login(page, 'shopper', info)
      await page.goto('/portal/bibliothek?reiter=anfragen')
      await page.getByTestId('request-row').filter({ hasText: 'Testgewehr Mk2' }).click()
      await page.getByTestId('request-act-accept').click()
      await page.getByTestId('request-submit').click()
      await expect(page.getByTestId('request-status')).toHaveText('Freigeschaltet')
      await page.getByTestId('request-row').filter({ hasText: 'Kampagnenauftakt' }).click()
      await page.getByTestId('request-act-agree').click()
      await expect(page.getByTestId('request-hint')).toContainText('150')
      await page.getByTestId('request-submit').click()
      await expect(page.getByTestId('request-status')).toHaveText('In Planung')
      // 400 − 150 − 10 − 150
      expect(((await (await page.request.get('/api/credits/summary')).json()) as { balance: number }).balance).toBe(90)
      // Fremde Verwaltung bleibt zu
      expect((await page.request.get('/api/admin/shop/requests?kind=custom')).status()).toBe(403)

      // Anbieter pflegt den Zeitplan und beginnt
      await page.context().clearCookies()
      await login(page, 'shopkeeper', info)
      await page.goto('/portal/admin/dienstleistungen')
      await page.getByTestId('request-row').filter({ hasText: 'Kampagnenauftakt' }).click()
      await page.getByTestId('request-steps-edit').click()
      await page.getByTestId('request-step-title').first().fill('Skizze und Briefing')
      await page.getByTestId('request-step-add').click()
      await page.getByTestId('request-step-title').nth(1).fill('Bau im Editor')
      await page.getByTestId('request-steps-save').click()
      await expect(page.getByTestId('request-step')).toHaveCount(2)
      await page.getByTestId('request-act-start').click()
      await page.getByTestId('request-submit').click()
      await expect(page.getByTestId('request-status')).toHaveText('In Arbeit')
      await expect(page.getByTestId('request-entry')).toHaveCount(6)
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/anfrage-dienstleistung.png`, fullPage: true })

      // Paket 6: Prüfer ändert das freigeschaltete Item (neuer Klassenname, Limitierung DMR und MG)
      await page.goto('/portal/admin/individuell')
      await page.getByTestId('requests-filter-closed').click()
      await page.getByTestId('request-row').filter({ hasText: 'Testgewehr Mk2' }).click()
      await page.getByTestId('request-modify-open').click()
      await page.getByTestId('modify-class').fill('e2e_custom_rifle_mk3')
      await page.getByTestId('modify-pool-MG').click()
      await page.getByTestId('modify-comment').fill('Neue Version im Modset.')
      if (SHOTS_SHOP) await page.getByTestId('request-thread').screenshot({ path: `${SHOTS_SHOP}/anfrage-item-aendern.png` })
      await page.getByTestId('modify-save').click()
      await expect(toast(page, 'Item geändert.')).toBeVisible()
      await expect(page.getByTestId('request-class')).toHaveText('e2e_custom_rifle_mk3')

      // WUN-36: Prüfer deaktiviert das Item (Grund Pflicht), aktiviert es wieder und deaktiviert es erneut
      await expect(page.getByTestId('request-item-state')).toHaveText('Aktiv')
      await page.getByTestId('request-item-disable').click()
      await page.getByTestId('item-state-reason').fill('Modell wird überarbeitet.')
      await page.getByTestId('item-state-save').click()
      await expect(toast(page, 'Item deaktiviert.')).toBeVisible()
      await expect(page.getByTestId('request-item-state')).toHaveText('Deaktiviert')
      await expect(page.getByTestId('request-item-info')).toContainText('Modell wird überarbeitet.')
      await expect(page.getByTestId('request-row').filter({ hasText: 'Testgewehr Mk2' }).getByTestId('request-row-item-state')).toHaveText('Item deaktiviert')
      await page.getByTestId('request-item-enable').click()
      await page.getByTestId('item-state-save').click()
      await expect(page.getByTestId('request-item-state')).toHaveText('Aktiv')
      await page.getByTestId('request-item-disable').click()
      await page.getByTestId('item-state-reason').fill('Modell wird überarbeitet.')
      if (SHOTS_SHOP) await page.getByTestId('request-thread').screenshot({ path: `${SHOTS_SHOP}/anfrage-item-deaktivieren.png` })
      await page.getByTestId('item-state-save').click()
      await expect(page.getByTestId('request-item-state')).toHaveText('Deaktiviert')

      await page.context().clearCookies()
      await login(page, 'shopper', info)
      await page.goto('/portal/bibliothek?reiter=items')
      const rifle = page.getByTestId('library-item').filter({ hasText: 'Testgewehr Mk2' })
      await expect(rifle).toContainText('e2e_custom_rifle_mk3')
      await expect(rifle.getByTestId('library-item-scope')).toContainText('im Arsenal nur in DMR, MG')
      await expect(rifle.getByTestId('library-item-disabled')).toBeVisible()
      await expect(rifle).toContainText('Modell wird überarbeitet.')
      await page.goto('/portal/bibliothek?reiter=anfragen')
      await page.getByTestId('request-row').filter({ hasText: 'Kampagnenauftakt' }).click()
      await expect(page.getByTestId('request-step')).toHaveCount(2)
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/anfrage-bibliothek.png`, fullPage: true })

      // WUN-36: Prüfer löscht das Item endgültig mit Teil-Erstattung (erst nach Bestätigung per Haken)
      await page.context().clearCookies()
      await login(page, 'shopkeeper', info)
      await page.goto('/portal/admin/individuell')
      await page.getByTestId('requests-filter-closed').click()
      await page.getByTestId('request-row').filter({ hasText: 'Testgewehr Mk2' }).click()
      await page.getByTestId('request-item-remove').click()
      await page.getByTestId('item-state-reason').fill('Item fällt aus dem Modset.')
      await page.getByTestId('item-state-refund').fill('10')
      await expect(page.getByTestId('item-state-save')).toBeDisabled()
      await page.getByTestId('item-state-sure').click()
      await page.getByTestId('item-state-save').click()
      await expect(toast(page, 'Item gelöscht.')).toBeVisible()
      await expect(page.getByTestId('request-item-state')).toHaveText('Entfernt')
      await expect(page.getByTestId('request-item-remove')).toHaveCount(0)
      await expect(page.getByTestId('request-row').filter({ hasText: 'Testgewehr Mk2' }).getByTestId('request-row-item-state')).toHaveText('Item gelöscht')
    }
    finally {
      await withDb(async (db) => {
        await db.delete(s.setting).where(inArray(s.setting.key, ['credits', 'shop']))
        await db.delete(s.featureFlag).where(inArray(s.featureFlag.key, flags))
        await db.delete(s.featureTester).where(eq(s.featureTester.memberId, shopper.memberId!))
        await db.delete(s.shopRequest).where(inArray(s.shopRequest.memberId, [keeper.memberId!, shopper.memberId!]))
        await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${ASK}%`))
        await db.delete(s.shopPurchase).where(inArray(s.shopPurchase.memberId, [keeper.memberId!, shopper.memberId!]))
        await db.delete(s.creditHold).where(inArray(s.creditHold.memberId, [keeper.memberId!, shopper.memberId!]))
        await db.delete(s.creditEntry).where(inArray(s.creditEntry.memberId, [keeper.memberId!, shopper.memberId!]))
        await db.delete(s.creditBalance).where(inArray(s.creditBalance.memberId, [keeper.memberId!, shopper.memberId!]))
      })
    }
  })

  test('Rabatte und Geschenke: Event, Aktion, Gutschein, Credits und Item verschenken', async ({ page }, info) => {
    test.skip(!desktop(info.project.name), 'gemeinsame Einstellung, nur im Desktop-Projekt')
    const keeper = await reset('shopkeeper', info)
    const shopper = await reset('shopper', info)
    const rankId = await withDb(async (db) => {
      await db.delete(s.setting).where(inArray(s.setting.key, ['credits', 'shop']))
      await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${PROMO}%`))
      await db.delete(s.shopDiscount).where(like(s.shopDiscount.title, `${PROMO}%`))
      await db.delete(s.shopCoupon).where(eq(s.shopCoupon.code, COUPON))
      const r = (await db.select({ rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, shopper.memberId!)))[0]!.rankId!
      // Beide dürfen den Shop nutzen (Schenker und Beschenkter)
      await db.update(s.member).set({ rankId: r }).where(eq(s.member.id, keeper.memberId!))
      return r
    })
    const SHOTS_SHOP = process.env.SHOP_SHOTS_DIR
    const flags = ['shop.credits', 'shop.catalog', 'shop.gifts', 'shop.coupons']
    try {
      await login(page, 'shopkeeper', info)
      for (const key of flags) expect((await page.request.post('/api/dev/flags', { data: { op: 'stage', key, stage: 'test' } })).status()).toBe(200)
      expect((await page.request.post('/api/dev/flags', { data: { op: 'tester-add', memberId: shopper.memberId } })).status()).toBe(200)
      expect((await page.request.patch('/api/admin/credits/settings', { data: { enabled: true, minRankId: rankId } })).status()).toBe(200)
      expect((await page.request.post('/api/admin/credits/run')).status()).toBe(200)
      expect((await page.request.post('/api/admin/credits/manual', { data: { memberId: shopper.memberId, amount: 500, reason: 'Startguthaben Test' } })).status()).toBe(200)
      expect((await page.request.post('/api/admin/credits/manual', { data: { memberId: keeper.memberId, amount: 100, reason: 'Startguthaben Test' } })).status()).toBe(200)
      expect((await page.request.patch('/api/admin/shop/settings', { data: { minRankId: rankId, requireSteam: false } })).status()).toBe(200)

      const base: ProductDraft = {
        name: '', description: 'Erfundenes Produkt für den Test.', type: 'permanent', tagIds: [], classNames: [], scope: 'alle', scopeClasses: [],
        alwaysAllowed: false, price: 0, minPrice: null, maxPrice: null, limitPerMember: null, stock: null, requiresProductId: null, requiresMode: 'own',
        confirm: false, confirmDays: 3, returnable: false, returnDays: 7, refundMode: 'pct', refundValue: 100, periodDays: null, trialDays: 0,
        trialOnce: true, resumeMode: 'auto', availableFrom: null, availableTo: null, hiddenOutside: true,
      }
      for (const [name, cls, price, minPrice] of [['Helm', 'e2e_helmet_01', 100, null], ['Weste', 'e2e_vest_01', 200, 150], ['Abzeichen', 'e2e_patch_01', 40, null]] as const) {
        expect((await page.request.post('/api/admin/shop/products', { data: { ...base, name: `${PROMO} ${name}`, classNames: [cls], price, minPrice } })).status()).toBe(200)
      }
      const ids = Object.fromEntries(((await (await page.request.get('/api/admin/shop/products')).json()) as { products: { id: number, draft: { name: string } }[] }).products
        .filter(p => p.draft.name.startsWith(PROMO)).map(p => [p.draft.name.slice(PROMO.length + 1), p.id])) as Record<'Helm' | 'Weste' | 'Abzeichen', number>
      // Aktion über die Schnittstelle: Helm für 70, nur 1 Stück
      expect((await page.request.post('/api/admin/shop/discounts', {
        data: { kind: 'offer', title: `${PROMO} Restposten`, mode: 'price', value: 70, productIds: [ids.Helm], tagIds: [], types: [], startsAt: null, endsAt: null, stock: 1, active: true },
      })).status()).toBe(200)

      // Event im Formular: −20 % auf Helm und Weste, eine Woche
      await page.goto('/portal/admin/aktionen')
      await page.getByTestId('discount-new').click()
      await page.getByTestId('discount-title').fill(`${PROMO} Winter`)
      await page.getByTestId('discount-value').fill('20')
      await page.getByTestId('discount-start').fill(berlinInput(new Date(Date.now() - 3_600_000)))
      await page.getByTestId('discount-end').fill(berlinInput(new Date(Date.now() + 7 * 86_400_000)))
      for (const id of [ids.Helm, ids.Weste]) await page.getByTestId('discount-products').locator('select').selectOption(String(id))
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/rabatt-event-formular.png`, fullPage: true })
      await page.getByTestId('discount-save').click()
      await expect(toast(page, /^Gespeichert\.$/)).toBeVisible()
      const ev = page.getByTestId('discount-row').filter({ hasText: `${PROMO} Winter` })
      await expect(ev.getByTestId('discount-state')).toHaveText('Läuft')
      await expect(ev).toContainText('−20 %')
      // Gutschein: 30 Credits fest, einmal je Mitglied
      await page.getByTestId('discounts-tab-gutscheine').click()
      await page.getByTestId('discount-new').click()
      await page.getByTestId('discount-code').fill(COUPON.toLowerCase())
      await page.getByTestId('discount-mode').selectOption('fixed')
      await page.getByTestId('discount-value').fill('30')
      await page.getByTestId('discount-save').click()
      await expect(toast(page, /^Gespeichert\.$/)).toBeVisible()
      await expect(page.getByTestId('discount-row').filter({ hasText: COUPON })).toContainText('0 eingelöst')
      // Doppelter Code geht nicht
      expect((await page.request.post('/api/admin/shop/coupons', {
        data: { code: COUPON, title: '', mode: 'pct', value: 10, productIds: [], tagIds: [], types: [], memberIds: [], startsAt: null, endsAt: null, maxTotal: null, maxPerMember: 1, active: true },
      })).status()).toBe(409)

      // Mitglied: Helm 70 (Aktion schlägt Event), Weste 160 (Event), Abzeichen 40
      await page.context().clearCookies()
      await login(page, 'shopper', info)
      expect((await page.request.get('/api/admin/shop/discounts')).status()).toBe(403)
      await page.goto('/portal/shop')
      await page.getByTestId('shop-search').fill(PROMO)
      const cards = page.getByTestId('shop-product')
      await expect(cards).toHaveCount(3)
      const helm = cards.filter({ hasText: 'Helm' })
      await expect(helm.getByTestId('shop-product-list-price')).toHaveText('100')
      await expect(helm.getByTestId('shop-product-price')).toContainText('70 Credits')
      await expect(helm.getByTestId('shop-product-discount')).toContainText('noch 1')
      await expect(cards.filter({ hasText: 'Weste' }).getByTestId('shop-product-price')).toContainText('160 Credits')
      await expect(cards.filter({ hasText: 'Abzeichen' }).getByTestId('shop-product-list-price')).toHaveCount(0)
      for (const name of ['Helm', 'Weste']) {
        await cards.filter({ hasText: name }).getByTestId('shop-add').click()
        await expect(page.getByTestId('shop-cart-line').filter({ hasText: name })).toBeVisible()
      }
      await expect(page.getByTestId('shop-cart-total')).toContainText('230')
      // Gutschein: 30 fest, teuerste zuerst; die Weste stößt bei 150 an den Mindestpreis, der Rest geht auf den Helm
      await page.getByTestId('shop-coupon-input').fill('falsch')
      await page.getByTestId('shop-coupon-apply').click()
      await expect(page.getByTestId('shop-coupon-error')).toContainText('gibt es nicht')
      await expect(page.getByTestId('shop-buy')).toBeDisabled()
      await page.getByTestId('shop-coupon-input').fill(COUPON.toLowerCase())
      await page.getByTestId('shop-coupon-apply').click()
      await expect(page.getByTestId('shop-coupon-off')).toContainText('30')
      await expect(page.getByTestId('shop-cart-total')).toContainText('200')
      await expect(page.getByTestId('shop-cart-discount')).toContainText('100')
      // WUN-33: Der Gutschein übersteht einen Seitenwechsel, solange er gilt
      const couponStored = () => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('eu-shop-coupon:')).map(k => localStorage.getItem(k)))
      expect(await couponStored()).toEqual([COUPON])
      await page.goto('/portal/bibliothek')
      await page.goto('/portal/shop?warenkorb=1')
      await expect(page.getByTestId('shop-coupon-off')).toContainText('30')
      await expect(page.getByTestId('shop-cart-total')).toContainText('200')
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/rabatt-warenkorb.png`, fullPage: true })
      if (SHOTS_SHOP) await page.getByTestId('shop-cart').screenshot({ path: `${SHOTS_SHOP}/rabatt-warenkorb-nah.png` })
      // Preis geändert: Kauf mit falscher Summe bricht ab
      expect((await page.request.post('/api/shop/checkout', { data: { productIds: [ids.Helm, ids.Weste], coupon: COUPON, total: 199 } })).status()).toBe(409)
      await page.getByTestId('shop-buy').click()
      await expect(page.getByTestId('shop-buy')).toContainText('Jetzt für 200')
      await page.getByTestId('shop-buy').click()
      await expect(toast(page, 'Gekauft.')).toBeVisible()
      // Aktion ausverkauft: Helm wieder mit Event-Preis; Gutschein schon eingelöst
      await expect(helm.getByTestId('shop-product-discount')).toContainText('Winter')
      expect(((await (await page.request.get('/api/credits/summary')).json()) as { balance: number }).balance).toBe(300)
      expect(((await (await page.request.get(`/api/shop/cart?coupon=${COUPON}`)).json()) as { couponError: string | null }).couponError).toContain('schon einmal')
      // Nach dem Kauf vergessen; ein gemerkter, nicht mehr gültiger Gutschein wird beim nächsten Laden vergessen
      expect(await couponStored()).toEqual([])
      await page.evaluate(([key, code]) => localStorage.setItem(key, code), [`eu-shop-coupon:${shopper.memberId}`, COUPON] as const)
      await page.goto('/portal/shop?warenkorb=1')
      await expect(page.getByTestId('shop-cart')).toBeVisible()
      await expect.poll(couponStored).toEqual([])
      await page.goto('/portal/bibliothek?reiter=items')
      await expect(page.getByTestId('library-item').filter({ hasText: 'Helm' })).toContainText('Restposten')

      // Credits verschenken
      await page.goto('/portal/bibliothek?reiter=geschenke')
      await page.getByTestId('gift-credits').click()
      await page.getByTestId('gift-to').selectOption(String(keeper.memberId))
      await page.getByTestId('gift-amount').fill('50')
      await page.getByTestId('gift-message').fill('Danke fürs Aufbauen!')
      await expect(page.getByTestId('gift-hint')).toContainText('noch 500 von 500')
      await page.getByTestId('gift-submit').click()
      await expect(toast(page, 'Verschenkt.')).toBeVisible()
      await expect(page.getByTestId('gift-sent').first()).toContainText('Offen')
      expect(((await (await page.request.get('/api/credits/summary')).json()) as { available: number }).available).toBe(250)

      // Superuser nimmt an und verschenkt ein Item zurück
      await page.context().clearCookies()
      await login(page, 'shopkeeper', info)
      await page.goto('/portal/bibliothek?reiter=geschenke')
      const got = page.getByTestId('gift-received').filter({ hasText: '50 Credits' })
      await expect(got).toContainText(shopper.callsign)
      await expect(got.getByTestId('gift-message-text')).toHaveText('Danke fürs Aufbauen!')
      await got.getByTestId('gift-accept').click()
      await expect(toast(page, 'Angenommen.')).toBeVisible()
      expect(((await (await page.request.get('/api/credits/summary')).json()) as { balance: number }).balance).toBe(150)
      await page.goto('/portal/shop')
      await page.getByTestId('shop-search').fill(PROMO)
      await cards.filter({ hasText: 'Abzeichen' }).getByTestId('shop-gift').click()
      await page.getByTestId('gift-form').getByTestId('gift-to').selectOption(String(shopper.memberId))
      await page.getByTestId('gift-form').getByTestId('gift-message').fill('Für den Ärmel.')
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/geschenk-item.png`, fullPage: true })
      await page.getByTestId('gift-submit').click()
      await expect(toast(page, 'Verschenkt.')).toBeVisible()
      // Schon im Besitz: Weste lässt sich nicht verschenken
      expect((await page.request.post('/api/shop/gifts', { data: { kind: 'item', toId: shopper.memberId, productId: ids.Weste } })).status()).toBe(409)

      // Mitglied nimmt das Item an
      await page.context().clearCookies()
      await login(page, 'shopper', info)
      await page.goto('/portal/bibliothek?reiter=geschenke')
      const item = page.getByTestId('gift-received').filter({ hasText: 'Abzeichen' })
      await expect(item).toContainText(keeper.callsign)
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/geschenk-bibliothek.png`, fullPage: true })
      await item.getByTestId('gift-accept').click()
      await expect(toast(page, 'Angenommen.')).toBeVisible()
      await page.goto('/portal/bibliothek?reiter=items')
      await expect(page.getByTestId('library-item').filter({ hasText: 'Abzeichen' }).getByTestId('library-gift-from')).toContainText(keeper.callsign)
      // Guthaben des Mitglieds unverändert (der Schenker zahlt)
      expect(((await (await page.request.get('/api/credits/summary')).json()) as { balance: number }).balance).toBe(250)

      // Verwaltung zeigt die Einlösung
      await page.context().clearCookies()
      await login(page, 'shopkeeper', info)
      await page.goto('/portal/admin/aktionen?reiter=gutscheine')
      const c = page.getByTestId('discount-row').filter({ hasText: COUPON })
      await expect(c).toContainText('1 eingelöst')
      await c.getByTestId('coupon-redemptions-toggle').click()
      await expect(page.getByTestId('coupon-redemptions')).toContainText(shopper.callsign)
      // Eingelöste Gutscheine lassen sich nicht löschen
      await c.getByTestId('discount-delete').click()
      await c.getByTestId('discount-delete-confirm').click()
      await expect(toast(page, /schon eingelöst|eingelöst/)).toBeVisible()
      await page.getByTestId('discounts-tab-aktionen').click()
      await expect(page.getByTestId('discount-row').filter({ hasText: 'Restposten' }).getByTestId('discount-state')).toHaveText('Ausverkauft')
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/rabatt-aktionen.png`, fullPage: true })
    }
    finally {
      await withDb(async (db) => {
        await db.delete(s.setting).where(inArray(s.setting.key, ['credits', 'shop']))
        await db.delete(s.featureFlag).where(inArray(s.featureFlag.key, flags))
        await db.delete(s.featureTester).where(eq(s.featureTester.memberId, shopper.memberId!))
        await db.delete(s.shopGift).where(inArray(s.shopGift.fromId, [keeper.memberId!, shopper.memberId!]))
        await db.delete(s.shopPurchase).where(inArray(s.shopPurchase.memberId, [keeper.memberId!, shopper.memberId!]))
        await db.delete(s.shopCoupon).where(eq(s.shopCoupon.code, COUPON))
        await db.delete(s.shopDiscount).where(like(s.shopDiscount.title, `${PROMO}%`))
        await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${PROMO}%`))
        await db.delete(s.creditHold).where(inArray(s.creditHold.memberId, [keeper.memberId!, shopper.memberId!]))
        await db.delete(s.creditEntry).where(inArray(s.creditEntry.memberId, [keeper.memberId!, shopper.memberId!]))
        await db.delete(s.creditBalance).where(inArray(s.creditBalance.memberId, [keeper.memberId!, shopper.memberId!]))
      })
    }
  })

  test('Spenden: Superuser richtet ein und trägt ein, Mitglied sieht Ziel und eigene Spende', async ({ page }, info) => {
    test.skip(!desktop(info.project.name), 'gemeinsame Einstellung, nur im Desktop-Projekt')
    await reset('shopkeeper', info)
    const shopper = await reset('shopper', info)
    await withDb(async (db) => {
      await db.delete(s.setting).where(eq(s.setting.key, 'donations'))
      await db.delete(s.donation).where(eq(s.donation.memberId, shopper.memberId!))
    })
    const SHOTS_SHOP = process.env.SHOP_SHOTS_DIR
    try {
      await login(page, 'shopkeeper', info)
      expect((await page.request.post('/api/dev/flags', { data: { op: 'stage', key: 'shop.donations', stage: 'test' } })).status()).toBe(200)
      expect((await page.request.post('/api/dev/flags', { data: { op: 'tester-add', memberId: shopper.memberId } })).status()).toBe(200)

      // Einstellungen: Empfänger, Knopf, Ziel 50 €, Bonus
      await page.goto('/portal/admin/spenden?reiter=einstellungen')
      await page.getByTestId('donations-enabled').click()
      await page.getByTestId('donations-settings-save').click()
      await expect(toast(page, /Geld bekommt/)).toBeVisible()
      await page.getByTestId('donations-recipient').fill('Erfundene Vereinskasse')
      await page.getByTestId('donations-button-add').click()
      await page.getByTestId('donations-button-label').fill('5 € spenden')
      await page.getByTestId('donations-button-url').fill('https://www.paypal.me/erfunden/5')
      await page.getByTestId('donations-goal-amount').fill('50')
      await page.getByTestId('donations-bonus-enabled').click()
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/spenden-einstellungen.png`, fullPage: true })
      await page.getByTestId('donations-settings-save').click()
      await expect(toast(page, 'Einstellungen gespeichert.')).toBeVisible()

      // Eingang: 30 € von der Testperson, Gebühr wird vorgeschlagen
      await page.getByTestId('donations-tab-eingaenge').click()
      await page.getByTestId('donation-member').selectOption(String(shopper.memberId))
      await page.getByTestId('donation-amount').fill('30')
      await page.getByTestId('donation-amount').blur()
      await expect(page.getByTestId('donation-fee')).toHaveValue('1,10')
      await page.getByTestId('donation-save').click()
      await expect(toast(page, /^Gespeichert\.$/)).toBeVisible()
      const row = page.getByTestId('donation-row').filter({ hasText: shopper.callsign })
      await expect(row).toContainText('30 €')
      await expect(row).toContainText('anonym')
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/spenden-eingaenge.png`, fullPage: true })
      await page.getByTestId('donations-tab-ziele').click()
      await expect(page.getByTestId('donations-goal')).toContainText('60 %')

      // Mitglied: Ziel, Knopf, eigene Spende, Zustimmung zur Nennung
      await page.context().clearCookies()
      await login(page, 'shopper', info)
      expect((await page.request.get('/api/admin/donations')).status()).toBe(403)
      await page.goto('/portal')
      await expect(page.getByTestId('donations-dashboard')).toContainText('30 € von 50 €')
      await page.goto('/portal/bibliothek?reiter=spenden')
      const card = page.getByTestId('donations-library')
      await expect(card.getByTestId('donations-progress')).toHaveText('30 € von 50 €')
      await expect(card.getByTestId('donations-button')).toHaveAttribute('href', 'https://www.paypal.me/erfunden/5')
      await expect(card.getByTestId('donations-bonus')).toContainText('200 %')
      await expect(card.getByTestId('donation-mine')).toContainText('30 €')
      await card.getByTestId('donation-named').click()
      await expect(toast(page, 'Du wirst beim Spendenziel genannt.')).toBeVisible()
      await expect(card.getByTestId('donations-donors')).toContainText(shopper.callsign)
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/spenden-bibliothek.png`, fullPage: true })
    }
    finally {
      await withDb(async (db) => {
        await db.delete(s.setting).where(eq(s.setting.key, 'donations'))
        await db.delete(s.donation).where(eq(s.donation.memberId, shopper.memberId!))
        await db.delete(s.featureFlag).where(eq(s.featureFlag.key, 'shop.donations'))
        await db.delete(s.featureTester).where(eq(s.featureTester.memberId, shopper.memberId!))
      })
    }
  })

  test('Marktplatz: Angebot einstellen und freigeben, Auftrag mit Treuhand, Streit klären', async ({ page }, info) => {
    test.skip(!desktop(info.project.name), 'gemeinsame Einstellung, nur im Desktop-Projekt')
    const keeper = await reset('shopkeeper', info)
    const shopper = await reset('shopper', info)
    const banker = await reset('banker', info)
    const people = [keeper.memberId!, shopper.memberId!, banker.memberId!]
    const rankId = await withDb(async (db) => {
      await db.delete(s.setting).where(inArray(s.setting.key, ['credits', 'shop']))
      await db.delete(s.shopRequest).where(inArray(s.shopRequest.memberId, people))
      await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${MARKET}%`))
      await db.delete(s.creditEntry).where(inArray(s.creditEntry.memberId, people))
      await db.delete(s.creditBalance).where(inArray(s.creditBalance.memberId, people))
      return (await db.select({ rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, shopper.memberId!)))[0]!.rankId!
    })
    const SHOTS_SHOP = process.env.SHOP_SHOTS_DIR
    const flags = ['shop.credits', 'shop.catalog', 'shop.requests', 'shop.market']
    const balanceOf = (id: number) => withDb(async db => (await db.select({ b: s.creditBalance.balance }).from(s.creditBalance).where(eq(s.creditBalance.memberId, id)))[0]?.b ?? 0)
    try {
      await login(page, 'shopkeeper', info)
      for (const key of flags) expect((await page.request.post('/api/dev/flags', { data: { op: 'stage', key, stage: 'test' } })).status()).toBe(200)
      expect((await page.request.post('/api/dev/flags', { data: { op: 'tester-add', memberId: shopper.memberId } })).status()).toBe(200)
      expect((await page.request.patch('/api/admin/credits/settings', { data: { enabled: true, minRankId: rankId } })).status()).toBe(200)
      expect((await page.request.post('/api/admin/credits/run')).status()).toBe(200)
      expect((await page.request.post('/api/admin/credits/manual', { data: { memberId: shopper.memberId, amount: 400, reason: 'Startguthaben Test' } })).status()).toBe(200)
      expect((await page.request.patch('/api/admin/shop/settings', { data: { minRankId: rankId, requireSteam: false, marketFeePct: 10, marketMaxPrice: 1000 } })).status()).toBe(200)

      // Anbieter stellt ein Angebot ein
      await page.goto('/portal/bibliothek?reiter=marktplatz')
      await expect(page.getByTestId('market-rules')).toContainText('10 % Marktplatzgebühr')
      await page.getByTestId('market-new').click()
      await page.getByTestId('market-name').fill(`${MARKET} Uniform-Reskin`)
      await page.getByTestId('market-description').fill('Ich passe eine Uniform nach euren Wünschen an, mit Abzeichen und Namensband.')
      await page.getByTestId('market-price').fill('150')
      await page.getByTestId('market-refund').fill('50')
      await page.getByTestId('market-save').click()
      await expect(toast(page, /^Gespeichert\.$/)).toBeVisible()
      const mine = page.getByTestId('market-offer').filter({ hasText: `${MARKET} Uniform-Reskin` })
      await expect(mine.getByTestId('market-offer-status')).toHaveText('Wartet auf Freigabe')
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/marktplatz-angebote.png`, fullPage: true })

      // Jemand anderes gibt frei
      await page.context().clearCookies()
      await login(page, 'banker', info)
      await page.goto('/portal/admin/marktplatz')
      const pending = page.getByTestId('market-admin-offer').filter({ hasText: `${MARKET} Uniform-Reskin` })
      await expect(pending).toContainText(keeper.callsign)
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/marktplatz-freigabe.png`, fullPage: true })
      await pending.getByTestId('market-approve').click()
      await expect(toast(page, 'Freigegeben.')).toBeVisible()

      // Mitglied sieht das Angebot im Shop und fragt an
      await page.context().clearCookies()
      await login(page, 'shopper', info)
      await page.goto('/portal/shop')
      await page.getByTestId('shop-search').fill(MARKET)
      const card = page.getByTestId('shop-product').filter({ hasText: 'Uniform-Reskin' })
      await expect(card.getByTestId('shop-product-seller')).toHaveText(`Marktplatz · von ${keeper.callsign}`)
      await card.getByTestId('shop-request').click()
      const form = page.getByTestId('shop-request-form')
      await expect(form.getByTestId('shop-request-market')).toContainText('verwahrt')
      await form.getByTestId('shop-request-title').fill('Wüstenuniform Trupp 2')
      await form.getByTestId('shop-request-description').fill('Bitte in Wüstentarn mit unserem Truppabzeichen auf dem Arm.')
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/marktplatz-shop.png`, fullPage: true })
      await form.getByTestId('shop-request-submit').click()
      await expect(page).toHaveURL(/reiter=anfragen&anfrage=\d+/)
      await expect(page.getByTestId('request-status')).toHaveText('Angefragt')

      // Anbieter macht das erste Angebot unter Meine Bibliothek › Marktplatz › Aufträge
      await page.context().clearCookies()
      await login(page, 'shopkeeper', info)
      await page.goto('/portal/bibliothek?reiter=marktplatz&teil=auftraege')
      await page.getByTestId('request-row').filter({ hasText: 'Wüstenuniform Trupp 2' }).click()
      await page.getByTestId('request-act-offer').click()
      await page.getByTestId('request-price-input').fill('120')
      await page.getByTestId('request-estimate').fill('1 Woche')
      await page.getByTestId('request-submit').click()
      await expect(page.getByTestId('request-status')).toHaveText('Angebot liegt vor')

      // Mitglied stimmt zu: 120 werden abgebucht und verwahrt
      await page.context().clearCookies()
      await login(page, 'shopper', info)
      await page.goto('/portal/bibliothek?reiter=anfragen')
      await page.getByTestId('request-row').filter({ hasText: 'Wüstenuniform Trupp 2' }).click()
      await page.getByTestId('request-act-agree').click()
      await expect(page.getByTestId('request-hint')).toContainText('verwahrt')
      await page.getByTestId('request-submit').click()
      await expect(page.getByTestId('request-status')).toHaveText('In Planung')
      await expect(page.getByTestId('request-escrow')).toContainText('120')
      expect(await balanceOf(shopper.memberId!)).toBe(280)

      // Anbieter beginnt, Mitglied meldet Streit
      await page.context().clearCookies()
      await login(page, 'shopkeeper', info)
      await page.goto('/portal/bibliothek?reiter=marktplatz&teil=auftraege')
      await page.getByTestId('request-row').filter({ hasText: 'Wüstenuniform Trupp 2' }).click()
      await page.getByTestId('request-act-start').click()
      await page.getByTestId('request-submit').click()
      await expect(page.getByTestId('request-status')).toHaveText('In Arbeit')
      await page.context().clearCookies()
      await login(page, 'shopper', info)
      await page.goto('/portal/bibliothek?reiter=anfragen')
      await page.getByTestId('request-row').filter({ hasText: 'Wüstenuniform Trupp 2' }).click()
      await page.getByTestId('request-act-dispute').click()
      await page.getByTestId('request-comment').fill('Seit einer Woche keine Rückmeldung, die Testversion fehlt.')
      await page.getByTestId('request-submit').click()
      await expect(page.getByTestId('request-status')).toHaveText('Streitfall')
      await expect(page.getByTestId('request-dispute')).toBeVisible()
      await expect(page.getByTestId('request-act-undispute')).toBeVisible()
      await expect(page.getByTestId('request-act-cancel')).toHaveCount(0)

      // Streitklärung teilt auf: Käufer 60 zurück, Anbieter 60 − 6 Gebühr
      await page.context().clearCookies()
      await login(page, 'banker', info)
      await page.goto('/portal/admin/marktplatz?reiter=auftraege')
      await page.getByTestId('market-only-disputes').click()
      await page.getByTestId('market-request-row').filter({ hasText: 'Wüstenuniform Trupp 2' }).click()
      await page.getByTestId('mediate-buyer').fill('60')
      await expect(page.getByTestId('mediate-split')).toContainText('Käufer 60 · Anbieter 54 · Gebühr 6')
      await page.getByTestId('mediate-comment').fill('Halb fertig, der Rest kommt nicht mehr. Fair geteilt.')
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/marktplatz-streit.png`, fullPage: true })
      await page.getByTestId('mediate-resolve').click()
      await expect(toast(page, 'Streit geklärt.')).toBeVisible()
      await expect(page.getByTestId('request-status')).toHaveText('Abgeschlossen')
      await expect(page.getByTestId('request-payout')).toContainText('54')
      expect(await balanceOf(shopper.memberId!)).toBe(340)
      expect(await balanceOf(keeper.memberId!)).toBe(54)
      // Ohne Recht kein Zugriff auf die Verwaltung
      await page.context().clearCookies()
      await login(page, 'shopper', info)
      expect((await page.request.get('/api/admin/shop/market')).status()).toBe(403)
      expect((await page.request.post('/api/shop/market/offers', { data: { name: 'x', description: 'x', price: 1, refundPct: 0 } })).status()).toBe(403)
    }
    finally {
      await withDb(async (db) => {
        await db.delete(s.setting).where(inArray(s.setting.key, ['credits', 'shop']))
        await db.delete(s.featureFlag).where(inArray(s.featureFlag.key, flags))
        await db.delete(s.featureTester).where(eq(s.featureTester.memberId, shopper.memberId!))
        await db.delete(s.shopRequest).where(inArray(s.shopRequest.memberId, people))
        await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${MARKET}%`))
        await db.delete(s.creditEntry).where(inArray(s.creditEntry.memberId, people))
        await db.delete(s.creditBalance).where(inArray(s.creditBalance.memberId, people))
      })
    }
  })

  test('Regler: Gebühren, Verfall, Zinsen, Bezugs-Item, Preisautomatik, Vorschlag übernehmen, erweiterte Statistik', async ({ page }, info) => {
    test.skip(!desktop(info.project.name), 'gemeinsame Einstellung, nur im Desktop-Projekt')
    const banker = await reset('banker', info)
    const saver = await reset('saver', info)
    const people = [banker.memberId!, saver.memberId!]
    const SHOTS_SHOP = process.env.SHOP_SHOTS_DIR
    const keys = ['credits', 'shop', 'credits.regulators']
    // Erfundener Verlauf für den Index (nur Zeilen dieses Tests, erkennbar am Zeitpunkt)
    const MARK = new Date('2000-01-01T00:00:00Z')
    const HISTORY = [['2026-06', 10000], ['2026-07', 10320], ['2026-08', 10750], ['2026-09', 11240], ['2026-10', 11810], ['2026-11', 12260]] as const
    const old = new Date(Date.now() - 100 * 24 * 3600 * 1000)
    const ids = await withDb(async (db) => {
      await db.delete(s.setting).where(inArray(s.setting.key, keys))
      await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${REG}%`))
      await db.delete(s.creditEntry).where(inArray(s.creditEntry.memberId, people))
      await db.delete(s.creditBalance).where(inArray(s.creditBalance.memberId, people))
      const base = { description: 'Testprodukt für die Regler.', type: 'permanent' as const, createdAt: old }
      const ins = async (v: { name: string, price: number, minPrice?: number, maxPrice?: number }) =>
        (await db.insert(s.shopProduct).values({ ...base, ...v }))[0].insertId
      const rankId = (await db.select({ rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, saver.memberId!)))[0]!.rankId!
      return {
        rankId,
        ref: await ins({ name: `${REG} Feldflasche`, price: 50 }),
        net: await ins({ name: `${REG} Tarnnetz`, price: 100, minPrice: 80, maxPrice: 150 }),
        helmet: await ins({ name: `${REG} Helm`, price: 60 }),
      }
    })
    try {
      await login(page, 'banker', info)
      expect((await page.request.patch('/api/admin/credits/settings', { data: { enabled: true, minRankId: ids.rankId } })).status()).toBe(200)
      expect((await page.request.post('/api/admin/credits/run')).status()).toBe(200)
      for (const [memberId, amount] of [[banker.memberId, 2600], [saver.memberId, 300]] as const) {
        expect((await page.request.post('/api/admin/credits/manual', { data: { memberId, amount, reason: 'Startguthaben Test' } })).status()).toBe(200)
      }

      await page.goto('/portal/admin/credits?reiter=regler')
      await expect(page.getByTestId('reg-suggestions')).toBeVisible()
      // Ohne Bezugs-Item schlägt das Panel eines vor
      await expect(page.getByTestId('reg-suggestion').filter({ hasText: 'Bezugs-Item wählen' })).toBeVisible()
      await page.getByTestId('reg-fee-gift').fill('5')
      await page.getByTestId('reg-decay-enabled').click()
      await page.getByTestId('reg-decay-pct').fill('2,5')
      await page.getByTestId('reg-decay-allowance').fill('1000')
      await page.getByTestId('reg-interest-enabled').click()
      await page.getByTestId('reg-interest-pct').fill('1')
      await page.getByTestId('reg-interest-max').fill('500')
      await page.getByTestId('reg-interest-cap').fill('5')
      await page.getByTestId('reg-index-product').selectOption(String(ids.ref))
      await page.getByTestId('reg-auto-enabled').click()
      await page.getByTestId('reg-save').click()
      await expect(toast(page, 'Gespeichert.')).toBeVisible()
      await expect(page.getByTestId('reg-index-value')).toContainText('100')
      await expect(page.getByTestId('reg-decay-preview')).toContainText(/Kont(o|en), −/)
      // Bezugs-Item steht in der Liste ohne Knopf; Tarnnetz bekommt die Preisautomatik
      await expect(page.getByTestId('reg-auto-product').filter({ hasText: `${REG} Feldflasche` })).toHaveCount(0)
      const net = page.getByTestId('reg-auto-product').filter({ hasText: `${REG} Tarnnetz` })
      await net.getByTestId('reg-auto-toggle').click()
      await expect(toast(page, 'Preisautomatik an.')).toBeVisible()
      await expect(net.getByTestId('reg-auto-toggle')).toHaveText('Automatik aus')
      await expect(net.getByTestId('reg-auto-next')).toHaveText('100')
      // Ladenhüter: Preis aus dem Vorschlag übernehmen
      const lazy = page.getByTestId('reg-suggestion').filter({ hasText: `„${REG} Helm“ verkauft sich nicht` })
      await expect(lazy.getByTestId('reg-suggestion-apply')).toHaveText('Preis 48 übernehmen')
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/regler.png`, fullPage: true })
      await lazy.getByTestId('reg-suggestion-apply').click()
      await expect(toast(page, 'Preis auf 48 gesetzt.')).toBeVisible()
      await expect(lazy).toHaveCount(0)
      // Gespeichert: Gebühr in den Shop-Einstellungen, Regler nach dem Neuladen
      expect((await (await page.request.get('/api/admin/shop/settings')).json()).settings.giftFeePct).toBe(5)
      await page.reload()
      await expect(page.getByTestId('reg-decay-pct')).toHaveValue('2,5')
      await expect(page.getByTestId('reg-index-product')).toHaveValue(String(ids.ref))
      // Ungültig: Preis über dem Höchstpreis, Preisautomatik ohne Grenzen
      expect((await page.request.post('/api/admin/credits/regulators/price', { data: { productId: ids.net, price: 151 } })).status()).toBe(400)
      expect((await page.request.post('/api/admin/credits/regulators/auto', { data: { productId: ids.helmet, on: true } })).status()).toBe(400)

      // Erweiterte Statistik mit erfundenem Index-Verlauf
      await withDb(async (db) => {
        await db.insert(s.creditPeriod).ignore().values(HISTORY.map(([period, indexBp], i) => ({ period, accounts: 20 + i, total: 4000 + i * 450, median: 180 + i * 12, refProductId: ids.ref, refPrice: 50, indexBp, decaySum: i * 40, interestSum: 30, ranAt: MARK })))
      })
      await page.getByTestId('credits-tab-statistik').click()
      await expect(page.getByTestId('credits-stats-flows')).toContainText('Manuelle Buchung')
      await expect(page.getByTestId('credits-stats-distribution')).toBeVisible()
      await expect(page.getByTestId('credits-stats-index-bar')).toHaveCount(HISTORY.length)
      await expect(page.getByTestId('credits-stats-index')).toContainText(`${REG} Feldflasche`)
      await expect(page.getByTestId('credits-stats-price').filter({ hasText: `${REG} Helm` })).toContainText('60 → 48')
      await expect(page.getByTestId('credits-stats-price').filter({ hasText: `${REG} Helm` })).toContainText('Vorschlag')
      if (SHOTS_SHOP) await page.screenshot({ path: `${SHOTS_SHOP}/statistik-erweitert.png`, fullPage: true })

      // Nur Superuser
      await page.context().clearCookies()
      await login(page, 'saver', info)
      expect((await page.request.get('/api/admin/credits/regulators')).status()).toBe(403)
      expect((await page.request.patch('/api/admin/credits/regulators', { data: { decay: { enabled: false, pct: 1, allowance: 0 } } })).status()).toBe(403)
      expect((await page.request.post('/api/admin/credits/regulators/price', { data: { productId: ids.helmet, price: 1 } })).status()).toBe(403)
    }
    finally {
      await withDb(async (db) => {
        await db.delete(s.creditPeriod).where(eq(s.creditPeriod.ranAt, MARK))
        await db.delete(s.setting).where(inArray(s.setting.key, keys))
        await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${REG}%`))
        await db.delete(s.creditEntry).where(inArray(s.creditEntry.memberId, people))
        await db.delete(s.creditBalance).where(inArray(s.creditBalance.memberId, people))
      })
    }
  })

  test('Abo-Laufzeiten mit Vorschau, Wahl im Shop und Produkt-Entwurf (WUN-35, BUG-14)', async ({ page }, info) => {
    test.skip(!desktop(info.project.name), 'gemeinsame Einstellung, nur im Desktop-Projekt')
    const keeper = await reset('shopkeeper', info)
    const shopper = await reset('shopper', info)
    const people = [keeper.memberId!, shopper.memberId!]
    const SUB = 'E2E-Laufzeit'
    const rankId = await withDb(async (db) => {
      await db.delete(s.setting).where(inArray(s.setting.key, ['credits', 'shop']))
      await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${SUB}%`))
      await db.delete(s.shopProductDraft).where(eq(s.shopProductDraft.memberId, keeper.memberId!))
      return (await db.select({ rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, shopper.memberId!)))[0]!.rankId!
    })
    try {
      await login(page, 'shopkeeper', info)
      for (const key of ['shop.credits', 'shop.catalog']) expect((await page.request.post('/api/dev/flags', { data: { op: 'stage', key, stage: 'test' } })).status()).toBe(200)
      expect((await page.request.post('/api/dev/flags', { data: { op: 'tester-add', memberId: shopper.memberId } })).status()).toBe(200)
      expect((await page.request.patch('/api/admin/credits/settings', { data: { enabled: true, minRankId: rankId } })).status()).toBe(200)
      expect((await page.request.post('/api/admin/credits/run')).status()).toBe(200)
      expect((await page.request.post('/api/admin/credits/manual', { data: { memberId: shopper.memberId, amount: 400, reason: 'Startguthaben Test' } })).status()).toBe(200)
      expect((await page.request.patch('/api/admin/shop/settings', { data: { minRankId: rankId, requireSteam: false } })).status()).toBe(200)

      // Neues Abo im Formular: zwei weitere Laufzeiten, die Vorschau rechnet wie im Wunsch
      await page.goto('/portal/admin/produkte')
      await page.getByTestId('catalog-new').click()
      await expect(page.getByTestId('product-draft-state')).toContainText('automatisch als Entwurf')
      await page.getByTestId('product-name').fill(`${SUB} Funkabo`)
      await page.getByTestId('product-type').selectOption('subscription')
      await page.getByTestId('product-class-input').fill('e2e_radio_sub')
      await page.getByTestId('product-class-add').click()
      await page.getByTestId('product-price').fill('180')
      await page.getByTestId('product-period').fill('180')
      await page.getByTestId('product-term-add').click()
      await page.getByTestId('product-term-days-0').fill('30')
      await page.getByTestId('product-term-pct-0').fill('25')
      await page.getByTestId('product-term-add').click()
      await page.getByTestId('product-term-days-1').fill('365')
      await page.getByTestId('product-term-pct-1').fill('-20')
      await expect(page.getByTestId('product-term-row')).toHaveText([/30 Tage.*38 Credits/, /180 Tage · Hauptlaufzeit.*180 Credits/, /365 Tage.*292 Credits/])

      // BUG-14: der Entwurf übersteht das Verlassen der Seite
      await expect(page).toHaveURL(/entwurf=\d+/)
      const draftOf = async () => {
        const list = (await (await page.request.get('/api/admin/shop/product-drafts')).json()) as { id: number }[]
        if (!list[0]) return null
        return ((await (await page.request.get(`/api/admin/shop/product-drafts/${list[0].id}`)).json()) as { data: { draft: { periodOptions?: { days: number }[] } } }).data.draft
      }
      await expect.poll(async () => (await draftOf())?.periodOptions?.map(o => o.days)).toEqual([30, 365])
      await page.goto('/portal/shop')
      await page.goto('/portal/admin/produkte')
      const draftRow = page.getByTestId('catalog-draft').filter({ hasText: `${SUB} Funkabo` })
      await expect(draftRow).toContainText('Abo')
      await draftRow.getByTestId('catalog-draft-resume').click()
      await expect(page.getByTestId('product-name')).toHaveValue(`${SUB} Funkabo`)
      await expect(page.getByTestId('product-term-row')).toHaveCount(3)
      await page.getByTestId('product-save').click()
      await expect(toast(page, /^Gespeichert\.$/)).toBeVisible()
      await expect.poll(async () => (await (await page.request.get('/api/admin/shop/product-drafts')).json() as unknown[]).length).toBe(0)

      // Mitglied wählt die Laufzeit auf der Karte und im Warenkorb
      await page.context().clearCookies()
      await login(page, 'shopper', info)
      await page.goto('/portal/shop')
      await page.getByTestId('shop-search').fill(SUB)
      const card = page.getByTestId('shop-product').filter({ hasText: 'Funkabo' })
      await expect(card.getByTestId('shop-product-price')).toContainText('180 Credits / 180 Tage')
      await card.getByTestId('shop-term').selectOption('30')
      await expect(card.getByTestId('shop-product-price')).toContainText('38 Credits / 30 Tage')
      await card.getByTestId('shop-add').click()
      const line = page.getByTestId('shop-cart-line').filter({ hasText: 'Funkabo' })
      await expect(page.getByTestId('shop-cart-total')).toContainText('38')
      await line.getByTestId('shop-cart-term').selectOption('365')
      await expect(page.getByTestId('shop-cart-total')).toContainText('292')
      await page.getByTestId('shop-buy').click()
      await expect(page.getByTestId('shop-buy')).toContainText('Jetzt für 292')
      await page.getByTestId('shop-buy').click()
      await expect(toast(page, 'Gekauft.')).toBeVisible()
      const [item] = await withDb(db => db.select().from(s.shopPurchaseItem).where(like(s.shopPurchaseItem.name, `${SUB}%`)))
      expect(item).toMatchObject({ memberId: shopper.memberId, price: 292, periodDays: 365 })
    }
    finally {
      await withDb(async (db) => {
        await db.delete(s.setting).where(inArray(s.setting.key, ['credits', 'shop']))
        await db.delete(s.featureFlag).where(inArray(s.featureFlag.key, ['shop.credits', 'shop.catalog']))
        await db.delete(s.featureTester).where(eq(s.featureTester.memberId, shopper.memberId!))
        await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${SUB}%`))
        await db.delete(s.shopProductDraft).where(eq(s.shopProductDraft.memberId, keeper.memberId!))
        await db.delete(s.shopPurchase).where(inArray(s.shopPurchase.memberId, people))
        await db.delete(s.creditEntry).where(inArray(s.creditEntry.memberId, people))
        await db.delete(s.creditBalance).where(inArray(s.creditBalance.memberId, people))
      })
    }
  })

  test('Items vergeben: Katalog-Produkt und individuelles Item ohne Credits (WUN-65)', async ({ page }, info) => {
    test.skip(!desktop(info.project.name), 'gemeinsame Einstellung, nur im Desktop-Projekt')
    const keeper = await reset('shopkeeper', info)
    const shopper = await reset('shopper', info)
    const people = [keeper.memberId!, shopper.memberId!]
    const GIVE = 'E2E-Vergabe'
    const flags = ['shop.credits', 'shop.catalog', 'shop.grants']
    const rankId = await withDb(async (db) => {
      await db.delete(s.setting).where(inArray(s.setting.key, ['credits', 'shop']))
      await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${GIVE}%`))
      await db.delete(s.shopPurchase).where(inArray(s.shopPurchase.memberId, people))
      return (await db.select({ rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, shopper.memberId!)))[0]!.rankId!
    })
    try {
      await login(page, 'shopkeeper', info)
      // Ohne Schalter: kein Knopf, die API antwortet nicht
      await page.goto('/portal/admin/produkte')
      await expect(page.getByTestId('catalog-new')).toBeVisible()
      await expect(page.getByTestId('catalog-grant')).toHaveCount(0)
      expect((await page.request.get('/api/admin/shop/grants')).status()).toBe(404)
      for (const key of flags) expect((await page.request.post('/api/dev/flags', { data: { op: 'stage', key, stage: 'test' } })).status()).toBe(200)
      for (const id of people) expect((await page.request.post('/api/dev/flags', { data: { op: 'tester-add', memberId: id } })).status()).toBe(200)
      expect((await page.request.patch('/api/admin/credits/settings', { data: { enabled: true, minRankId: rankId } })).status()).toBe(200)
      expect((await page.request.patch('/api/admin/shop/settings', { data: { minRankId: rankId, requireSteam: false } })).status()).toBe(200)
      const created = await page.request.post('/api/admin/shop/products', {
        data: {
          name: `${GIVE} Siegerhelm`, description: 'Nur als Belohnung', type: 'permanent', tagIds: [], classNames: ['e2e_helm_gold'], scope: 'alle', scopeClasses: [],
          alwaysAllowed: false, price: 500, minPrice: null, maxPrice: null, limitPerMember: null, stock: null, requiresProductId: null, requiresMode: 'own',
          confirm: false, confirmDays: 3, returnable: true, returnDays: 7, refundMode: 'pct', refundValue: 100, periodDays: null, trialDays: 0, trialOnce: true,
          resumeMode: 'auto', availableFrom: null, availableTo: null, hiddenOutside: true,
        } satisfies ProductDraft,
      })
      expect(created.status()).toBe(200)

      // Produkt aus dem Katalog: „Vergeben“ am Produkt wählt es vor
      await page.goto('/portal/admin/produkte')
      await page.getByTestId('catalog-search').fill(GIVE)
      await page.getByTestId('catalog-product').filter({ hasText: 'Siegerhelm' }).getByTestId('catalog-grant-product').click()
      const form = page.getByTestId('grant-form')
      await expect(form.getByTestId('grant-product')).toHaveValue(String(((await created.json()) as { id: number }).id))
      await form.getByTestId('grant-member').selectOption(String(shopper.memberId))
      await expect(form.getByTestId('grant-chosen')).toHaveCount(1)
      await expect(form.getByTestId('grant-submit')).toBeDisabled()
      await form.getByTestId('grant-reason').fill('Gewinn Missions-Bingo')
      if (SHOTS) await form.screenshot({ path: `${SHOTS}/vergeben-produkt.png` })
      await form.getByTestId('grant-submit').click()
      await expect(toast(page, '1× vergeben.')).toBeVisible()
      await expect(form).toHaveCount(0)

      // Individuelles Item mit Laufzeit
      await page.getByTestId('catalog-grant').click()
      await form.getByTestId('grant-kind-custom').click()
      await form.getByTestId('grant-name').fill(`${GIVE} Goldene Pistole`)
      await form.getByTestId('grant-classes').fill('e2e_pistol_gold, e2e_pistol_gold_mag')
      await form.getByTestId('grant-days').fill('30')
      await form.getByTestId('grant-member').selectOption(String(shopper.memberId))
      await form.getByTestId('grant-reason').fill('Turniersieg')
      if (SHOTS) await form.screenshot({ path: `${SHOTS}/vergeben-individuell.png` })
      await form.getByTestId('grant-submit').click()
      await expect(toast(page, '1× vergeben.')).toBeVisible()

      // Käufe: als „Vergeben“ markiert, Preis 0
      await page.goto('/portal/admin/kaeufe?reiter=alle')
      await expect(page.getByTestId('purchase-granted')).toHaveCount(2)
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/vergeben-kaeufe.png`, fullPage: true })

      // Mitglied sieht beides in der Bibliothek, ohne Rückgabe und ohne Abbuchung
      await page.context().clearCookies()
      await login(page, 'shopper', info)
      await page.goto('/portal/bibliothek?reiter=items')
      await expect(page.getByTestId('library-granted-by')).toHaveCount(2)
      await expect(page.getByText('Gewinn Missions-Bingo')).toBeVisible()
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/vergeben-bibliothek.png`, fullPage: true })
      const items = await withDb(db => db.select().from(s.shopPurchaseItem).where(eq(s.shopPurchaseItem.memberId, shopper.memberId!)))
      expect(items.map(i => [i.name, i.price, i.status, i.grantedById, i.expiresAt != null]).sort()).toEqual([
        [`${GIVE} Goldene Pistole`, 0, 'active', keeper.memberId, true],
        [`${GIVE} Siegerhelm`, 0, 'active', keeper.memberId, false],
      ])
    }
    finally {
      await withDb(async (db) => {
        await db.delete(s.setting).where(inArray(s.setting.key, ['credits', 'shop']))
        await db.delete(s.featureFlag).where(inArray(s.featureFlag.key, flags))
        await db.delete(s.featureTester).where(inArray(s.featureTester.memberId, people))
        await db.delete(s.shopProduct).where(like(s.shopProduct.name, `${GIVE}%`))
        await db.delete(s.shopPurchase).where(inArray(s.shopPurchase.memberId, people))
        await db.delete(s.creditEntry).where(inArray(s.creditEntry.memberId, people))
        await db.delete(s.creditBalance).where(inArray(s.creditBalance.memberId, people))
      })
    }
  })
  test('Festgeld: Admin schaltet ein, Mitglied legt an, sieht es im Kontoauszug und löst vorzeitig auf (FED-13)', async ({ page }, info) => {
    test.skip(!desktop(info.project.name), 'gemeinsame Einstellung, nur im Desktop-Projekt')
    const banker = await reset('banker', info)
    const saver = await reset('saver', info)
    const people = [banker.memberId!, saver.memberId!]
    const keys = ['credits', 'credits.deposits', 'credits.regulators']
    const SHOTS_DEP = process.env.DEPOSIT_SHOTS_DIR
    const rankId = await withDb(async (db) => {
      await db.delete(s.setting).where(inArray(s.setting.key, keys))
      await db.delete(s.creditDeposit).where(inArray(s.creditDeposit.memberId, people))
      await db.delete(s.creditHold).where(inArray(s.creditHold.memberId, people))
      await db.delete(s.creditEntry).where(inArray(s.creditEntry.memberId, people))
      await db.delete(s.creditBalance).where(inArray(s.creditBalance.memberId, people))
      return (await db.select({ rankId: s.member.rankId }).from(s.member).where(eq(s.member.id, saver.memberId!)))[0]!.rankId!
    })
    try {
      await login(page, 'banker', info)
      expect((await page.request.post('/api/dev/flags', { data: { op: 'stage', key: 'shop.credits', stage: 'test' } })).status()).toBe(200)
      expect((await page.request.post('/api/dev/flags', { data: { op: 'tester-add', memberId: saver.memberId } })).status()).toBe(200)
      expect((await page.request.patch('/api/admin/credits/settings', { data: { enabled: true, minRankId: rankId } })).status()).toBe(200)
      expect((await page.request.post('/api/admin/credits/run')).status()).toBe(200)
      expect((await page.request.post('/api/admin/credits/manual', { data: { memberId: saver.memberId, amount: 1840, reason: 'Startguthaben Test' } })).status()).toBe(200)

      // Adminpanel › Shop › Credits › Festgeld: einschalten, Laufzeiten mit Grundzins, ohne Bezugs-Item Faktor 1
      await page.goto('/portal/admin/credits?reiter=festgeld')
      await expect(page.getByTestId('dep-tier')).toHaveCount(5)
      await expect(page.getByTestId('dep-factor')).toHaveText('Faktor heute ×1')
      await page.getByTestId('dep-enabled').click()
      await page.getByTestId('dep-save').click()
      await expect(toast(page, 'Gespeichert. Gilt für neue Anlagen')).toBeVisible()
      // Simulator: Wert 120 → 30 Tage zu 3,6 %
      await page.getByTestId('dep-sim').fill('120')
      await expect(page.getByTestId('dep-sim-row').filter({ hasText: '30 Tage' })).toContainText('3,6 %')
      await page.getByTestId('dep-sim').fill('100')
      if (SHOTS_DEP) await page.screenshot({ path: `${SHOTS_DEP}/admin-festgeld.png`, fullPage: true })

      // Mitglied: Meine Bibliothek › Festgeld
      await page.context().clearCookies()
      await login(page, 'saver', info)
      expect((await page.request.get('/api/admin/credits/deposits')).status()).toBe(403)
      await page.goto('/portal/bibliothek?reiter=festgeld')
      await expect(page.getByTestId('library-tab-festgeld')).toBeVisible()
      await expect(page.getByTestId('deposit-tier')).toHaveCount(5)
      await page.getByTestId('deposit-amount').fill('50')
      await expect(page.getByTestId('deposit-preview')).toContainText('Mindestens 100')
      await expect(page.getByTestId('deposit-go')).toBeDisabled()
      await page.getByTestId('deposit-amount').fill('500')
      await expect(page.getByTestId('deposit-preview')).toContainText('500 Credits für 30 Tage zu 3 %')
      await expect(page.getByTestId('deposit-preview')).toContainText('+15')
      await page.getByTestId('deposit-go').click()
      await page.getByTestId('deposit-confirm').click()
      await expect(toast(page, 'Festgeld angelegt.')).toBeVisible()
      await expect(page.getByTestId('deposit-open')).toHaveCount(1)
      await expect(page.getByTestId('deposit-available')).toContainText('1.340')
      await expect(page.getByTestId('credits-balance-value')).toHaveText('1.340')
      if (SHOTS_DEP) await page.screenshot({ path: `${SHOTS_DEP}/mitglied-festgeld.png`, fullPage: true })

      // Kontoauszug: eigene Kachel, Zeile „Festgeld angelegt“, Vorgemerkt bleibt 0
      await page.getByTestId('library-tab-konto').click()
      await expect(page.getByTestId('credits-deposit')).toContainText('500')
      await expect(page.getByTestId('credits-held')).toContainText('0')
      await expect(page.getByTestId('credits-deposit-start')).toContainText('Festgeld angelegt · 30 Tage zu 3 %')
      if (SHOTS_DEP) await page.screenshot({ path: `${SHOTS_DEP}/mitglied-kontoauszug.png`, fullPage: true })

      // Vorzeitig auflösen: 10 % Gebühr, Zinsen verfallen
      await page.getByTestId('library-tab-festgeld').click()
      await page.getByTestId('deposit-end').click()
      await expect(page.getByTestId('deposit-dialog')).toContainText('450')
      await expect(page.getByTestId('deposit-dialog')).toContainText('Gebühr 50')
      await page.getByTestId('deposit-confirm').click()
      await expect(toast(page, 'Festgeld aufgelöst.')).toBeVisible()
      await expect(page.getByTestId('deposit-done')).toContainText('vorzeitig aufgelöst')
      await expect(page.getByTestId('deposit-available')).toContainText('1.790')
    }
    finally {
      await withDb(async (db) => {
        await db.delete(s.setting).where(inArray(s.setting.key, keys))
        await db.delete(s.creditDeposit).where(inArray(s.creditDeposit.memberId, people))
        await db.delete(s.creditHold).where(inArray(s.creditHold.memberId, people))
        await db.delete(s.creditEntry).where(inArray(s.creditEntry.memberId, people))
        await db.delete(s.creditBalance).where(inArray(s.creditBalance.memberId, people))
      })
    }
  })
})

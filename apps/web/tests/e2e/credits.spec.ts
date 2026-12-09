import { expect, type Page, test } from '@playwright/test'
import { eq, inArray, like, schema as s } from '@eudef/db'
import { login, reset } from './support/login.ts'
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
      await expect(page.getByTestId('credits-stats-source').filter({ hasText: 'Manuell' })).toContainText('+50')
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
})

import { expect, type Page, test } from '@playwright/test'
import { eq, schema as s } from '@eudef/db'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Adminpanel › Missionen › Arsenal (Punkteshop, Paket 1) ohne Arma-DB: Reiter im Bereich Missionen, Hinweis auf die
 * fehlende Verbindung, Abgleich lässt sich nicht einschalten, Zuordnung Rang → Zahl und Stufennamen speichern; mit
 * „Arsenal ansehen“ nur lesen. Die Arbeit gegen eine echte Arma-DB (Einrichten, Abgleich, Ausfall) prüft
 * tests/unit/arma-sync.integration.test.ts. Die Einstellung „arsenal“ gilt für alle, deshalb nur im Desktop-Projekt.
 */

const SHOTS = process.env.ARSENAL_SHOTS_DIR
const DB_URL = (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!
const toast = (page: Page, text: string | RegExp) => page.locator('[data-slot="title"]').filter({ hasText: text })

async function withDb<T>(fn: (db: ReturnType<typeof openDb>['db']) => Promise<T>): Promise<T> {
  const { db, pool } = openDb(DB_URL)
  try {
    return await fn(db)
  }
  finally {
    await pool.end()
  }
}
/* Verbindung, die es nicht gibt: Die Seite zeigt „Nicht eingerichtet“, egal welche Verbindungen andere Tests anlegen */
const seedSettings = () => withDb(async (db) => {
  await db.delete(s.setting).where(eq(s.setting.key, 'arsenal'))
  await db.insert(s.setting).values({ key: 'arsenal', value: { connection: 'e2e-ohne-arma-db' } })
})
const dropSettings = () => withDb(db => db.delete(s.setting).where(eq(s.setting.key, 'arsenal')))

test.describe('Arsenal im Adminpanel', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'serial' })
  const desktop = (name: string) => name !== 'mobile'
  test.beforeAll(async ({ browser: _b }, info) => {
    if (desktop(info.project.name)) await seedSettings()
  })
  test.afterAll(async ({ browser: _b }, info) => {
    if (desktop(info.project.name)) await dropSettings()
  })

  test('Superuser: ohne Verbindung Hinweis, Abgleich gesperrt, Rang → Zahl und Stufen speichern', async ({ page }, info) => {
    test.skip(!desktop(info.project.name), 'gemeinsame Einstellung, nur im Desktop-Projekt')
    await reset('armorer', info)
    await login(page, 'armorer', info)
    await page.goto('/portal/admin/arsenal')
    await expect(page.getByTestId('admin-tab-arsenal')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('arsenal-db-state')).toHaveText('Nicht eingerichtet')
    await expect(page.getByTestId('arsenal-db-missing')).toContainText('„e2e-ohne-arma-db“ ist nicht eingerichtet')
    await expect(page.getByTestId('arsenal-sync-state')).toHaveText('Aus')
    await expect(page.getByTestId('arsenal-sync-toggle')).toBeDisabled()
    await expect(page.getByTestId('arsenal-sync-now')).toBeDisabled()
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/arsenal-ohne-verbindung.png`, fullPage: true })

    // Einschalten geht erst nach „Tabellen einrichten“ (Server prüft das auch)
    const on = await page.request.patch('/api/admin/arsenal/settings', { data: { syncEnabled: true } })
    expect(on.status()).toBe(409)
    expect((await page.request.post('/api/admin/arsenal/setup', { data: {} })).status()).toBe(400)

    // Ränge & Stufen
    await page.getByTestId('arsenal-tab-raenge').click()
    const row = page.getByTestId('arsenal-rank-row').first()
    await expect(row).toBeVisible()
    const input = row.getByRole('spinbutton')
    await input.fill('13')
    await expect(row).toContainText('7 · Stabskorporal')
    await page.getByTestId('arsenal-ranks-save').click()
    await expect(toast(page, 'Zuordnung gespeichert')).toBeVisible()
    await expect(page.getByTestId('arsenal-ranks-save')).toBeDisabled()

    await page.getByTestId('arsenal-stage-0').fill('Ohne Rang')
    await page.getByTestId('arsenal-stages-save').click()
    await expect(toast(page, 'Stufennamen gespeichert')).toBeVisible()

    await page.reload()
    await page.getByTestId('arsenal-tab-raenge').click()
    await expect(page.getByTestId('arsenal-rank-row').first().getByRole('spinbutton')).toHaveValue('13')
    await expect(page.getByTestId('arsenal-stage-0')).toHaveValue('Ohne Rang')
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/arsenal-raenge.png`, fullPage: true })

    // Ungültige Zahl lehnt der Server ab
    const rankId = await withDb(async db => (await db.select({ id: s.rank.id }).from(s.rank).limit(1))[0]!.id)
    expect((await page.request.patch('/api/admin/arsenal/settings', { data: { ranks: [{ id: rankId, number: 21 }] } })).status()).toBe(400)
  })

  test('„Arsenal ansehen“: nur lesen, Ändern und Abgleichen verboten', async ({ page }, info) => {
    test.skip(!desktop(info.project.name), 'gemeinsame Einstellung, nur im Desktop-Projekt')
    await reset('armwatcher', info)
    await login(page, 'armwatcher', info)
    await page.goto('/portal/admin/arsenal')
    await expect(page.getByTestId('arsenal-db-state')).toHaveText('Nicht eingerichtet')
    await expect(page.getByTestId('arsenal-connection-select')).toHaveCount(0)
    await expect(page.getByTestId('arsenal-sync-toggle')).toHaveCount(0)
    await expect(page.getByTestId('arsenal-sync-now')).toHaveCount(0)
    await page.getByTestId('arsenal-tab-raenge').click()
    await expect(page.getByTestId('arsenal-rank-row').first()).toBeVisible()
    await expect(page.getByTestId('arsenal-ranks-save')).toHaveCount(0)
    await expect(page.getByTestId('arsenal-rank-row').first().getByRole('spinbutton')).toHaveCount(0)

    expect((await page.request.patch('/api/admin/arsenal/settings', { data: { syncEnabled: false } })).status()).toBe(403)
    expect((await page.request.post('/api/admin/arsenal/sync')).status()).toBe(403)
    expect((await page.request.post('/api/admin/arsenal/setup', { data: { backup: true } })).status()).toBe(403)
  })
})

import { expect, test } from '@playwright/test'
import { hasDb, login, reset, who } from './support/login.ts'

/**
 * 03.3 Beförderungen im Browser: Menüpunkt, Stand mit Fehlendem, vormerken und zurückziehen, ablehnen mit
 * Begründung und aufheben. Eigene Personen: „Personaler“ (nur „Beförderungsübersicht“), „Kandidat“ (fällig zum E2E-Hauptmann), „Beobachter“ ohne Recht.
 */
test.describe('03.3 Beförderungen', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('vormerken, zurückziehen, ablehnen mit Begründung, aufheben', async ({ page }, info) => {
    await reset('reviewer', info)
    await reset('promotee', info)
    const name = who('promotee', info).callsign
    await login(page, 'reviewer', info)
    await page.goto('/portal')
    if (info.project.name !== 'mobile') {
      await page.getByRole('link', { name: /Beförderungen/ }).first().click()
      await expect(page).toHaveURL(/\/portal\/befoerderungen/)
    }
    else await page.goto('/portal/befoerderungen')
    await page.getByTestId('promo-search').fill(name)
    const row = page.locator(`[data-testid="promo-row"][data-member="${name}"]`)
    await expect(row).toContainText('E2E-Hauptmann')
    await expect(row).toContainText('BEFÖRDERUNG FÄLLIG')

    await row.getByTestId('promo-plan').click({ timeout: 8000 })
    await page.getByTestId('promo-filter-plan').click()
    await expect(row.getByTestId('promo-planned')).toBeVisible()
    await row.getByTestId('promo-withdraw').click()
    await page.getByTestId('promo-filter-act').click()
    await expect(row.getByTestId('promo-plan')).toBeVisible()

    await row.getByTestId('promo-reject').click()
    await page.getByTestId('promo-reject-confirm').click()
    await expect(page.getByText('Bitte eine Begründung angeben.').first()).toBeVisible()
    await page.getByTestId('promo-reject-reason').fill('Erst nach dem Führungsgespräch')
    await page.getByTestId('promo-reject-confirm').click()
    await expect(row).toHaveCount(0)
    await page.getByTestId('promo-filter-rej').click()
    await expect(row.getByTestId('promo-rejection-text')).toContainText('Erst nach dem Führungsgespräch')
    await row.getByTestId('promo-clear').click()
    await expect(row).toHaveCount(0)
  })

  test('ohne Recht kein Menüpunkt und keine Daten', async ({ page }, info) => {
    await reset('onlooker', info)
    await login(page, 'onlooker', info)
    await page.goto('/portal')
    await expect(page.getByRole('link', { name: /Beförderungen/ })).toHaveCount(0)
    const res = await page.request.get('/api/promotions/overview')
    expect(res.status()).toBe(403)
  })
})

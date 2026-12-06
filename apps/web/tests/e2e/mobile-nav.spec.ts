import { expect, test } from '@playwright/test'
import { hasDb, login, reset } from './support/login.ts'

/* Handy: Navigation eingeklappt hinter dem Menüknopf (Portal und öffentliche Seite) */
test.describe('Navigation auf dem Handy', () => {
  test.skip(({ isMobile }) => !isMobile, 'nur im Handy-Lauf')

  test('Landingpage: Menü ist eingeklappt und öffnet sich per Knopf', async ({ page }) => {
    await page.goto('/')
    const toggle = page.getByTestId('site-menu-toggle')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator('#site-menu').getByRole('link', { name: 'Member-Login' })).toBeHidden()
    await expect(async () => {
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 })
    }).toPass()
    await expect(page.locator('#site-menu').getByRole('link', { name: 'Member-Login' })).toBeVisible()
  })

  test('Portal: Seitenleiste eingeklappt, öffnet per Knopf und schließt beim Seitenwechsel', async ({ page }, info) => {
    test.skip(!hasDb, 'braucht DATABASE_URL')
    await reset('active', info)
    await login(page, 'active', info)
    await expect(page).toHaveURL(/\/portal$/)
    const nav = page.getByRole('navigation', { name: 'Portal-Navigation' })
    const toggle = page.getByTestId('menu-toggle')
    await expect(nav.getByRole('link', { name: /Mitglieder$/ })).toBeHidden()
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeInViewport()

    await expect(async () => {
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 })
    }).toPass()
    await expect(nav.getByRole('link', { name: /Mitglieder$/ })).toBeVisible()
    // Esc schließt
    await page.keyboard.press('Escape')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(nav.getByRole('link', { name: /Mitglieder$/ })).toBeHidden()

    await toggle.click()
    await nav.getByRole('link', { name: /Mitglieder$/ }).click()
    await expect(page).toHaveURL(/\/portal\/mitglieder$/)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(nav.getByRole('link', { name: /Mitglieder$/ })).toBeHidden()
  })
})

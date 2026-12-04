import { expect, test } from '@playwright/test'

test('Landingpage zeigt Hero und Member-Login', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/EUDEF/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/European Defence Force/i)
  await expect(page.getByRole('link', { name: 'Member-Login' })).toBeVisible()
})

test('Portal zeigt Seitenleiste mit den Menüpunkten für alle', async ({ page }) => {
  await page.goto('/portal')
  const nav = page.getByRole('navigation', { name: 'Portal' })
  for (const label of ['Dashboard', 'Missionen', 'Mitglieder', 'Organigramm', 'Mein Profil', 'Lexikon & Technik', 'Modset', 'Changelog']) {
    await expect(nav.getByRole('link', { name: label })).toBeVisible()
  }
  // Ohne Rechte ausgeblendet, nicht deaktiviert
  await expect(nav.getByRole('link', { name: 'Adminpanel' })).toHaveCount(0)
  await expect(nav.getByRole('link', { name: 'Meine Vorlagen' })).toHaveCount(0)
  await expect(nav.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
})

test('Health-Check meldet die Datenbank', async ({ page, request }) => {
  const res = await request.get('/api/health')
  expect(res.ok()).toBe(true)
  const body = await res.json()
  expect(body.status).toBe('ok')
  // In der CI läuft MySQL als Service; ohne Datenbank meldet der Check "error" statt abzustürzen.
  expect(['ok', 'error']).toContain(body.database)
  if (process.env.CI) expect(body.database).toBe('ok')

  await page.goto('/portal')
  await expect(page.getByTestId('db-status')).toContainText(body.database === 'ok' ? 'verbunden' : 'nicht erreichbar')
})

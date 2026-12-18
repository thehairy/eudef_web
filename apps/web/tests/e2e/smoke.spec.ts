import { expect, test } from '@playwright/test'
import { hasDb } from './support/login.ts'
import { E2E_LANDING_DLC, E2E_MISSION } from './support/seed.ts'

test('Landingpage zeigt Hero, Member-Login und Inhalte', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/EUDEF/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/European Defence Force/i)
  await expect(page.getByRole('link', { name: 'Member-Login' }).first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Unser Konzept' })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Flüssige Events/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Impressum' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Datenschutz' })).toBeVisible()
})

test('Landingpage wird auf dem Server gerendert', async ({ request }) => {
  const html = await (await request.get('/')).text()
  expect(html).toContain('European Defence Force')
  expect(html).toContain('Unser Konzept')
})

test('Nächste Einsätze live aus dem Portal', async ({ page }) => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  await page.goto('/')
  const card = page.getByTestId('missions').getByRole('article').filter({ hasText: E2E_MISSION })
  await expect(card).toBeVisible()
  await expect(card).toContainText('HAUPTEVENT')
  await expect(card).toContainText('Tanoa')
  await expect(card).toContainText('1 / 2 belegt')
  // DLC-Hinweis; Gäste kommen über „Einsatz ansehen“ zur Gastansicht (Mitglieder: „Zum Briefing & Slotten“)
  await expect(card).toContainText(`${E2E_LANDING_DLC.toUpperCase()} NÖTIG`)
  await card.getByRole('link', { name: 'Einsatz ansehen' }).click()
  await expect(page).toHaveURL(/\/einsatz\/\d+$/)
  await expect(page.getByTestId('guest-title')).toHaveText(E2E_MISSION)
})

test('Impressum und Datenschutz sind erreichbar', async ({ page }) => {
  await page.goto('/impressum')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Impressum/i)
  await page.goto('/datenschutz')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Datenschutz/i)
  await expect(page.getByRole('heading', { name: /Anmeldung mit Discord/ })).toBeVisible()
  await expect(page.getByText('Widerspruchsrecht (Art. 21 DSGVO)')).toBeVisible()
  // Ohne NUXT_PUBLIC_LEGAL_* bleiben beide Seiten als Entwurf markiert
  await expect(page.getByTestId('legal-draft')).toBeVisible()
})

test('Health-Check meldet Datenbank und Hintergrund-Jobs', async ({ request }) => {
  const res = await request.get('/api/health')
  const body = await res.json()
  expect(['ok', 'error']).toContain(body.database)
  expect(body.jobs.map((j: { name: string }) => j.name)).toEqual(['missions:autoassign', 'missions:close', 'discord:outbox', 'push:send', 'discord:roles', 'discord:missions', 'bingo:tick', 'arma:sync', 'teamspeak:sync', 'status:check', 'aar:reminders', 'training:grants', 'skilltree:milestones', 'skilltree:revocations', 'skilltree:reports', 'changelog:tick', 'wishes:ship', 'sanctions:decay', 'privacy:retention', 'gallery:trash', 'uploads:prune', 'status:prune', 'errors:prune', 'db:snapshot', 'db:log-prune', 'arma:reconcile', 'credits:holds', 'credits:reconcile', 'credits:milestones', 'credits:monthly', 'credits:deposits', 'shop:tick', 'credits:verify', 'presence:tick', 'dev:view-as'])
  // 503 nur bei Datenbankfehler oder überfälligem Job
  expect(res.ok()).toBe(body.status === 'ok')
  if (process.env.CI) expect(body.status).toBe('ok')
})

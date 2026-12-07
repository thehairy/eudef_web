import { expect, test } from '@playwright/test'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'

/**
 * Entwicklerportal › 04 Jobs. Der gebaute Server gibt den Takt selbst (Nitro-Task jede Minute), die Jobs laufen also
 * auch während der Tests. „Jetzt ausführen“ nur an Jobs, die ohne äußere Dienste nur die Datenbank ansehen:
 * bingo:tick im Desktop-Lauf, training:grants im Handy-Lauf, damit sich beide Läufe nicht um dieselbe Sperre streiten.
 */
test.describe('Entwicklerportal › Jobs', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  // Eine Person für alle Tests: nacheinander, sonst meldet reset() die anderen ab
  test.describe.configure({ mode: 'serial' })

  test('listet alle Jobs mit Takt und führt einen von Hand aus', async ({ page }, info) => {
    await reset('jobber', info)
    await login(page, 'jobber', info)
    await page.goto('/entwickler/jobs')
    await expect(page.getByRole('heading', { name: 'Jobs' })).toBeVisible()
    await expect(page.getByTestId('jobs-tick')).toBeVisible()

    // Alle Jobs aus server/lib/jobs.ts (die Zahl wächst mit neuen Jobs)
    const rows = page.getByTestId('job-row')
    await expect(rows.first()).toBeVisible()
    expect(await rows.count()).toBeGreaterThanOrEqual(18)
    const row = (name: string) => page.locator(`[data-testid="job-row"][data-job="${name}"]`)
    await expect(row('discord:outbox')).toContainText('Discord-Nachrichten verschicken')
    await expect(row('discord:outbox')).toContainText('jede Minute')
    await expect(row('skilltree:reports')).toContainText('alle 5 min')
    // Tagesjobs in Berliner Zeit (03:15 UTC = 04:15 im Winter, 05:15 im Sommer)
    await expect(row('sanctions:decay')).toContainText(/täglich 0[45]:15/)

    const name = variantOf(info.project.name) === 1 ? 'bingo:tick' : 'training:grants'
    await row(name).getByTestId('job-run').click()
    await expect(page.getByText(`${name}: ok in`, { exact: false }).first()).toBeVisible({ timeout: 20_000 })

    // Verlauf: der Lauf von Hand steht als Balken im Streifen
    await row(name).getByText(name, { exact: true }).click()
    const detail = page.getByTestId('job-detail')
    await expect(detail).toBeVisible()
    await expect(detail.getByTestId('job-bars').locator('[title*="von Hand"]').first()).toBeAttached()
  })

  test('Übersicht zeigt die Kachel Jobs', async ({ page }, info) => {
    await reset('jobber', info)
    await login(page, 'jobber', info)
    await page.goto('/entwickler')
    await expect(page.getByTestId('dev-tile').filter({ hasText: /^Jobs/ })).toContainText(/\d+\/\d{2}/)
    const nav = page.getByRole('navigation', { name: 'Entwicklerportal-Navigation' })
    if (variantOf(info.project.name) === 1) await expect(nav.getByRole('link', { name: /Jobs/ })).toBeVisible()
  })

  test('Mitglieder ohne Superuser bekommen 403', async ({ page }, info) => {
    await reset('jobwatcher', info)
    await login(page, 'jobwatcher', info)
    expect((await page.request.get('/api/dev/jobs')).status()).toBe(403)
    expect((await page.request.post('/api/dev/jobs/run', { data: { name: 'bingo:tick' } })).status()).toBe(403)
  })
})

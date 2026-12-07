import { expect, test } from '@playwright/test'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'

/**
 * Entwicklerportal › 02 Deploy. Die GitHub-Attrappe (tests/e2e/support/discord-mock.ts) liefert: Deploy-PR #6 ist live
 * (das Portal läuft laut EUDEF_BUILD mit seinem Merge-Commit), #3 ist in main gemergt und wartet (mit Migration
 * 0099_kachel), der Deploy-PR #9 ist offen und hat grüne Checks. Mergen antwortet die Attrappe nur, ohne Stand zu ändern.
 */
test.describe('Entwicklerportal › Deploy', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  // Eine Person für alle Tests: nacheinander, sonst meldet reset() die anderen ab
  test.describe.configure({ mode: 'serial' })

  test('Weg ins Live-Portal, wartende PRs, laufender Stand und Verlauf', async ({ page }, info) => {
    await reset('deployer', info)
    await login(page, 'deployer', info)
    await page.goto('/entwickler/deploy')
    await expect(page.getByRole('heading', { name: 'Deploy' })).toBeVisible()

    const steps = page.getByTestId('deploy-step')
    await expect(steps).toHaveCount(5)
    await expect(steps.nth(0)).toContainText('1 PR seit #6')
    await expect(steps.nth(1)).toContainText('#9 offen · Checks grün')
    await expect(steps.nth(1)).toHaveAttribute('data-state', 'ok')
    await expect(steps.nth(2)).toContainText('nach dem Mergen')
    await expect(steps.nth(4)).toContainText('#6 läuft seit')

    const waiting = page.getByTestId('deploy-waiting-pull')
    await expect(waiting).toHaveCount(1)
    await expect(waiting.first()).toContainText('Testseite: neue Kachel')
    await expect(waiting.first().getByTestId('deploy-migration')).toHaveText(/0099_kachel/)

    await expect(page.getByTestId('deploy-live-number')).toHaveText('#6')
    await expect(page.getByTestId('deploy-live')).toContainText('Musterliste sortierbar')
    const rows = page.getByTestId('deploy-history-row')
    await expect(rows).toHaveCount(2)
    await expect(rows.first()).toContainText('#6')
    await expect(rows.first()).toContainText('#2')
    await expect(rows.first()).toContainText('Live')
    await expect(rows.nth(1)).toContainText('#1')

    // Seitenleiste: Zähler an 02 Deploy; Kopfzeile mit dem Deploy-Stand (nur breit)
    if (variantOf(info.project.name) === 1) {
      const nav = page.getByRole('navigation', { name: 'Entwicklerportal-Navigation' })
      await expect(nav.getByRole('link', { name: /Deploy/ }).getByTestId('nav-count')).toHaveText('1')
      await expect(page.getByTestId('dev-env')).toContainText('LIVE #6')
      await expect(page.getByTestId('dev-env')).toContainText('Deploy-PR #9 offen')
    }
  })

  test('Mergen fragt nach der Datenbank-Sicherung, wenn eine Migration mitkommt', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'nur im Desktop-Lauf')
    await reset('deployer', info)
    await login(page, 'deployer', info)
    await page.goto('/entwickler/deploy')
    await page.getByTestId('deploy-merge').click()
    const dialog = page.getByTestId('deploy-dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('#3 Testseite: neue Kachel')
    await expect(dialog.getByTestId('deploy-submit')).toBeDisabled()
    await dialog.getByTestId('deploy-backup').check()
    await dialog.getByTestId('deploy-submit').click()
    await expect(page.getByText('Gemergt. Der Workflow baut jetzt das Paket', { exact: false }).first()).toBeVisible()
    await expect(dialog).toHaveCount(0)
  })

  test('Übersicht zeigt Live-Stand und wartende PRs', async ({ page }, info) => {
    await reset('deployer', info)
    await login(page, 'deployer', info)
    await page.goto('/entwickler')
    await expect(page.getByTestId('dev-tile').filter({ hasText: /^Live/ })).toContainText('#6')
    await expect(page.getByTestId('dev-tile').filter({ hasText: 'Wartet auf Deploy' })).toContainText('1 PR')
    await expect(page.getByTestId('dev-todo').filter({ hasText: 'PR wartet auf den Deploy' })).toContainText('Deploy-PR #9 ist offen')
  })

  test('Mitglieder ohne Superuser kommen nicht hinein', async ({ page }, info) => {
    await reset('deploywatcher', info)
    await login(page, 'deploywatcher', info)
    const res = await page.request.get('/api/dev/deploy')
    expect(res.status()).toBe(403)
  })
})

import { expect, test } from '@playwright/test'
import { E2E_OWN_GH_TOKEN, variantOf } from './support/fixtures.ts'
import { allowDbWriters } from './support/db-writers.ts'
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

  test('Weg ins Live-Portal, PRs in Offen / Wird deployt / Live und Verlauf', async ({ page }, info) => {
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
    await expect(page.getByTestId('deploy-waiting')).toContainText('im Deploy-PR #9')

    // Kein Deploy unterwegs: #6 läuft, nach #6 ist nichts in netcup gemergt
    await expect(page.getByTestId('deploy-deploying')).toContainText('Gerade läuft kein Deploy')
    await expect(page.getByTestId('deploy-deploying-pull')).toHaveCount(0)

    await expect(page.getByTestId('deploy-live-number')).toHaveText('#6')
    await expect(page.getByTestId('deploy-live-pull').filter({ hasText: 'Musterliste sortierbar' })).toHaveCount(1)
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
    await allowDbWriters()
    await login(page, 'deployer', info)
    await page.goto('/entwickler/deploy')
    await page.getByTestId('deploy-merge').click()
    const dialog = page.getByTestId('deploy-dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('#3 Testseite: neue Kachel')
    await expect(dialog.getByTestId('deploy-submit')).toBeDisabled()
    // Sicherung im Dialog herunterladen: Datei kommt vollständig, der Haken setzt sich selbst
    const download = page.waitForEvent('download')
    await dialog.getByTestId('db-backup-button').click()
    expect((await download).suggestedFilename()).toMatch(/^eudef-portal-\d{8}-\d{4}\.sql\.gz$/)
    await expect(dialog.getByTestId('db-backup-done')).toBeVisible()
    await expect(dialog.getByTestId('deploy-backup')).toBeChecked()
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

  test('Eigenes GitHub-Token: prüfen, verschlüsselt speichern, beim Mergen nutzen, entfernen', async ({ page }, info) => {
    await reset('deployer', info)
    await login(page, 'deployer', info)
    await page.request.delete('/api/dev/deploy/token')
    await page.goto('/entwickler/deploy')
    const card = page.getByTestId('deploy-token')
    await expect(card.getByTestId('deploy-token-state')).toHaveText('Keins hinterlegt')
    await expect(card).toContainText('NUXT_GITHUB_TOKEN')

    // Token, das GitHub nicht kennt, wird nicht gespeichert
    await card.getByTestId('deploy-token-edit').click()
    await card.getByTestId('deploy-token-input').fill('unbekannt-unbekannt-unbekannt')
    await card.getByTestId('deploy-token-save').click()
    await expect(page.getByText('GitHub kennt dieses Token nicht').first()).toBeVisible()
    await expect(card.getByTestId('deploy-token-state')).toHaveText('Keins hinterlegt')

    await card.getByTestId('deploy-token-input').fill(E2E_OWN_GH_TOKEN)
    await card.getByTestId('deploy-token-save').click()
    await expect(page.getByText('Token gespeichert (GitHub: muster-dev).').first()).toBeVisible()
    await expect(card.getByTestId('deploy-token-state')).toContainText('muster-dev')
    await expect(card).toContainText('mit deinem Token')

    // Das Token kommt nie zurück in den Browser
    const tokenInfo = await (await page.request.get('/api/dev/deploy/token')).text()
    expect(tokenInfo).toContain('muster-dev')
    expect(tokenInfo).not.toContain(E2E_OWN_GH_TOKEN)
    const state = await (await page.request.get('/api/dev/deploy')).json() as { writeToken: { source: string, ownLogin: string } }
    expect(state.writeToken).toEqual({ source: 'own', ownLogin: 'muster-dev' })

    // Mergen läuft mit dem eigenen Token (die Attrappe antwortet dann mit einem anderen Merge-Commit)
    const merged = await page.request.post('/api/dev/deploy', { data: { op: 'merge', number: 9, backup: true } })
    expect(merged.status()).toBe(200)
    expect((await merged.json() as { sha: string }).sha).toMatch(/^c0/)

    await card.getByTestId('deploy-token-delete').click()
    await expect(page.getByText('Eigenes Token entfernt.').first()).toBeVisible()
    await expect(card.getByTestId('deploy-token-state')).toHaveText('Keins hinterlegt')
    const after = await page.request.post('/api/dev/deploy', { data: { op: 'merge', number: 9, backup: true } })
    expect((await after.json() as { sha: string }).sha).toMatch(/^c9/)
  })

  test('Mitglieder ohne Superuser kommen nicht hinein', async ({ page }, info) => {
    await reset('deploywatcher', info)
    await login(page, 'deploywatcher', info)
    const res = await page.request.get('/api/dev/deploy')
    expect(res.status()).toBe(403)
    expect((await page.request.get('/api/dev/deploy/token')).status()).toBe(403)
    expect((await page.request.put('/api/dev/deploy/token', { data: { token: E2E_OWN_GH_TOKEN } })).status()).toBe(403)
  })
})

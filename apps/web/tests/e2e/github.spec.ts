import { expect, test } from '@playwright/test'
import { hasDb, login, reset } from './support/login.ts'

/**
 * 07.1 GitHub-Changelog: nur Superuser sehen Menüpunkt und Commits. Die Commits kommen aus der GitHub-Attrappe
 * (tests/e2e/support/discord-mock.ts, Repo muster/portal); der neueste fehlt dem ausgerollten Zweig.
 */
test.describe('GitHub-Changelog', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Superuser sieht Commits nach Tagen, PR-Links und „noch nicht live“', async ({ page }, info) => {
    await reset('coder', info)
    await login(page, 'coder', info)
    await page.goto('/portal/changelog')
    const nav = page.getByRole('navigation', { name: 'Portal-Navigation' })
    await nav.getByRole('link', { name: /GitHub-Changelog/ }).click()
    await expect(page).toHaveURL(/\/portal\/changelog\/github$/)
    await expect(page.getByRole('heading', { name: 'GitHub-Changelog' })).toBeVisible()

    await expect(page.getByTestId('github-day')).toHaveCount(3)
    const commits = page.getByTestId('github-commit')
    await expect(commits).toHaveCount(3)
    await expect(commits.first()).toContainText('Testseite: neue Kachel')
    await expect(commits.first()).toContainText('Noch nicht live')
    await expect(commits.first().getByRole('link', { name: '#3' })).toHaveAttribute('href', 'https://github.com/muster/portal/pull/3')
    await expect(commits.nth(1)).not.toContainText('Noch nicht live')
    await expect(page.getByTestId('github-pending')).toContainText('1')

    // Beschreibung ohne Trailer, Suche über die geladenen Commits
    await commits.first().getByText('Beschreibung').click()
    await expect(commits.first()).toContainText('Kachel zeigt jetzt die Anzahl.')
    await expect(commits.first()).not.toContainText('Co-authored-by')
    await page.getByTestId('github-search').fill('sortierbar')
    await expect(commits).toHaveCount(1)
    await expect(page.getByTestId('github-more')).toHaveCount(0)
  })

  test('Mitglieder ohne Superuser sehen weder Menüpunkt noch Commits', async ({ page }, info) => {
    await reset('bystander', info)
    await login(page, 'bystander', info)
    await page.goto('/portal/changelog')
    await expect(page.getByRole('navigation', { name: 'Portal-Navigation' }).getByRole('link', { name: /GitHub-Changelog/ })).toHaveCount(0)
    await page.goto('/portal/changelog/github')
    await expect(page.getByTestId('github-error')).toContainText('Nur für Superuser')
    await expect(page.getByTestId('github-commit')).toHaveCount(0)
    expect((await page.request.get('/api/github/commits')).status()).toBe(403)
  })
})

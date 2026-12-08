import { expect, test } from '@playwright/test'
import { eq, inArray, like, schema } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * 07 Changelog (Patchnotes): Ausgaben schreiben und veröffentlichen (07.1 Redaktion), lesen mit Filtern und
 * „seit deinem letzten Besuch“; Eingang aus GitHub und die Brücke aus dem Entwicklerportal (03 GitHub). Die PRs kommen aus der GitHub-Attrappe
 * (Repo muster/portal): #2 hat einen Abschnitt „Für Mitglieder“, #3 eine Migration, #7/#8 sind offen, #10 liegt im Stack auf #8.
 */
const url = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!

async function withDb<T>(fn: (db: ReturnType<typeof openDb>['db']) => Promise<T>): Promise<T> {
  const { db, pool } = openDb(url())
  try {
    return await fn(db)
  }
  finally {
    await pool.end()
  }
}

test.describe('Changelog', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Ausgabe schreiben, veröffentlichen und als Mitglied neu sehen, filtern und suchen', async ({ browser }, info) => {
    const title = `E2E-Ausgabe ${variantOf(info.project.name)}-${Date.now().toString(36)}`
    await reset('newsreader', info)
    await reset('chronist', info)
    const readerCtx = await browser.newContext(info.project.use)
    const reader = await readerCtx.newPage()
    await login(reader, 'newsreader', info)
    await reader.goto('/portal/changelog')
    await expect(reader.getByRole('heading', { name: 'Changelog', level: 1 })).toBeVisible()
    await expect(reader.getByTestId('changelog-editor-link')).toHaveCount(0)
    expect((await reader.request.get('/api/admin/changelog')).status()).toBe(403)
    // Besuch ist vermerkt, bevor die neue Ausgabe erscheint
    await expect.poll(async () => (await (await reader.request.get('/api/changelog')).json()).seenAt).not.toBeNull()

    const ctx = await browser.newContext(info.project.use)
    const page = await ctx.newPage()
    await login(page, 'chronist', info)
    await page.goto('/portal/changelog')
    await page.getByTestId('changelog-editor-link').click()
    await expect(page).toHaveURL(/\/portal\/changelog\/redaktion/)
    await page.getByTestId('changelog-create').click()
    const editor = page.getByTestId('changelog-editor')
    await expect(page).toHaveURL(/id=\d+/)
    await expect(editor.getByTestId('changelog-title')).toHaveValue('Neue Ausgabe')
    await editor.getByTestId('changelog-title').fill(title)
    await editor.getByTestId('changelog-summary').fill('Kurz zusammengefasst.')
    await editor.getByTestId('changelog-add-item').click()
    const item = editor.getByTestId('changelog-edit-item').first()
    await item.getByLabel('Art').selectOption('fixed')
    await item.getByLabel('Bereich').fill('Missionen')
    await item.getByTestId('changelog-item-text').fill('**Briefing** geht wieder, siehe [Konto](/portal/konto)')
    await editor.getByTestId('changelog-add-item').click()
    const second = editor.getByTestId('changelog-edit-item').nth(1)
    await second.getByTestId('changelog-item-text').fill('Nur für die Verwaltung')
    await second.getByLabel('Sichtbar für').selectOption('admin')
    await editor.getByTestId('changelog-save').click()
    await expect(page.getByText('Ungespeicherte Änderungen')).toHaveCount(0)

    const pub = page.getByTestId('changelog-publish')
    await pub.getByLabel(/Glocke/).uncheck()
    await pub.getByTestId('changelog-publish-button').click()
    await expect(pub).toContainText('Veröffentlicht')
    await expect(pub).toContainText(/Ausgabe \d{4}\.\d{2}-\d+/)

    // Mitglied: neu seit dem letzten Besuch, nur Punkte für alle, Formatierung
    await reader.goto('/portal/changelog')
    await expect(reader.getByTestId('changelog-unread')).toBeVisible()
    const entry = reader.getByTestId('changelog-entry').filter({ hasText: title })
    await expect(entry).toContainText('Neu für dich')
    await expect(entry).toContainText('Kurz zusammengefasst.')
    await expect(entry.getByTestId('changelog-item')).toHaveCount(1)
    await expect(entry.getByTestId('changelog-item')).toContainText('Behoben')
    await expect(entry.locator('strong', { hasText: 'Briefing' })).toBeVisible()
    await expect(entry.getByRole('link', { name: 'Konto' })).toHaveAttribute('href', '/portal/konto')
    await expect(entry).not.toContainText('Nur für die Verwaltung')

    await reader.getByRole('button', { name: 'Verbessert', exact: true }).click()
    await expect(reader.getByTestId('changelog-entry').filter({ hasText: title })).toHaveCount(0)
    await reader.getByRole('button', { name: 'Behoben', exact: true }).click()
    await expect(reader.getByTestId('changelog-entry').filter({ hasText: title })).toHaveCount(1)
    await reader.getByTestId('changelog-search').fill('gibt es nicht xyz')
    await expect(reader.getByTestId('changelog-entry')).toHaveCount(0)
    await readerCtx.close()

    // Aufräumen über die Redaktion: zurück zum Entwurf, dann löschen
    await page.getByTestId('changelog-back-to-draft').click()
    await expect(page.getByTestId('changelog-publish-button')).toBeVisible()
    await page.getByRole('button', { name: 'Ausgabe löschen' }).click()
    await page.getByTestId('changelog-delete').click()
    await expect(page.getByTestId('changelog-list-entry').filter({ hasText: title })).toHaveCount(0)
    await ctx.close()
  })

  test('Eingang aus GitHub: abgleichen, übernehmen, intern; 07.1 mit offenen PRs, Umfang, Migration und Übernahme', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Den Eingang gibt es nur einmal: nur im Desktop-Lauf ändern')
    test.setTimeout(60_000)
    await withDb(async (db) => {
      await db.delete(schema.changelogPr).where(inArray(schema.changelogPr.number, [1, 2, 3]))
      await db.delete(schema.changelogEntry).where(like(schema.changelogEntry.title, 'E2E-Eingang%'))
      await db.insert(schema.setting).values({ key: 'changelog.inboxSince', value: '2000-01-01T00:00:00.000Z' })
        .onDuplicateKeyUpdate({ set: { value: '2000-01-01T00:00:00.000Z' } })
    })
    await reset('scribe', info)
    await login(page, 'scribe', info)
    await page.goto('/portal/changelog/redaktion')
    // Eigener Entwurf als Ziel, damit nichts in fremde Entwürfe gerät
    await page.getByTestId('changelog-create').click()
    await expect(page.getByTestId('changelog-editor').getByTestId('changelog-title')).toHaveValue('Neue Ausgabe')
    await page.getByTestId('changelog-editor').getByTestId('changelog-title').fill('E2E-Eingang Ziel')
    await page.getByTestId('changelog-save').click()
    await expect(page.getByTestId('changelog-list-entry').filter({ hasText: 'E2E-Eingang Ziel' })).toBeVisible()
    await page.getByTestId('changelog-open-inbox').click()

    const inbox = page.getByTestId('changelog-inbox')
    await inbox.getByRole('button', { name: 'Jetzt abgleichen' }).click()
    const pr2 = inbox.getByTestId('inbox-pr').filter({ hasText: '#2' })
    await expect(pr2).toContainText('Für Mitglieder')
    await expect(pr2.getByTestId('inbox-text')).toHaveValue('Die Musterliste lässt sich jetzt sortieren.')
    await expect(pr2.getByLabel('Art')).toHaveValue('improved')
    await expect(pr2.getByLabel('Bereich')).toHaveValue('Mitglieder')
    await pr2.getByTestId('inbox-take').click()
    await expect(inbox.getByTestId('inbox-pr').filter({ hasText: '#2' })).toHaveCount(0)
    await expect(inbox.getByTestId('inbox-decided').filter({ hasText: '#2' })).toContainText('E2E-Eingang Ziel')
    await inbox.getByTestId('inbox-pr').filter({ hasText: '#1' }).getByTestId('inbox-internal').click()
    await expect(inbox.getByTestId('inbox-decided').filter({ hasText: '#1' })).toContainText('Intern')

    // Der Entwurf hat den Punkt mit PR-Nummer
    await page.getByRole('tab', { name: 'Ausgaben' }).click()
    await page.getByTestId('changelog-list-entry').filter({ hasText: 'E2E-Eingang Ziel' }).click()
    const item = page.getByTestId('changelog-edit-item').first()
    await expect(item.getByTestId('changelog-item-text')).toHaveValue('Die Musterliste lässt sich jetzt sortieren.')
    await expect(item.getByRole('link', { name: '#2' })).toHaveAttribute('href', 'https://github.com/muster/portal/pull/2')

    // Weitere Änderung verknüpfen: Suche über alle Repos, Haken setzen, speichern
    await item.getByTestId('changelog-link').click()
    const dlg = page.getByTestId('link-dialog')
    await dlg.getByTestId('link-search').fill('Erster Stand')
    await expect(dlg.getByTestId('link-row')).toHaveCount(1)
    await dlg.getByTestId('link-row').getByRole('checkbox').check()
    await dlg.getByTestId('link-apply').click()
    await expect(dlg).toHaveCount(0)
    await expect(item.getByTestId('changelog-ref')).toHaveCount(2)
    await expect(item.getByRole('link', { name: '#1' })).toBeVisible()
    await page.getByTestId('changelog-save').click()
    await expect(page.getByTestId('changelog-save')).toBeDisabled()

    // Entwicklerportal › 03 GitHub: offene PRs, Umfang, Migration, Stand im Changelog, Übernahme
    await page.goto('/entwickler/github')
    const open = page.getByTestId('github-open')
    // #10 zielt auf den Zweig von #8; beide stehen als Stack-Block oben, oberster PR zuerst
    await expect(open.getByTestId('github-open-pull')).toHaveCount(3)
    await expect(open.getByTestId('github-stack-head')).toHaveText(/Stack #11 · 2 PRs/i)
    await expect(open.getByTestId('github-open-pull').nth(0)).toContainText('Kachel-Farben: Legende')
    await expect(open.getByTestId('github-open-pull').nth(0).getByTestId('github-stack')).toHaveText(/Stack 2\/2/i)
    await expect(open.getByTestId('github-open-pull').nth(1)).toContainText('Kachel-Farben prüfen')
    await expect(open.getByTestId('github-open-pull').nth(1).getByTestId('github-stack')).toHaveText(/Stack 1\/2/i)
    await expect(open.getByTestId('github-open-pull').filter({ hasText: 'Neue Testseite im Bau' })).toContainText('In Arbeit')
    await expect(open.getByTestId('github-open-pull').filter({ hasText: 'Kachel-Farben prüfen' })).toContainText('Im Test')
    await expect(open).not.toContainText('Deploy main')
    const pulls = page.getByTestId('github-pull')
    await expect(pulls.filter({ hasText: 'Testseite: neue Kachel' }).getByTestId('github-migration')).toHaveText('DB 0099')
    await expect(pulls.filter({ hasText: 'Testseite: neue Kachel' }).getByTestId('github-size')).toContainText('+30')
    await expect(pulls.filter({ hasText: 'Musterliste sortierbar' }).getByTestId('github-in-changelog')).toContainText('Im Changelog-Entwurf')
    // #1 war intern, ist jetzt aber verknüpft und gilt damit als übernommen
    await expect(pulls.filter({ hasText: 'Erster Stand' }).getByTestId('github-in-changelog')).toContainText('Im Changelog-Entwurf')
    await page.getByTestId('github-filter-migration').click()
    await expect(pulls).toHaveCount(1)
    await expect(pulls.first()).toContainText('Testseite: neue Kachel')
    await pulls.first().getByTestId('github-take').click()
    await expect(pulls.first().getByTestId('github-in-changelog')).toBeVisible()
    await page.getByTestId('github-filter-nochangelog').click()
    await expect(pulls).toHaveCount(0)

    await withDb(async (db) => {
      await db.delete(schema.changelogPr).where(inArray(schema.changelogPr.number, [1, 2, 3]))
      await db.delete(schema.changelogEntry).where(like(schema.changelogEntry.title, 'E2E-Eingang%'))
      await db.delete(schema.setting).where(eq(schema.setting.key, 'changelog.inboxSince'))
    })
  })
})

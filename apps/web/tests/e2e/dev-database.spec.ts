import { expect, test } from '@playwright/test'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'

/**
 * Entwicklerportal › 06 Datenbank (Übersicht, Schema). Datagrid, SQL-Konsole und Protokoll: dev-dbtool.spec.ts. Die Test-Datenbank ist frisch migriert, also passt sie zum Code („N von N
 * eingespielt“). Tagesmessungen gibt es noch keine (oder zu wenige), deshalb sagt „Wachstum“, dass Messungen fehlen.
 * Das Kontingent ist eine globale Einstellung: nur im Desktop-Lauf ändern und am Ende wieder leeren.
 */
test.describe('Entwicklerportal › Datenbank', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  // Eine Person für alle Tests: nacheinander, sonst meldet reset() die anderen ab
  test.describe.configure({ mode: 'serial' })

  test('Übersicht, Schema › Migrationen und Größen, alte Reiter-Links', async ({ page }, info) => {
    await reset('dbkeeper', info)
    await login(page, 'dbkeeper', info)
    await page.goto('/entwickler/datenbank')
    await expect(page.getByRole('heading', { name: 'Datenbank' })).toBeVisible()
    await expect(page.getByTestId('db-connection')).toContainText('Nur lesen als')

    // Übersicht: Belegung je Bereich, Wachstum, Server, zuletzt gelaufene Abfragen
    await expect(page.getByTestId('db-usage')).toBeVisible()
    await expect(page.getByTestId('db-total')).toContainText(/\d+(,\d+)? (KB|MB|GB)/)
    await expect(page.getByTestId('db-area').first()).toBeVisible()
    await expect(page.getByTestId('db-growth-note')).toBeVisible()
    await expect(page.getByTestId('db-server')).toContainText('TABELLEN')
    await expect(page.getByTestId('db-log')).toContainText('ZULETZT')

    // Schema › Migrationen: alles aus dem Journal eingespielt, nichts übersprungen
    await page.getByTestId('db-tab-schema').click()
    await page.getByTestId('db-seg-migrationen').click()
    await expect(page).toHaveURL(/tab=schema.*seg=migrationen/)
    const count = page.getByTestId('db-mig-count')
    await expect(count).toHaveText(/^(\d+) von \1 eingespielt$/)
    const n = Number((await count.textContent())!.split(' ')[0])
    expect(n).toBeGreaterThan(50)
    await expect(page.getByTestId('db-mig-row')).toHaveCount(n)
    await expect(page.locator('[data-testid="db-mig-row"][data-state="applied"]')).toHaveCount(n)
    await expect(page.getByTestId('db-mig-row').last()).toContainText('0000')
    await expect(page.getByTestId('db-mig-skipped')).toHaveCount(0)

    // Schema › Größen: Liste, Suche, Sortierung
    await page.getByTestId('db-seg-groessen').click()
    const rows = page.getByTestId('db-table-row')
    await expect(rows.first()).toBeVisible()
    expect(await rows.count()).toBeGreaterThan(50)
    await page.getByTestId('db-table-search').fill('gallery_image')
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('Galerie')
    await page.getByTestId('db-table-search').fill('')
    await page.getByTestId('db-sort-name').click()
    await expect(page.getByRole('columnheader', { name: /Tabelle/ })).toHaveAttribute('aria-sort', 'ascending')
    await page.getByTestId('db-sort-name').click()
    await expect(page.getByRole('columnheader', { name: /Tabelle/ })).toHaveAttribute('aria-sort', 'descending')

    // Frühere Links auf die alten Reiter landen am neuen Ort
    await page.goto('/entwickler/datenbank?tab=tabellen')
    await expect(page).toHaveURL(/tab=schema.*seg=groessen/)
    await expect(page.getByTestId('db-table-row').first()).toBeVisible()
    await page.goto('/entwickler/datenbank?tab=migrationen')
    await expect(page.getByTestId('db-mig-count')).toBeVisible()
    await page.goto('/entwickler/datenbank?tab=speicher')
    await expect(page.getByTestId('db-usage')).toBeVisible()
  })

  test('Kontingent eintragen zeigt den Anteil, auch in der Übersicht', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'globale Einstellung, nur im Desktop-Lauf')
    await reset('dbkeeper', info)
    await login(page, 'dbkeeper', info)
    await page.goto('/entwickler/datenbank')

    await page.getByTestId('db-quota-edit').click()
    await page.getByTestId('db-quota-db').fill('102400')
    await page.getByTestId('db-quota-web').fill('')
    await page.getByTestId('db-quota-save').click()
    await expect(page.getByText('Kontingent gespeichert.').first()).toBeVisible()
    await expect(page.getByTestId('db-total')).toContainText('von 100 GB')
    await expect(page.getByTestId('db-total')).toContainText('%')

    await page.goto('/entwickler')
    const tile = page.getByTestId('dev-tile').filter({ hasText: 'Datenbank' })
    await expect(tile).toContainText('% von 100 GB')

    // Wieder leeren: ohne Kontingent „nicht hinterlegt“
    await page.goto('/entwickler/datenbank')
    await page.getByTestId('db-quota-edit').click()
    await page.getByTestId('db-quota-db').fill('')
    await page.getByTestId('db-quota-save').click()
    await expect(page.getByTestId('db-total')).toContainText('Kontingent nicht hinterlegt')
  })

  test('Mitglieder ohne Superuser kommen nicht hinein', async ({ page }, info) => {
    await reset('dbwatcher', info)
    await login(page, 'dbwatcher', info)
    expect((await page.request.get('/api/dev/database')).status()).toBe(403)
    expect((await page.request.put('/api/dev/database/quota', { data: { dbMb: 1, webMb: null } })).status()).toBe(403)
  })
})

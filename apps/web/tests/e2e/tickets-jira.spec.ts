import { expect, test } from '@playwright/test'
import { hasDb, login, reset, who } from './support/login.ts'

/**
 * 09 Tickets wie Jira: Schublade mit Checkliste und Presets, Verknüpfungen, Komponente und Labels; offene Pflichtpunkte
 * fragen beim Wechsel nach „Im Test“ nur nach. Board-Zeilen, Filter mit gespeichertem Filter, Liste und Backlog.
 * Erfundene Titel; die Tickets werden am Ende wieder gelöscht. Die Konfiguration bleibt unverändert (Standard).
 */
test.describe('Tickets wie Jira', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Checkliste, Verknüpfung, Filter, Liste und Backlog', async ({ page }, info) => {
    test.setTimeout(90_000)
    await reset('ticketboss', info)
    await login(page, 'ticketboss', info)
    const cs = who('ticketboss', info).callsign
    const mk = async (kind: 'bug' | 'wish', title: string) => {
      const r = await page.request.post('/api/admin/wishes', { data: { kind, title, body: 'Von Hand angelegt (E2E).' } })
      expect(r.ok()).toBeTruthy()
      return (await r.json()) as { id: number, key: string }
    }
    const a = await mk('bug', `Absturz beim Speichern ${cs}`)
    const b = await mk('wish', `Kalenderansicht ${cs}`)

    await page.goto(`/entwickler/tickets?t=${a.key}`)
    const drawer = page.getByTestId('wish-drawer')
    await expect(drawer.getByTestId('wish-drawer-key')).toHaveText(a.key)

    // Preset „Bugfix“ ergänzt die Checkliste, dazu ein eigener Punkt
    await drawer.getByTestId('ticket-preset-apply').selectOption('bugfix')
    const items = drawer.getByTestId('ticket-check-item')
    await expect(items).toHaveCount(6)
    await drawer.getByTestId('ticket-check-add').fill('Eigene Prüfung')
    await drawer.getByTestId('ticket-check-add').press('Enter')
    await expect(items).toHaveCount(7)
    await items.first().getByRole('checkbox').check()
    await expect(drawer.getByTestId('ticket-checklist-required')).toHaveText('3 Pflicht offen')

    // Komponente, Label, Verknüpfung mit dem zweiten Ticket
    await drawer.getByTestId('ticket-component').selectOption('missions')
    await drawer.getByTestId('ticket-label-add').fill('e2e')
    await drawer.getByTestId('ticket-label-add').press('Enter')
    await drawer.getByTestId('ticket-link-add').click()
    await drawer.getByTestId('ticket-link-search').fill(b.key)
    await drawer.getByTestId('ticket-link-hit').filter({ hasText: b.key }).click()
    const changes = drawer.getByTestId('wish-changes')
    await expect(changes).toContainText('Checkliste 1/7')
    await expect(changes).toContainText('Komponente')
    await expect(changes).toContainText(`Verknüpfen: hängt zusammen mit ${b.key}`)
    await drawer.getByTestId('wish-save').click()
    await expect(drawer.getByTestId('wish-entry').filter({ hasText: `Verknüpft: hängt zusammen mit ${b.key}` })).toBeVisible()
    await expect(drawer.getByTestId('wish-changes')).toHaveCount(0)

    // Nach „Im Test“ mit offenen Pflichtpunkten: Hinweis, Speichern geht trotzdem
    await drawer.getByTestId('wish-status').selectOption('test')
    await expect(drawer.getByTestId('ticket-open-required')).toContainText('Pflichtpunkte offen')
    await drawer.getByTestId('wish-save').click()
    await expect(drawer.getByTestId('wish-entry').filter({ hasText: 'offener Pflichtpunkte' })).toBeVisible()
    await expect(page.getByTestId('wish-col-test').getByTestId('wish-card').filter({ hasText: a.key })).toBeVisible()

    // Gegenrichtung im anderen Ticket
    await drawer.getByTestId('ticket-link').filter({ hasText: b.key }).getByRole('button', { name: new RegExp(`^${b.key} `) }).click()
    await expect(drawer.getByTestId('wish-drawer-key')).toHaveText(b.key)
    await expect(drawer.getByTestId('ticket-link').filter({ hasText: a.key })).toContainText('hängt zusammen mit')
    await drawer.getByRole('button', { name: 'Ticket schließen' }).click()
    await expect(drawer).toHaveCount(0)

    // Zeilen nach Komponente
    await page.getByRole('searchbox', { name: 'Suchen', exact: true }).fill(cs)
    await page.getByTestId('ticket-lanes-comp').click()
    await expect(page.getByTestId('ticket-lane').filter({ hasText: 'Missionen' })).toBeVisible()
    await expect(page.getByTestId('ticket-lane').filter({ hasText: 'Ohne Komponente' })).toBeVisible()
    await page.getByTestId('ticket-lanes-none').click()

    // Filter nach Label, als eigener Filter speichern und wieder anwenden
    const cards = page.getByTestId('wish-card')
    await expect(cards).toHaveCount(2)
    await page.getByTestId('ticket-filter-labels').click()
    await page.getByTestId('ticket-filter-labels-menu').getByRole('menuitemcheckbox', { name: '#e2e' }).getByRole('checkbox').check()
    await page.keyboard.press('Escape')
    await expect(cards).toHaveCount(1)
    await page.getByTestId('ticket-filter-save').click()
    await page.getByTestId('ticket-filter-name').fill(`Label e2e ${cs}`)
    await page.getByTestId('ticket-filter-name-save').click()
    await page.getByTestId('ticket-filter-clear').click()
    await expect(cards).toHaveCount(2)
    await page.getByTestId('ticket-saved-filters').click()
    const menu = page.getByTestId('ticket-saved-filters-menu')
    await menu.getByRole('menuitem', { name: `Label e2e ${cs}` }).click()
    await expect(cards).toHaveCount(1)
    await expect(page.getByTestId('ticket-filter-chip')).toContainText('Label = #e2e')
    await page.getByTestId('ticket-saved-filters').click()
    await menu.getByRole('button', { name: `Filter Label e2e ${cs} löschen` }).click()
    await expect(menu.getByRole('menuitem', { name: `Label e2e ${cs}` })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await page.getByTestId('ticket-filter-clear').click()

    // Liste und Backlog
    await page.getByTestId('ticket-tab-list').click()
    await expect(page).toHaveURL(/v=list/)
    await expect(page.getByTestId('ticket-list-row').filter({ hasText: a.key })).toBeVisible()
    await page.getByTestId('ticket-tab-backlog').click()
    await expect(page.getByTestId('ticket-backlog')).toContainText('Nächster Deploy')

    for (const t of [a, b]) expect((await page.request.delete(`/api/admin/wishes/${t.id}`)).ok()).toBeTruthy()
  })
})

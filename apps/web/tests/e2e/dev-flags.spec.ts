import { expect, type Page, test } from '@playwright/test'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset, who } from './support/login.ts'

/**
 * Entwicklerportal › 07 Feature-Schalter mit dem echten Schalter dashboard.tickets (Karte „Meine Tickets“ auf dem
 * Dashboard). Ein Superuser stellt ihn auf „Tester“ und nimmt einen Tester auf; der Tester sieht die Karte mit „BETA“
 * und gibt eine Rückmeldung (wird ein FED-Ticket), ein Mitglied ohne Tester-Liste sieht nichts. Nur Superuser kommen an
 * die Verwaltung. Der Stand der Schalter gilt für das ganze Portal: daher nur im Desktop-Lauf und nacheinander;
 * am Ende steht der Schalter wieder auf „Aus“.
 */
const FLAG = 'dashboard.tickets'

test.describe('Entwicklerportal › Feature-Schalter', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'serial' })

  const rowOf = (page: Page) => page.locator(`[data-testid="flag-row"][data-flag="${FLAG}"]`)

  test('Superuser stellt den Schalter auf Tester und nimmt einen Tester auf', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Schalter gelten global: nur im Desktop-Lauf')
    await reset('flagger', info)
    await reset('flagtester', info)
    await reset('flagmember', info)
    await login(page, 'flagger', info)
    await page.goto('/entwickler/schalter')
    await expect(page.getByRole('heading', { name: 'Feature-Schalter' })).toBeVisible()
    await expect(page.getByTestId('flags')).toContainText('wirkt sofort, ohne Deploy')
    await expect(page.getByTestId('flags')).toContainText(/SCHALTER \(\d+\)/i)
    // Nachträglich schaltbare Module stehen standardmäßig auf „Alle“ (wie vor dem Schalter)
    for (const key of ['dashboard.recap', 'dashboard.who', 'portal.year-review', 'missions.bingo', 'missions.gallery', 'briefing.tacmap', 'account.push']) {
      await expect(page.locator(`[data-testid="flag-row"][data-flag="${key}"]`)).toHaveAttribute('data-stage', 'all')
    }

    // Ausgangslage „Aus“ (ein früherer Lauf kann ihn anders hinterlassen haben), dann auf „Tester“
    const row = rowOf(page)
    await row.getByTestId('flag-stage-off').click()
    await expect(row).toHaveAttribute('data-stage', 'off')
    await row.getByTestId('flag-stage-test').click()
    await expect(row).toHaveAttribute('data-stage', 'test')
    await expect(row.getByTestId('flag-stage-test')).toHaveAttribute('aria-pressed', 'true')
    await expect(row.getByTestId('flag-since')).toContainText(`Tester seit`)
    await expect(row.getByTestId('flag-since')).toContainText(who('flagger', info).callsign)
    await expect(row).toContainText('BETA')
    await expect(page.getByTestId('flag-history-entry').first()).toContainText(`${FLAG} Aus → Tester`)

    // Tester per Callsign suchen und aufnehmen
    const tester = who('flagtester', info).callsign
    await page.getByTestId('flag-tester-add').fill(tester)
    await page.getByRole('option', { name: tester, exact: true }).click()
    await expect(page.getByTestId('flag-tester').filter({ hasText: tester })).toBeVisible()
    await expect(page.getByTestId('flag-history-entry').first()).toContainText(`Tester hinzugefügt: ${tester}`)
  })

  test('Liste nach Seite gruppiert, filterbar und sortierbar; Auswahl bleibt in der Adresse', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Schalter gelten global: nur im Desktop-Lauf')
    await login(page, 'flagger', info)
    await page.goto('/entwickler/schalter')
    const groups = page.getByTestId('flag-group')
    // Gruppen in Navigations-Reihenfolge, Dashboard vor Missionen vor Shop
    const pages = await groups.evaluateAll(els => els.map(e => e.getAttribute('data-page')))
    expect(pages.indexOf('Dashboard')).toBeLessThan(pages.indexOf('Missionen'))
    expect(pages.indexOf('Missionen')).toBeLessThan(pages.indexOf('Shop'))
    await expect(page.locator('[data-page="Dashboard"] [data-testid="flag-row"]').filter({ hasText: FLAG })).toBeVisible()

    // Suche + Seite
    await page.getByTestId('flags-search').fill('bingo')
    await expect(page.getByTestId('flag-row')).toHaveCount(1)
    await expect(page.getByTestId('flag-row')).toHaveAttribute('data-flag', 'missions.bingo')
    await expect(page.getByTestId('flags')).toContainText(/SCHALTER \(1 von \d+\)/)
    await page.getByTestId('flags-page').selectOption('Shop')
    await expect(page.getByTestId('flags-empty')).toBeVisible()
    await page.getByTestId('flags-empty').getByRole('button', { name: 'Filter zurücksetzen' }).click()
    await expect(page.getByTestId('flags-search')).toHaveValue('')

    // Stufe „Aus“: nur ausgeschaltete Schalter; Auswahl steht in der Adresse und überlebt Neuladen
    await page.getByTestId('flags-stage').selectOption('off')
    await expect(page).toHaveURL(/stufe=off/)
    for (const st of await page.getByTestId('flag-row').evaluateAll(els => els.map(e => e.getAttribute('data-stage')))) expect(st).toBe('off')
    await page.getByTestId('flags-sort').selectOption('key')
    await page.getByTestId('flags-group').click()
    await expect(page).toHaveURL(/gruppe=0/)
    await page.reload()
    await expect(page.getByTestId('flags-stage')).toHaveValue('off')
    await expect(page.getByTestId('flags-sort')).toHaveValue('key')
    await expect(groups).toHaveCount(1)
    const keys = await page.getByTestId('flag-row').evaluateAll(els => els.map(e => e.getAttribute('data-flag')!))
    expect(keys).toEqual([...keys].sort())
  })

  test('Tester sieht die Karte mit BETA und gibt Rückmeldung (FED-Ticket), ein Mitglied sieht nichts', async ({ browser }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Schalter gelten global: nur im Desktop-Lauf')
    const wish = `E2E-Kalenderwunsch ${who('flagtester', info).callsign}`

    const t = await browser.newPage()
    await login(t, 'flagtester', info)
    // Die Karte erscheint nur mit offenen Tickets: eins anlegen
    expect((await t.request.post('/api/wishes', { data: { kind: 'wish', title: wish, body: 'Probe für die Karte.' } })).status()).toBe(200)
    await t.goto('/portal')
    const card = t.getByTestId('dash-my-tickets')
    await expect(card).toBeVisible()
    await expect(card.getByTestId('dash-my-ticket').filter({ hasText: wish })).toBeVisible()
    await expect(card.getByTestId('feature-beta')).toContainText('BETA')

    await card.getByTestId('feature-beta-feedback').click()
    const dialog = t.getByTestId('feature-feedback-dialog')
    await expect(dialog).toContainText('Dashboard: Meine Tickets')
    await dialog.getByTestId('feature-feedback-title').fill('Karte gefällt')
    await dialog.getByTestId('feature-feedback-body').fill('E2E-Probe: zeigt genau die offenen Tickets.')
    await dialog.getByTestId('feature-feedback-submit').click()
    await expect(t.getByText(/als FED-\d+ angekommen/).first()).toBeVisible()
    await expect(dialog).toHaveCount(0)

    // Das Ticket: Art Feedback, Bezug auf den Schalter
    const mine = (await (await t.request.get('/api/wishes')).json()) as { wishes: { key: string, kind: string, title: string, body: string }[] }
    const fed = mine.wishes.find(w => w.kind === 'feedback')
    expect(fed?.key).toMatch(/^FED-\d+$/)
    expect(fed?.title).toBe('Beta Dashboard: Meine Tickets: Karte gefällt')
    expect(fed?.body).toContain(`Feature-Schalter ${FLAG}`)
    await t.reload()
    await expect(card.getByTestId('dash-my-ticket').filter({ hasText: fed!.key })).toBeVisible()

    // Mitglied ohne Tester-Liste: keine Karte, kein BETA, der Server verweigert auch direkt
    const m = await browser.newPage()
    await login(m, 'flagmember', info)
    expect((await m.request.post('/api/wishes', { data: { kind: 'wish', title: `E2E-Wunsch ${who('flagmember', info).callsign}`, body: 'Probe.' } })).status()).toBe(200)
    await m.goto('/portal')
    await expect(m.getByTestId('dash-timeline')).toBeVisible()
    await expect(m.getByTestId('dash-my-tickets')).toHaveCount(0)
    await expect(m.getByTestId('feature-beta')).toHaveCount(0)
    expect((await m.request.get('/api/wishes/open')).status()).toBe(404)
    expect((await m.request.post('/api/features/feedback', { data: { flag: FLAG, title: 'Darf nicht', body: 'Probe.' } })).status()).toBe(403)
    expect((await t.request.get('/api/wishes/open')).status()).toBe(200)
  })

  test('Ohne Superuser keine Verwaltung (403)', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Schalter gelten global: nur im Desktop-Lauf')
    await login(page, 'flagtester', info)
    expect((await page.request.get('/api/dev/flags')).status()).toBe(403)
    expect((await page.request.post('/api/dev/flags', { data: { op: 'stage', key: FLAG, stage: 'all' } })).status()).toBe(403)
    expect((await page.request.post('/api/dev/flags', { data: { op: 'tester-add', memberId: 1 } })).status()).toBe(403)
  })

  test('Übersicht und Rückmeldungen; danach wieder aus', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Schalter gelten global: nur im Desktop-Lauf')
    await login(page, 'flagger', info)
    await page.goto('/entwickler')
    const tile = page.getByTestId('dev-tile').filter({ hasText: 'Feature-Schalter' })
    await expect(tile).toContainText(/[1-9]\d* im Test/)
    await expect(tile).toContainText(/Tester: \d+ Person/)

    await page.goto('/entwickler/schalter')
    const row = rowOf(page)
    await expect(row.getByTestId('flag-feedback')).toContainText('1 Rückmeldung (1 offen)')

    const tester = who('flagtester', info).callsign
    await page.getByTestId('flag-tester').filter({ hasText: tester }).getByTestId('flag-tester-remove').click()
    await expect(page.getByTestId('flag-tester').filter({ hasText: tester })).toHaveCount(0)
    await row.getByTestId('flag-stage-off').click()
    await expect(row).toHaveAttribute('data-stage', 'off')
    await expect(page.getByTestId('flag-history-entry').first()).toContainText(`${FLAG} Tester → Aus`)
  })
})

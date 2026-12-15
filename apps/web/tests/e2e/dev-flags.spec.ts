import { expect, type Page, test } from '@playwright/test'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset, who } from './support/login.ts'

/**
 * Entwicklerportal › 07 Feature-Schalter mit dem echten Schalter shop.rankbonus (Rang-Zuschlag unter Adminpanel › Shop ›
 * Credits, kein anderer Test fasst ihn an). Ein Superuser stellt ihn auf „Tester“ und nimmt einen Tester auf; der Tester
 * bekommt ihn als BETA, der Superuser gibt über „BETA · Rückmeldung“ eine Rückmeldung (wird ein FED-Ticket), ein Mitglied
 * ohne Tester-Liste bekommt ihn nicht. Nur Superuser kommen an die Verwaltung. Der Stand der Schalter gilt für das ganze Portal: daher nur im Desktop-Lauf und nacheinander;
 * am Ende steht der Schalter wieder auf „Aus“.
 */
const FLAG = 'shop.rankbonus'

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
    await expect(page.locator('[data-testid="flag-row"][data-flag="portal.year-review"]')).toHaveAttribute('data-stage', 'all')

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
    await expect(page.locator('[data-page="Shop"] [data-testid="flag-row"]').filter({ hasText: FLAG })).toBeVisible()

    // Suche + Seite
    await page.getByTestId('flags-search').fill('year-review')
    await expect(page.getByTestId('flag-row')).toHaveCount(1)
    await expect(page.getByTestId('flag-row')).toHaveAttribute('data-flag', 'portal.year-review')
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

  test('Tester und Superuser sehen die Beta, Rückmeldung wird ein FED-Ticket, ein Mitglied sieht nichts', async ({ page, browser }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Schalter gelten global: nur im Desktop-Lauf')
    type Me = { features?: { on: string[], beta: string[] } }

    // Tester: Schalter an und als BETA gekennzeichnet (die Einstellungen selbst sind nur für Superuser)
    const t = await browser.newPage()
    await login(t, 'flagtester', info)
    const tf = ((await (await t.request.get('/api/auth/me')).json()) as Me).features
    expect(tf?.on).toContain(FLAG)
    expect(tf?.beta).toContain(FLAG)

    // Superuser: Teil mit BETA, Rückmeldung über den Dialog
    const token = Date.now().toString(36)
    await login(page, 'flagger', info)
    await page.goto('/portal/admin/credits')
    const part = page.getByTestId('credits-rank-bonus')
    await expect(part).toBeVisible()
    await expect(part.getByTestId('feature-beta')).toContainText('BETA')
    await part.getByTestId('feature-beta-feedback').click()
    const dialog = page.getByTestId('feature-feedback-dialog')
    await expect(dialog).toContainText('Credits: Rang-Zuschlag')
    await dialog.getByTestId('feature-feedback-title').fill('Stufen verständlich')
    await dialog.getByTestId('feature-feedback-body').fill(`E2E-Probe ${token}: Stufen lassen sich gut anlegen.`)
    await dialog.getByTestId('feature-feedback-submit').click()
    await expect(page.getByText(/als FED-\d+ angekommen/).first()).toBeVisible()
    await expect(dialog).toHaveCount(0)

    // Das Ticket: Art Feedback, Bezug auf den Schalter
    const mine = (await (await page.request.get('/api/wishes')).json()) as { wishes: { key: string, kind: string, title: string, body: string }[] }
    const fed = mine.wishes.find(w => w.kind === 'feedback' && w.body.includes(token))
    expect(fed?.key).toMatch(/^FED-\d+$/)
    expect(fed?.title).toBe('Beta Credits: Rang-Zuschlag: Stufen verständlich')
    expect(fed?.body).toContain(`Feature-Schalter ${FLAG}`)

    // Mitglied ohne Tester-Liste: Schalter aus, keine Rückmeldung möglich
    const m = await browser.newPage()
    await login(m, 'flagmember', info)
    const mf = ((await (await m.request.get('/api/auth/me')).json()) as Me).features
    expect(mf?.on ?? []).not.toContain(FLAG)
    expect((await m.request.post('/api/features/feedback', { data: { flag: FLAG, title: 'Darf nicht', body: 'Probe.' } })).status()).toBe(403)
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

import { expect, type Page, test } from '@playwright/test'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset, who } from './support/login.ts'

/**
 * Entwicklerportal › 10 Rechenregeln. Die Browser-Tests laufen mit EUDEF_CALC_PROBE=1: Die Stundenberechnung hat dann
 * eine Version „probe“, die genau wie Version 1 rechnet. Der Superuser sieht sie im Schatten ohne Abweichung, schaltet
 * mit Vorschau um und wieder zurück (ändert keine Stunden parallel laufender Tests). Die Beförderungsregel hat nur eine
 * Version. Ohne Superuser kein Zugriff. Der Stand gilt für das ganze Portal: nur im Desktop-Lauf und nacheinander.
 */
test.describe('Entwicklerportal › Rechenregeln', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'serial' })

  const card = (page: Page, key: string) => page.locator(`[data-testid="rule-card"][data-rule="${key}"]`)

  /** Ein früherer Lauf kann „probe“ zählend hinterlassen haben: dann erst zurück auf Version 1 */
  async function backToV1(page: Page) {
    const hours = card(page, 'hours')
    if (await hours.getAttribute('data-active') !== 'probe') return
    await hours.locator('[data-testid="rule-version"][data-version="1"]').getByTestId('rule-switch').click()
    await page.getByTestId('rule-switch-confirm').click()
    await expect(hours).toHaveAttribute('data-active', '1')
  }

  test('Schatten: Vergleich ohne Abweichung, Umschalten mit Vorschau und zurück', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Rechenregeln gelten global: nur im Desktop-Lauf')
    await reset('ruler', info)
    await login(page, 'ruler', info)
    await page.goto('/entwickler')
    await page.getByRole('link', { name: 'Rechenregeln' }).first().click()
    await expect(page.getByRole('heading', { name: 'Rechenregeln' })).toBeVisible()
    await backToV1(page)

    const hours = card(page, 'hours')
    await expect(hours).toHaveAttribute('data-mode', 'shadow')
    await expect(hours.getByTestId('rule-mode')).toHaveText('SCHATTEN')
    await expect(hours.getByTestId('rule-since')).toContainText('Version 1 zählt')
    await expect(hours.locator('[data-version="1"]').getByTestId('rule-version-chip')).toHaveText('ZÄHLT')
    await expect(hours.locator('[data-version="probe"]').getByTestId('rule-version-chip')).toHaveText('SCHATTEN')
    // Probe rechnet wie Version 1: keine Abweichung, „Alle“ zeigt jede Person als „gleich“
    await expect(hours.getByTestId('rule-compare-empty')).toContainText('Keine Abweichung')
    await hours.getByTestId('rule-compare-all').click()
    const me = hours.locator(`[data-testid="rule-compare-row"][data-member="${who('ruler', info).callsign}"]`)
    await expect(me).toHaveAttribute('data-changed', 'false')
    await expect(me).toContainText('gleich')

    // Umschalten: Vorschau ohne Folgen, dann zählt „probe“, Version 1 rechnet als Rückfall mit
    await hours.locator('[data-version="probe"]').getByTestId('rule-switch').click()
    const dlg = page.getByTestId('rule-switch-dialog')
    await expect(dlg).toContainText('Auf Version probe umschalten')
    await expect(dlg.getByTestId('rule-switch-summary')).toContainText('bleiben die Zahlen gleich')
    await expect(dlg.getByTestId('rule-switch-consequences')).toContainText('Keine einmaligen Folgen')
    await dlg.getByTestId('rule-switch-confirm').click()
    await expect(dlg).toHaveCount(0)
    await expect(hours).toHaveAttribute('data-mode', 'switched')
    await expect(hours).toHaveAttribute('data-active', 'probe')
    await expect(hours.getByTestId('rule-mode')).toHaveText('UMGESCHALTET')
    await expect(hours.locator('[data-version="1"]').getByTestId('rule-version-chip')).toHaveText('RÜCKFALL')
    await expect(hours.getByTestId('rule-since')).toContainText(who('ruler', info).callsign)
    await expect(page.getByTestId('rule-history-entry').first()).toContainText('Stundenberechnung Version 1')
    await expect(page.getByTestId('rule-history-entry').first()).toContainText('probe')

    // Zurück auf Version 1
    await hours.locator('[data-version="1"]').getByTestId('rule-switch').click()
    await expect(dlg).toContainText('Auf Version 1 umschalten')
    await dlg.getByTestId('rule-switch-confirm').click()
    await expect(hours).toHaveAttribute('data-active', '1')
    await expect(hours).toHaveAttribute('data-mode', 'shadow')

    // Beförderung: nur eine Version
    await expect(card(page, 'promotion')).toHaveAttribute('data-mode', 'single')
    await expect(card(page, 'promotion').getByTestId('rule-single')).toBeVisible()
    await expect(card(page, 'promotion').getByTestId('rule-compare')).toHaveCount(0)
  })

  test('Übersicht: Kachel und Hinweis zum Schatten', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Rechenregeln gelten global: nur im Desktop-Lauf')
    await login(page, 'ruler', info)
    await page.goto('/entwickler')
    const tile = page.getByTestId('dev-tile').filter({ hasText: 'Rechenregeln' })
    await expect(tile).toContainText('1')
    await expect(tile).toContainText('im Schatten: Stunden Vprobe')
    await expect(page.getByTestId('dev-todo').filter({ hasText: 'Version probe im Schatten' })).toContainText('Keine Abweichung')
  })

  test('Ohne Superuser kein Zugriff (403)', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Rechenregeln gelten global: nur im Desktop-Lauf')
    await reset('rulewatcher', info)
    await login(page, 'rulewatcher', info)
    expect((await page.request.get('/api/dev/rules')).status()).toBe(403)
    expect((await page.request.post('/api/dev/rules', { data: { key: 'hours', version: 'probe' } })).status()).toBe(403)
  })
})

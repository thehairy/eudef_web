import { expect, test } from '@playwright/test'
import { hasDb, login, reset } from './support/login.ts'

/*
 * Adminpanel › Missionen › AAR-Fragen: mit dem Recht „AAR-Fragen bearbeiten“ (ohne Superuser) erscheint der Reiter,
 * mitgelieferte Fragen sind da, eine neue Frage lässt sich inaktiv anlegen und wieder löschen.
 * Die Testfrage bleibt inaktiv, damit sie in parallelen Tests nie im Feedbackbogen auftaucht.
 */
test.describe('AAR-Fragenkatalog', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Frage anlegen und löschen (Recht aar.questions)', async ({ page }, info) => {
    await reset('questioner', info)
    await login(page, 'questioner', info)
    // Bereich „Missionen“ des Adminpanels führt ohne weitere Rechte direkt zu den AAR-Fragen
    await page.goto('/portal/admin/missionen')
    await expect(page).toHaveURL(/\/portal\/admin\/aar-fragen/)
    const root = page.getByTestId('admin-aar-questions')
    await expect(root.getByTestId('aarq-section-mission')).toContainText('Mission insgesamt')
    await expect(root.getByTestId('aarq-section-players')).toContainText('Schlechtester Spieler')

    // Ausfüllpflicht & Zeitstaffel: standardmäßig Testphase mit 7/14/21 Tagen; Prüfung im Editor (nicht speichern,
    // die Einstellung gilt global)
    const credit = root.getByTestId('aar-credit')
    await expect(credit.getByTestId('aar-credit-state')).toHaveText('TESTPHASE')
    await expect(credit.getByTestId('aar-credit-days-2')).toHaveValue('21')
    await expect(credit.getByTestId('aar-credit-pct-1')).toHaveValue('75')
    await credit.getByTestId('aar-credit-pct-0').fill('50')
    await credit.getByTestId('aar-credit-pct-0').blur()
    await expect(credit.getByRole('alert')).toContainText('nicht mehr Prozent')
    await expect(credit.getByTestId('aar-credit-save')).toBeDisabled()
    await credit.getByRole('button', { name: 'Verwerfen' }).click()
    await expect(credit.getByTestId('aar-credit-pct-0')).toHaveValue('100')

    const label = `E2E-Frage ${info.project.name} ${Date.now().toString(36)}`
    await root.getByTestId('aarq-new-equipment').click()
    // WUN-50: der Editor steht inline im Abschnitt, nicht am Seitenende
    const ed = root.getByTestId('aarq-section-equipment').getByTestId('aarq-editor')
    await expect(ed).toBeVisible()
    await ed.getByTestId('aarq-label').fill(label)
    await ed.getByTestId('aarq-hint').fill('Erklärung zur Frage')
    await ed.getByTestId('aarq-type').selectOption('text')
    await ed.getByRole('checkbox', { name: 'Aktiv' }).uncheck()
    await ed.getByTestId('aarq-save').click()
    await expect(ed).toHaveCount(0)
    const row = root.getByTestId('aarq-row').filter({ hasText: label })
    await expect(row).toContainText('inaktiv')
    await expect(row).toContainText('Freitext')

    await row.getByTestId('aarq-edit').click()
    // Beim Bearbeiten ersetzt der Editor die Zeile an ihrer Stelle
    await expect(root.getByTestId('aarq-section-equipment').getByTestId('aarq-label')).toHaveValue(label)
    await expect(root.getByTestId('aarq-row').filter({ hasText: label })).toHaveCount(0)
    await page.getByTestId('aarq-delete').click()
    await expect(root.getByTestId('aarq-row').filter({ hasText: label })).toHaveCount(0)
  })
})

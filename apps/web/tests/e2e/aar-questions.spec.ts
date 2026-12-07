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

    const label = `E2E-Frage ${info.project.name} ${Date.now().toString(36)}`
    await root.getByTestId('aarq-new-equipment').click()
    const ed = page.getByTestId('aarq-editor')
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
    await expect(page.getByTestId('aarq-label')).toHaveValue(label)
    await page.getByTestId('aarq-delete').click()
    await expect(root.getByTestId('aarq-row').filter({ hasText: label })).toHaveCount(0)
  })
})

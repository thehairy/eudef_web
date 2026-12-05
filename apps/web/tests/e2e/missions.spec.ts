import { expect, test, type TestInfo } from '@playwright/test'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset, who } from './support/login.ts'
import { E2E_MAP, E2E_TEAM_SET, openDb, seedMission } from './support/seed.ts'

/** Mission für diesen Test frisch anlegen (räumt ältere E2E-Missionen der Variante weg) */
async function freshMission(info: TestInfo) {
  const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
  try {
    return await seedMission(db, variantOf(info.project.name))
  }
  finally {
    await pool.end()
  }
}

const inDays = (n: number) => {
  const d = new Date(Date.now() + n * 24 * 3600_000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

test.describe('Missionen', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'default' })

  test('Mission erstellen: Pflichtfelder, Team-Vorlage, Veröffentlichen, Hauptzeus geslottet (ME-01, ME-02, ME-04, ME-06)', async ({ page }, info) => {
    await reset('leader', info)
    await freshMission(info)
    const { callsign } = who('leader', info)
    const title = `E2E-Mission ${variantOf(info.project.name)}`
    await login(page, 'leader', info)
    await page.goto('/portal/missionen')
    await page.getByRole('link', { name: '+ Mission erstellen' }).click()
    await expect(page).toHaveURL(/\/portal\/missionen\/neu$/)
    await expect(page.getByTestId('mission-publish')).toBeDisabled()
    await expect(page.getByText('Titel fehlt.')).toBeVisible()

    await page.getByTestId('mission-title').fill(title)
    await page.getByTestId('mission-date').fill(inDays(25))
    await page.getByTestId('mission-map').selectOption({ label: E2E_MAP })
    await page.getByTestId('teamset').selectOption({ label: E2E_TEAM_SET })
    await page.getByTestId('mission-publish').click()

    await expect(page).toHaveURL(/\/portal\/missionen\/\d+$/)
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    await expect(page.getByTestId('slot-zeus:0')).toContainText(callsign)
  })

  test('Zusagen, Slot nehmen, mit zwei Klicks austragen; Slot-Protokoll (MI-10, MI-14, MI-16, MI-19)', async ({ page }, info) => {
    await reset('leader', info)
    await reset('trooper', info)
    const m = await freshMission(info)
    const { callsign } = who('trooper', info)
    await login(page, 'trooper', info)
    await page.goto(`/portal/missionen/${m.id}`)
    await expect(page.getByRole('heading', { name: m.title })).toBeVisible()

    await page.getByTestId('signup-yes').click()
    await expect(page.getByTestId('participants')).toContainText(callsign)

    const tile = page.getByTestId('slot-alpha:0')
    await tile.click()
    await expect(tile).toContainText(callsign)
    await expect(page.getByTestId('my-slot')).toContainText('E2E-Schütze')

    await tile.click()
    await expect(tile).toContainText('Austragen?')
    await tile.click()
    await expect(tile).not.toContainText(callsign)
    await expect(page.getByTestId('slot-log')).toContainText(callsign)
  })

  test('Zeus-Modus: Slot hinzufügen, Prüfen & speichern; Ansicht Liste bleibt gespeichert (ME-19, ME-20, ZK-20, MI-17)', async ({ page }, info) => {
    await reset('leader', info)
    const m = await freshMission(info)
    await login(page, 'leader', info)
    await page.goto(`/portal/missionen/${m.id}`)
    await page.getByTestId('zeus-toggle').click()
    await page.getByTestId('editor-team').first().getByRole('button', { name: '+ Slot' }).click()
    await page.getByRole('button', { name: 'Prüfen & speichern' }).click()
    await page.getByRole('button', { name: /^Speichern/ }).click()
    // erst wenn gespeichert ist, den Zeus-Modus verlassen (sonst landet der Klick mitten im Speichern)
    await expect(page.getByTestId('zeus-review')).toHaveCount(0)
    await expect(page.getByText('Ungespeicherte Änderungen an der Slotliste')).toHaveCount(0)
    await page.getByTestId('zeus-toggle').click()
    await expect(page.getByTestId('zeus-toggle')).toHaveText('Zeus-Modus: Slots bearbeiten')
    await expect(page.getByTestId('slot-alpha:2')).toBeVisible()

    await page.getByRole('button', { name: '☰ Liste' }).click()
    await page.reload()
    await expect(page.getByRole('button', { name: '☰ Liste' })).toHaveAttribute('aria-pressed', 'true')
  })
})

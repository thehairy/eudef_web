import { mkdirSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { inArray, schema as s } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Kalender zur Missionsvorplanung (WUN-49): Ein Missionsbauer beantragt einen Eintrag, die Vorplanung (Recht
 * „Missionsvorplanung“, kein Superuser) genehmigt ihn, der Bauer erstellt daraus im Assistenten die Mission
 * („0 · Aus dem Kalender“, Datum gebunden). Liste und Statistik sind erreichbar. Mit SHOTS=<Ordner> entstehen Bildschirmfotos.
 */
const SHOTS = process.env.SHOTS
test.describe.configure({ mode: 'serial' })

async function shot(page: Page, name: string, v: number) {
  if (!SHOTS) return
  mkdirSync(SHOTS, { recursive: true })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${SHOTS}/${name}-${v === 1 ? 'desktop' : 'handy'}.png`, fullPage: true })
}
const iso = (d: Date) => d.toISOString().slice(0, 10)

test.describe('Kalender', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('beantragen, genehmigen, Mission aus dem Kalender', async ({ page, browser }, info) => {
    const v = variantOf(info.project.name)
    const builder = await reset('calbuilder', info)
    const planner = await reset('calplanner', info)
    const url = (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!
    const { db, pool } = openDb(url)
    try {
      await db.delete(s.missionPlan).where(inArray(s.missionPlan.createdById, [builder.memberId!, planner.memberId!]))
    }
    finally {
      await pool.end()
    }
    // Ein Tag in gut sechs Wochen, je Variante anders; frühe Uhrzeit, damit andere Tests nicht stören
    const day = iso(new Date(Date.now() + (40 + v * 3) * 864e5))
    const title = `E2E-Kalender-${v}-${Date.now().toString(36)}`

    await login(page, 'calbuilder', info)
    await page.goto('/portal/kalender')
    await expect(page.getByTestId('cal-page')).toBeVisible()
    await page.getByTestId('cal-add').click()
    await page.getByTestId('cal-form-day').fill(day)
    await page.getByTestId('cal-form-start').fill('06:00')
    await page.getByTestId('cal-form-end').fill('07:30')
    await page.getByTestId('cal-form-title').fill(title)
    await page.getByTestId('cal-form-map').selectOption({ label: 'Andere (Freitext) …' })
    await page.getByTestId('cal-form-map-free').fill('Testinsel')
    await shot(page, '01-antrag', v)
    await page.getByTestId('cal-form-save').click()
    await expect(page.getByTestId('cal-drawer-title')).toHaveText(title)
    await expect(page.getByTestId('cal-panel-status')).toHaveText('Beantragt')
    await expect(page).toHaveURL(/eintrag=\d+/)
    const id = Number(new URL(page.url()).searchParams.get('eintrag'))

    // Überschneidung wird schon im Formular angezeigt
    await page.keyboard.press('Escape')
    await page.getByTestId('cal-add').click()
    await page.getByTestId('cal-form-day').fill(day)
    await page.getByTestId('cal-form-start').fill('07:00')
    await page.getByTestId('cal-form-end').fill('08:00')
    await expect(page.getByTestId('cal-form-clash')).toContainText(title)
    await page.keyboard.press('Escape')

    // Vorplanung genehmigt über den Link aus der Glocke
    const ctx = await browser.newContext()
    const p2 = await ctx.newPage()
    await login(p2, 'calplanner', info)
    await p2.goto(`/portal/kalender?eintrag=${id}`)
    await expect(p2.getByTestId('cal-drawer-title')).toHaveText(title)
    await shot(p2, '02-genehmigen', v)
    await p2.getByTestId('cal-act-approve').click()
    await expect(p2.getByTestId('cal-panel-status')).toHaveText('Genehmigt')
    await p2.keyboard.press('Escape')
    await p2.getByTestId('cal-view-list').click()
    await expect(p2.getByTestId(`cal-row-p${id}`)).toContainText(title)
    await shot(p2, '03-liste', v)
    await p2.getByTestId('cal-view-stats').click()
    await expect(p2.getByTestId('cal-stats')).toBeVisible()
    await ctx.close()

    // Bauer: Mission aus dem Kalender erstellen
    await page.goto(`/portal/kalender?eintrag=${id}`)
    await expect(page.getByTestId('cal-panel-status')).toHaveText('Genehmigt')
    await shot(page, '04-monat', v)
    await page.getByTestId('cal-act-mission').click()
    await expect(page).toHaveURL(new RegExp(`/portal/missionen/neu\\?plan=${id}`))
    await expect(page.getByTestId('wizard-plan-taken')).toContainText(title)
    await expect(page.getByTestId('mission-date')).toBeDisabled()
    await expect(page.getByTestId('mission-date')).toHaveValue(day)
    await shot(page, '05-assistent', v)
  })
})

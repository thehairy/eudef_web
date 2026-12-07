import { expect, type Page, test, type TestInfo } from '@playwright/test'
import { schema as s } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { type FlowMission, seedFlowMission } from './support/flow-seed.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Lagekarte aus PLANOPS im Briefing: Link einfügen und prüfen, Vorschaubild über das Portal (PLANOPS-Attrappe unter
 * /planops), Phasen-Umschalter, Live-Karte erst nach Zustimmung, Bearbeiten-Link nur für Berechtigte, Gastansicht.
 * Erfundene Karte 4711 mit Token „e2e-lesen-4711“; die echte PLANOPS-Seite wird im Browser abgefangen.
 */

const url = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!
const VIEW = 'https://maps.plan-ops.fr/ViewMap/4711?t=e2e-lesen-4711'
const EDIT = 'https://maps.plan-ops.fr/EditMap/4711?t=e2e-bearbeiten-4711'

async function seed(info: TestInfo, name: string, data?: Record<string, unknown>): Promise<FlowMission> {
  const { db, pool } = openDb(url())
  try {
    const m = await seedFlowMission(db, variantOf(info.project.name), name)
    if (data) await db.insert(s.briefing).values({ missionId: m.id, data }).onDuplicateKeyUpdate({ set: { data } })
    return m
  }
  finally {
    await pool.end()
  }
}

/** Die eingebettete PLANOPS-Seite nicht wirklich laden: Testseite statt Netz */
async function stubPlanops(page: Page) {
  const loaded: string[] = []
  await page.route('https://maps.plan-ops.fr/**', async (route) => {
    loaded.push(route.request().url())
    await route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><body style="margin:0;background:#3c4a34;color:#eee;font:16px sans-serif;display:grid;place-items:center;height:100vh">PLANOPS-Attrappe</body>' })
  })
  return loaded
}

async function openBriefing(page: Page, m: FlowMission) {
  await page.goto(`/portal/missionen/${m.id}`)
  await expect(page.getByTestId('mission-heading')).toHaveText(m.title)
  await page.getByRole('tab', { name: 'Briefing / OPORD' }).click()
}

test.describe('Lagekarte (PLANOPS)', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  // Beide Tests setzen den Verwalter zurück (das räumt seine Missionen ab): nacheinander laufen lassen
  test.describe.configure({ mode: 'default' })

  test('Zeus fügt den Link ein, Fehler werden erklärt, Phasen schalten Vorschau und Live-Karte um', async ({ page }, info) => {
    await reset('admin', info)
    const m = await seed(info, 'Lagekarte')
    const loaded = await stubPlanops(page)
    await login(page, 'admin', info)
    await openBriefing(page, m)
    await page.getByTestId('briefing-edit').click()

    const box = page.getByTestId('briefing-map-edit')
    await box.getByTestId('map-view-link').fill(EDIT)
    await expect(box.getByTestId('map-error')).toContainText('Bearbeiten-Link')
    await box.getByTestId('map-view-link').fill('https://example.invalid/karte')
    await expect(box.getByTestId('map-error')).toContainText('nicht erkannt')
    await box.getByTestId('map-view-link').fill(VIEW)
    await box.getByTestId('map-edit-link').fill(EDIT)
    await expect(box.getByTestId('map-error')).toHaveCount(0)
    await box.getByText('Vorschaubild auch in der Gastansicht zeigen').click()

    await page.getByRole('button', { name: '+ Phase' }).click()
    await page.getByRole('button', { name: '+ Phase' }).click()
    await page.getByRole('textbox', { name: 'Phase', exact: true }).nth(0).fill('Anmarsch')
    await page.getByRole('textbox', { name: 'Phase', exact: true }).nth(1).fill('Zugriff')
    await page.getByRole('spinbutton', { name: 'PLANOPS-Phase für Phase 1' }).fill('0')
    await page.getByRole('spinbutton', { name: 'PLANOPS-Phase für Phase 2' }).fill('1')
    if (info.project.name !== 'mobile') await box.screenshot({ path: info.outputPath('lagekarte-editor.png') })
    const saved = page.waitForResponse(r => r.url().includes('/briefing') && r.request().method() !== 'GET')
    await page.getByTestId('briefing-save').click()
    expect((await saved).status()).toBe(200)

    const card = page.getByTestId('briefing-map')
    await expect(card).toBeVisible()
    const img = card.getByTestId('map-preview')
    await expect(img).toHaveAttribute('src', `/api/missions/${m.id}/map-preview`)
    await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBe(320)
    await expect(card.getByTestId('map-phase')).toHaveText(['Gesamt', 'Anmarsch', 'Zugriff'])
    await card.getByTestId('map-phase').filter({ hasText: 'Zugriff' }).click()
    await expect(img).toHaveAttribute('src', `/api/missions/${m.id}/map-preview?phase=1`)
    await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBe(320)
    await expect(card.getByTestId('map-edit')).toHaveAttribute('href', EDIT)
    await expect(card.getByTestId('map-refresh')).toBeVisible()

    if (info.project.name !== 'mobile') await card.screenshot({ path: info.outputPath('lagekarte-briefing.png') })

    // Live-Karte: erst Hinweis, nichts von PLANOPS geladen; nach „Karte laden“ die gewählte Phase
    await card.getByTestId('map-open').click()
    const dialog = page.getByTestId('map-dialog')
    await expect(dialog.getByTestId('map-consent')).toContainText('maps.plan-ops.fr')
    expect(loaded).toEqual([])
    if (info.project.name !== 'mobile') await page.screenshot({ path: info.outputPath('lagekarte-zustimmung.png') })
    await dialog.getByTestId('map-consent-ok').click()
    await expect(dialog.getByTestId('map-frame')).toHaveAttribute('src', 'https://maps.plan-ops.fr/ViewMap/4711/FullScreen?t=e2e-lesen-4711&phase=1')
    await expect.poll(() => loaded.length).toBeGreaterThan(0)
    if (info.project.name !== 'mobile') await page.screenshot({ path: info.outputPath('lagekarte-live.png') })
    await dialog.getByRole('button', { name: 'Gesamt' }).click()
    await expect(dialog.getByTestId('map-frame')).toHaveAttribute('src', 'https://maps.plan-ops.fr/ViewMap/4711/LiveFullScreen?t=e2e-lesen-4711')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)

    // Ohne „merken“ fragt die nächste Seite wieder
    await page.reload()
    await page.getByRole('tab', { name: 'Briefing / OPORD' }).click()
    await page.getByTestId('map-open').click()
    await expect(page.getByTestId('map-consent')).toBeVisible()
  })

  test('Mitglieder sehen Vorschau und Live-Karte, aber nie den Bearbeiten-Link; Gäste nur das freigegebene Vorschaubild', async ({ page, request }, info) => {
    await reset('admin', info)
    await reset('mapreader', info)
    const m = await seed(info, 'Kartenblick', { auftrag: 'E2E-Brücke nehmen.', map: { view: VIEW, edit: EDIT, guest: true } })
    const hidden = await seed(info, 'Kartenblick intern', { auftrag: 'E2E-Intern.', map: { view: VIEW } })
    const broken = await seed(info, 'Kartenblick kaputt', { map: { view: 'https://maps.plan-ops.fr/ViewMap/4711?t=e2e-falsch' } })
    await stubPlanops(page)
    await login(page, 'mapreader', info)

    await openBriefing(page, m)
    const card = page.getByTestId('briefing-map')
    await expect.poll(() => card.getByTestId('map-preview').evaluate((e: HTMLImageElement) => e.naturalWidth)).toBe(320)
    await expect(card.getByTestId('map-edit')).toHaveCount(0)
    await expect(card.getByTestId('map-refresh')).toHaveCount(0)
    expect(await page.content()).not.toContain('e2e-bearbeiten')
    // Neu holen dürfen nur Missionsbauer: für Mitglieder bleibt es beim Zwischenspeicher, ohne Fehler
    expect((await page.request.get(`/api/missions/${m.id}/map-preview?refresh=1`)).status()).toBe(200)

    // Merken: nach dem Neuladen direkt die Karte
    await card.getByTestId('map-open').click()
    await page.getByTestId('map-consent').getByText('Für dieses Gerät merken').click()
    await page.getByTestId('map-consent-ok').click()
    await expect(page.getByTestId('map-frame')).toBeVisible()
    await page.getByTestId('map-close').click()
    await page.reload()
    await page.getByRole('tab', { name: 'Briefing / OPORD' }).click()
    await page.getByTestId('map-open').click()
    await expect(page.getByTestId('map-frame')).toBeVisible()
    await page.getByTestId('map-close').click()

    // Ungültiger Token: Hinweis statt kaputtem Bild
    await openBriefing(page, broken)
    await expect(page.getByTestId('map-preview-failed')).toBeVisible()
    expect((await page.request.get(`/api/missions/${broken.id}/map-preview`)).status()).toBe(502)

    // Gastansicht: nur mit Freigabe, ohne Anmeldung
    const guest = await request.get(`/api/public/missions/${m.id}`)
    expect(await guest.text()).not.toContain('e2e-lesen')
    const pic = await request.get(`/api/public/missions/${m.id}/map-preview`)
    expect(pic.status()).toBe(200)
    expect(pic.headers()['content-type']).toBe('image/png')
    expect((await request.get(`/api/public/missions/${hidden.id}/map-preview`)).status()).toBe(404)
    await page.goto(`/einsatz/${m.id}`)
    await page.getByTestId('guest-map').scrollIntoViewIfNeeded()
    await expect.poll(() => page.getByTestId('guest-map').getByRole('img').evaluate((e: HTMLImageElement) => e.naturalWidth)).toBe(320)
    await page.goto(`/einsatz/${hidden.id}`)
    await expect(page.getByTestId('guest-title')).toBeVisible()
    await expect(page.getByTestId('guest-map')).toHaveCount(0)
  })
})

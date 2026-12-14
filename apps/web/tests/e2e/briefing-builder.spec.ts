import { mkdirSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { schema as s } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { seedFlowMission } from './support/flow-seed.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Briefing-Baukasten (WUN-62, mit WUN-61 eigene Felder in der Einsatzunterstützung), Feature-Schalter briefing.builder
 * auf „Tester“ mit eigener Person „Lagevortrag“ als Tester (Superuser sehen ihn ebenfalls, andere Dateien nicht).
 * Ein Hauptevent ohne Briefing startet mit dem 5-Punkte-Befehl; ohne Auftrag sperrt die Prüfliste das Speichern.
 * Mit SHOTS=<Ordner> entstehen Bildschirmfotos.
 */
const SHOTS = process.env.SHOTS
async function shot(page: Page, name: string, v: number) {
  if (!SHOTS) return
  mkdirSync(SHOTS, { recursive: true })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${SHOTS}/${name}-${v === 1 ? 'desktop' : 'handy'}.png`, fullPage: true })
}

test.describe('Briefing-Baukasten', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Vorlage, Bausteine, eigene Felder, Prüfliste, Ansicht', async ({ page }, info) => {
    const v = variantOf(info.project.name)
    const me = await reset('briefer', info)
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    let missionId: number
    try {
      // Stufe „Tester“ bleibt stehen (der Handy-Lauf läuft parallel)
      await db.insert(s.featureFlag).values({ key: 'briefing.builder', stage: 'test', changedAt: new Date() }).onDuplicateKeyUpdate({ set: { stage: 'test' } })
      await db.insert(s.featureTester).values({ memberId: me.memberId! }).onDuplicateKeyUpdate({ set: { memberId: me.memberId! } })
      missionId = (await seedFlowMission(db, v, 'Baukasten', { type: 'main_event' })).id
    }
    finally {
      await pool.end()
    }
    // der Server merkt sich die Schalter 5 s
    await page.waitForTimeout(5_500)

    await login(page, 'briefer', info)
    await page.goto(`/portal/missionen/${missionId}?tab=brief`)
    await page.getByTestId('briefing-edit').click()
    const builder = page.getByTestId('briefing-builder')
    await expect(builder).toBeVisible()
    // Hauptevent ohne Briefing: 5-Punkte-Befehl, Auftrag fehlt → Speichern gesperrt
    await expect(page.getByTestId('builder-block-abschnitt')).toHaveCount(5)
    await expect(page.getByTestId('builder-issues').locator('[data-level="error"]')).toContainText('Hauptevent ohne Auftrag')
    await expect(page.getByTestId('briefing-save')).toBeDisabled()

    await page.locator('[data-testid="builder-block-auftrag"] button[aria-expanded]').click()
    await page.locator('[data-testid="builder-block-auftrag"] textarea').fill('Der Zug nimmt die Brücke Nord bis [Ende].')
    await expect(page.getByTestId('briefing-save')).toBeEnabled()

    // WUN-61: eigenes Feld „Artillerie“ in der Einsatzunterstützung
    await page.locator('[data-testid="builder-block-unterstuetzung"] button[aria-expanded]').click()
    await page.getByTestId('support-quick').getByRole('button', { name: '+ Artillerie' }).click()
    await page.locator('[data-testid="builder-block-unterstuetzung"] textarea').last().fill('Zwei Mörser, Rufzeichen Donner')

    // Neuer Baustein aus der Bibliothek, „nur einmal“-Bausteine sind gesperrt
    await expect(page.getByTestId('builder-add-auftrag')).toBeDisabled()
    await page.getByTestId('builder-add-hinweis').click()
    await page.locator('[data-testid="builder-block-hinweis"] textarea').fill('Nachtsicht mitnehmen.')
    await shot(page, 'baukasten-editor', v)

    await page.getByTestId('briefing-save').click()
    const view = page.getByTestId('briefing-blocks-view')
    await expect(view).toContainText('Der Zug nimmt die Brücke Nord bis')
    await expect(view).toContainText('Artillerie')
    await expect(view).toContainText('Zwei Mörser, Rufzeichen Donner')
    await expect(view).toContainText('Nachtsicht mitnehmen.')
    // Leere Bausteine (z. B. Feindlage) erscheinen nicht, Abschnitte nummeriert
    await expect(view.locator('[data-block="feind"]')).toHaveCount(0)
    await expect(view.getByText('2.', { exact: true })).toBeVisible()
    await shot(page, 'baukasten-ansicht', v)

    // Abgeleitete Felder: Auftrag steht weiter im alten Feld (Gastansicht, Schalter aus)
    const r = await page.request.get(`/api/missions/${missionId}`)
    const data = (await r.json() as { briefing: { data: { auftrag?: string, sanitaet?: string, blocks?: unknown[] } } }).briefing.data
    expect(data.auftrag).toBe('Der Zug nimmt die Brücke Nord bis [Ende].')
    expect(data.blocks?.length).toBeGreaterThan(10)

    // Server: alter Editor darf ein Baukasten-Briefing nicht überschreiben, Fehler der Prüfliste sperren das Speichern
    const old = await page.request.post(`/api/missions/${missionId}/briefing`, { data: { data: { auftrag: 'alt' } } })
    expect(old.status()).toBe(409)
    const noOrder = await page.request.post(`/api/missions/${missionId}/briefing`, { data: { data: { blocks: [{ t: 'text', d: { label: 'X', text: 'Y' } }] } } })
    expect(noOrder.status()).toBe(400)
    expect(await noOrder.text()).toContain('Hauptevent ohne Auftrag')
  })
})

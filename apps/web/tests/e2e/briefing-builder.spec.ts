import { mkdirSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { and, eq, like, schema as s } from '@eudef/db'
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
    // Dreispaltig (Bibliothek · Bausteine · Live-Vorschau) erst bei breitem Fenster
    if (info.project.name !== 'mobile') await page.setViewportSize({ width: 1600, height: 900 })
    await page.goto(`/portal/missionen/${missionId}?tab=brief`)
    await page.getByTestId('briefing-edit').click()
    const builder = page.getByTestId('briefing-builder')
    await expect(builder).toBeVisible()
    // Layout wie im Mockup v2: Vorlagenzeile oben, links Prüfliste + Bausteine, rechts Bibliothek + Vorschau (Handy: Bibliothek darüber)
    await expect(page.getByTestId('builder-layout-bar')).toBeVisible()
    const libBox = (await page.getByTestId('builder-library').boundingBox())!
    const listBox = (await builder.boundingBox())!
    if (info.project.name === 'mobile') expect(libBox.y + libBox.height).toBeLessThanOrEqual(listBox.y)
    else expect(libBox.x).toBeGreaterThanOrEqual(listBox.x + listBox.width)
    // Breit: rechts die Live-Vorschau, Eingaben erscheinen sofort darin
    if (info.project.name !== 'mobile') {
      const live = page.getByTestId('briefing-live-preview')
      await expect(live).toBeVisible()
      expect((await live.boundingBox())!.x).toBeGreaterThanOrEqual(listBox.x + listBox.width)
    }
    // Hauptevent ohne Briefing: 5-Punkte-Befehl, Auftrag fehlt → Speichern gesperrt
    await expect(page.getByTestId('builder-block-abschnitt')).toHaveCount(5)
    await expect(page.getByTestId('builder-issues').locator('[data-level="error"]')).toContainText('Hauptevent ohne Auftrag')
    await expect(page.getByTestId('briefing-save')).toBeDisabled()

    await page.locator('[data-testid="builder-block-auftrag"] button[aria-expanded]').click()
    await page.locator('[data-testid="builder-block-auftrag"] textarea').fill('Der Zug nimmt die Brücke Nord bis [Ende].')
    if (info.project.name !== 'mobile') await expect(page.getByTestId('briefing-live-preview')).toContainText('Der Zug nimmt die Brücke Nord bis')
    await expect(page.getByTestId('briefing-save')).toBeEnabled()

    // WUN-61: eigenes Feld „Artillerie“ in der Einsatzunterstützung
    await page.locator('[data-testid="builder-block-unterstuetzung"] button[aria-expanded]').click()
    await page.getByTestId('support-quick').getByRole('button', { name: '+ Artillerie' }).click()
    await page.locator('[data-testid="builder-block-unterstuetzung"] textarea').last().fill('Zwei Mörser, Rufzeichen Donner')

    // WUN-66: „Auftrag“ als Ebene 2 → Unterabschnitt 1.1 unter „Lage“
    const sec2 = page.getByTestId('builder-block-abschnitt').nth(1)
    await sec2.locator('button[aria-expanded]').click()
    await sec2.getByTestId('section-level-2').click()
    await expect(sec2.getByTestId('section-level-2')).toHaveAttribute('aria-checked', 'true')
    await expect(sec2.locator('button[aria-expanded] strong')).toHaveText('1.1 Auftrag')
    await expect(page.getByTestId('builder-block-abschnitt').nth(2).locator('button[aria-expanded] strong')).toHaveText('2. Durchführung')
    await sec2.locator('button[aria-expanded]').click()

    // Leere Bausteine stehen in einer Zeile der Prüfliste, nicht einzeln
    await expect(page.getByTestId('builder-empties')).toContainText('Bausteine sind leer')
    await expect(page.getByTestId('builder-issues').locator('[data-level="warn"]')).toHaveCount(1)

    // Bibliothek ist eingeklappt, Klick klappt sie mit Suche auf
    await expect(page.getByTestId('builder-search')).toHaveCount(0)
    await page.getByTestId('builder-library-toggle').click()
    await page.getByTestId('builder-search').fill('hinweis')
    await expect(page.getByTestId('builder-add-hinweis')).toBeVisible()
    await expect(page.getByTestId('builder-add-auftrag')).toHaveCount(0)
    await page.getByTestId('builder-search').fill('')

    // Neuer Baustein aus der Bibliothek, „nur einmal“-Bausteine sind gesperrt
    await expect(page.getByTestId('builder-add-auftrag')).toBeDisabled()
    await expect(page.getByTestId('builder-add-auftrag')).toContainText('schon im Briefing')
    await page.getByTestId('builder-add-hinweis').click()
    // Vollbild: drei Spalten (Bibliothek · Bausteine · Vorschau), Esc schließt
    if (info.project.name !== 'mobile') {
      await page.getByTestId('briefing-fullscreen-toggle').click()
      const fs = page.getByTestId('briefing-fullscreen')
      await expect(fs).toBeVisible()
      const fl = (await fs.getByTestId('builder-library').boundingBox())!
      const fb = (await fs.getByTestId('briefing-builder').boundingBox())!
      const fp = (await fs.getByTestId('briefing-live-preview').boundingBox())!
      expect(fl.x + fl.width).toBeLessThanOrEqual(fb.x)
      expect(fb.x + fb.width).toBeLessThanOrEqual(fp.x)
      await page.keyboard.press('Escape')
      await expect(fs).toHaveCount(0)
    }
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
    await expect(view.locator('h3[data-level="2"]')).toContainText('1.1 Auftrag')
    // FED-11: auch hervorgehoben behält der Baustein seinen Buchstaben
    await expect(view.locator('[data-block="auftrag"]')).toContainText('a) Auftrag')
    await expect(view.locator('h3[data-level="1"]').first()).toContainText('1. Lage')
    await shot(page, 'baukasten-ansicht', v)

    // Abgeleitete Felder: Auftrag steht weiter im alten Feld (Gastansicht)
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

test.describe('Fahrzeuge im Briefing (WUN-59)', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Katalog pflegen, im Briefing wählen, Freitext in den Katalog übernehmen', async ({ page }, info) => {
    const v = variantOf(info.project.name)
    const me = await reset('fleeter', info)
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    let missionId: number
    try {
      await db.delete(s.catalogVehicle).where(like(s.catalogVehicle.name, `E2E-Fz-${v}-%`))
      await db.insert(s.featureFlag).values({ key: 'briefing.builder', stage: 'test', changedAt: new Date() }).onDuplicateKeyUpdate({ set: { stage: 'test' } })
      await db.insert(s.featureTester).values({ memberId: me.memberId! }).onDuplicateKeyUpdate({ set: { memberId: me.memberId! } })
      missionId = (await seedFlowMission(db, v, 'Fuhrpark', { type: 'off_duty' })).id
    }
    finally {
      await pool.end()
    }
    await page.waitForTimeout(5_500)
    await login(page, 'fleeter', info)

    // Katalog: Fahrzeug anlegen
    await page.goto('/portal/admin/katalog')
    const cat = page.getByTestId('catalog-vehicles')
    await cat.getByTestId('vehicle-new-name').fill(`E2E-Fz-${v}-Transporter`)
    await cat.getByTestId('vehicle-new-crew').fill('3')
    await cat.getByTestId('vehicle-new-passengers').fill('8')
    // Bewaffnung als Pills: Enter und Komma übernehmen, Backspace im leeren Feld nimmt die letzte weg
    const arms = cat.getByLabel('Bewaffnung des neuen Fahrzeugs')
    await arms.fill('MG3')
    await arms.press('Enter')
    await arms.pressSequentially('GMW 40 mm,Falsch,')
    await arms.press('Backspace')
    await expect(arms.locator('xpath=..').getByTestId('arm-pill')).toHaveText([/^MG3✕$/, /^GMW 40 mm✕$/])
    await cat.getByTestId('vehicle-add').click()
    await expect(cat.getByTestId('vehicle-row').filter({ has: page.locator(`input[value="E2E-Fz-${v}-Transporter"]`) })).toHaveCount(1)
    await shot(page, 'fahrzeuge-katalog', v)

    // Offduty startet mit dem Kurzbriefing, darin „Fahrzeuge & Fuhrpark“
    await page.goto(`/portal/missionen/${missionId}?tab=brief`)
    await page.getByTestId('briefing-edit').click()
    const blk = page.getByTestId('builder-block-fahrzeuge')
    await blk.locator('button[aria-expanded]').click()
    await blk.getByTestId('vehicle-search').fill(`E2E-Fz-${v}-Trans`)
    await blk.getByRole('button', { name: new RegExp(`E2E-Fz-${v}-Transporter`) }).click()
    await blk.getByTestId('vehicle-search').fill(`E2E-Fz-${v}-Beute`)
    await blk.getByTestId('vehicle-free').click()
    await expect(blk.getByTestId('briefing-vehicle')).toHaveCount(2)
    await blk.getByTestId('vehicle-to-catalog').click()
    await expect(blk.getByTestId('vehicle-to-catalog')).toHaveCount(0)
    await shot(page, 'fahrzeuge-editor', v)

    await page.getByTestId('briefing-save').click()
    const cards = page.getByTestId('briefing-blocks-view').getByTestId('vehicle-card')
    await expect(cards).toHaveCount(2)
    await expect(cards.first()).toContainText(`E2E-Fz-${v}-Transporter`)
    await expect(cards.first().getByTestId('vehicle-seats')).toContainText('3 Besatzung')
    await expect(cards.first().getByTestId('vehicle-seats')).toContainText('8 Passagiere')
    await expect(cards.first().getByTestId('vehicle-arms')).toContainText('GMW 40 mm')
    await expect(page.getByTestId('briefing-blocks-view').getByTestId('vehicle-sum')).toContainText('2 Fahrzeuge · zusammen 3 Besatzung + 8 Passagiere')
    await expect(cards.last()).toContainText(`E2E-Fz-${v}-Beute`)
    await shot(page, 'fahrzeuge-ansicht', v)

    // FED-15: Fahrzeug entfernen mit Grund → Verlauf + Kasten „Letzte Änderung“, Nachricht an den Hauptzeus (hier Bauer)
    await page.getByTestId('briefing-edit').click()
    const blk2 = page.getByTestId('builder-block-fahrzeuge')
    // Der Baustein kann noch offen sein (dann gibt es weitere Aufklapp-Knöpfe in den Fahrzeugzeilen)
    const head2 = blk2.locator('button[aria-expanded]').first()
    if (await head2.getAttribute('aria-expanded') === 'false') await head2.click()
    await blk2.getByTestId('briefing-vehicle').last().getByRole('button', { name: 'Fahrzeug entfernen' }).click()
    await page.getByTestId('briefing-reason').fill('Kein Fahrer für den Beute-Wagen')
    await page.getByTestId('briefing-save').click()
    await expect(cards).toHaveCount(1)
    const last = page.getByTestId('briefing-last-change')
    await expect(last).toContainText('Grund: „Kein Fahrer für den Beute-Wagen“')
    await last.locator('summary').click()
    await expect(last).toContainText(`Fahrzeug entfernt: E2E-Fz-${v}-Beute`)

    const { db: db2, pool: pool2 } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      const [mission] = await db2.select({ title: s.mission.title }).from(s.mission).where(eq(s.mission.id, missionId))
      const notes = await db2.select({ body: s.notification.body }).from(s.notification)
        .where(and(eq(s.notification.title, `Briefing geändert: ${mission!.title}`), like(s.notification.body, '%Beute-Wagen%')))
      expect(notes.at(-1)?.body).toContain('Grund: Kein Fahrer für den Beute-Wagen')
      expect(notes.at(-1)?.body).toContain(`• Fahrzeug entfernt: E2E-Fz-${v}-Beute`)
      const rows = await db2.select().from(s.catalogVehicle).where(like(s.catalogVehicle.name, `E2E-Fz-${v}-%`))
      expect(rows.length).toBe(2)
      const t = rows.find(r => r.name.endsWith('Transporter'))!
      expect({ crew: t.crew, passengers: t.passengers }).toEqual({ crew: 3, passengers: 8 })
      expect(typeof t.arms === 'string' ? JSON.parse(t.arms) : t.arms).toEqual(['MG3', 'GMW 40 mm'])
    }
    finally {
      await pool2.end()
    }
  })
})

test.describe('Fahrzeugarten selbst pflegen', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Art anlegen, Platzhalter hochladen, im Katalog nutzen, umbenennen, erst ungenutzt löschen', async ({ page }, info) => {
    const v = variantOf(info.project.name)
    await reset('kindkeeper', info)
    const art = `E2E-Art-${v} Raupe`
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      await db.delete(s.catalogVehicle).where(like(s.catalogVehicle.name, `E2E-FzA-${v}-%`))
      await db.delete(s.catalogVehicleKind).where(like(s.catalogVehicleKind.name, `E2E-Art-${v}%`))
    }
    finally {
      await pool.end()
    }
    await login(page, 'kindkeeper', info)
    await page.goto('/portal/admin/katalog')
    const kinds = page.getByTestId('catalog-vehicle-kinds')
    await expect(kinds.getByTestId('vehicle-kind-row').first()).toBeVisible()

    // Neue Art, eigener Platzhalter
    await kinds.getByTestId('vehicle-kind-new').fill(art)
    await kinds.getByTestId('vehicle-kind-add').click()
    const row = kinds.getByTestId('vehicle-kind-row').filter({ has: page.locator(`input[value="${art}"]`) })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('nicht genutzt')
    await row.getByRole('button', { name: `Platzhalter für ${art}` }).click()
    await kinds.getByTestId('vehicle-kind-image-file').setInputFiles({ name: 'raupe.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') })
    await expect(row).toContainText('eigener Platzhalter')
    await expect(row.getByTestId('vehicle-kind-placeholder')).toBeVisible()

    // Fahrzeug mit der neuen Art zeigt den Platzhalter
    const cat = page.getByTestId('catalog-vehicles')
    await cat.getByTestId('vehicle-new-name').fill(`E2E-FzA-${v}-Kran`)
    await cat.locator('form select').first().selectOption({ label: art })
    await cat.getByTestId('vehicle-add').click()
    const veh = cat.getByTestId('vehicle-row').filter({ has: page.locator(`input[value="E2E-FzA-${v}-Kran"]`) })
    await expect(veh.getByTestId('vehicle-kind-placeholder')).toBeVisible()
    await expect(row).toContainText('1 Fahrzeug')

    // Umbenennen wirkt überall, Löschen erst ohne Fahrzeuge
    await row.locator('input').fill(`${art} 2`)
    await row.locator('input').blur()
    const row2 = kinds.getByTestId('vehicle-kind-row').filter({ has: page.locator(`input[value="${art} 2"]`) })
    await expect(row2).toHaveCount(1)
    await expect(veh.locator('select').first().locator('option:checked')).toHaveText(`${art} 2`)
    await expect(row2.getByRole('button', { name: 'Löschen' })).toBeDisabled()
    await veh.getByRole('button', { name: 'Entfernen' }).click()
    await veh.getByRole('button', { name: 'Wirklich entfernen?' }).click()
    await expect(row2).toContainText('nicht genutzt')
    await row2.getByRole('button', { name: 'Löschen' }).click()
    await row2.getByRole('button', { name: 'Wirklich löschen?' }).click()
    await expect(kinds.getByTestId('vehicle-kind-row').filter({ has: page.locator(`input[value="${art} 2"]`) })).toHaveCount(0)
    await shot(page, 'fahrzeugarten', v)
  })
})

test.describe('Sichtbarkeit je Baustein (WUN-62)', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Mitglied sieht Verborgenes nicht, Gast nur Freigegebenes, Leitung alles mit Markierung', async ({ page }, info) => {
    const v = variantOf(info.project.name)
    const peeker = await reset('peeker', info)
    const boss = await reset('visboss', info)
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    let missionId: number
    try {
      await db.insert(s.featureFlag).values({ key: 'briefing.builder', stage: 'test', changedAt: new Date() }).onDuplicateKeyUpdate({ set: { stage: 'test' } })
      // Nur die Leitung hat den Schalter: Das Mitglied muss das Baukasten-Briefing trotzdem vollständig lesen können
      await db.delete(s.featureTester).where(eq(s.featureTester.memberId, peeker.memberId!))
      await db.insert(s.featureTester).values({ memberId: boss.memberId! }).onDuplicateKeyUpdate({ set: { memberId: boss.memberId! } })
      missionId = (await seedFlowMission(db, v, 'Verdeckt', { type: 'off_duty' })).id
      const blocks = [
        { t: 'text', id: 'alle', d: { label: 'Für alle', text: 'E2E-Offener Text' } },
        { t: 'codes', id: 'fhr', vis: { who: 'fuehrung' }, d: { codes: [{ code: 'E2E-Geheimcode', meaning: 'Rückzug' }], text: '' } },
        { t: 'text', id: 'spaet', vis: { from: 'beginn' }, d: { label: 'Später', text: 'E2E-Erst zum Beginn' } },
        { t: 'hinweis', id: 'gast', vis: { gast: true }, d: { level: 'info', title: 'Willkommen', text: 'E2E-Gastgruss' } },
      ]
      await db.insert(s.briefing).values({ missionId, data: { blocks } }).onDuplicateKeyUpdate({ set: { data: { blocks } } })
    }
    finally {
      await pool.end()
    }
    await page.waitForTimeout(5_500)

    // Mitglied ohne Rolle: Führungs- und Beginn-Baustein verlassen den Server nicht
    await login(page, 'peeker', info)
    const raw = await (await page.request.get(`/api/missions/${missionId}`)).text()
    expect(raw).toContain('E2E-Offener Text')
    expect(raw).not.toContain('E2E-Geheimcode')
    expect(raw).not.toContain('E2E-Erst zum Beginn')
    await page.goto(`/portal/missionen/${missionId}?tab=brief`)
    const view = page.getByTestId('briefing-blocks-view')
    await expect(view).toContainText('E2E-Offener Text')
    await expect(view).not.toContainText('E2E-Geheimcode')
    await expect(page.getByTestId('block-vis-mark')).toHaveCount(0)

    // Gastansicht: nur der freigegebene Hinweis
    const guest = await (await page.request.get(`/api/public/missions/${missionId}`)).text()
    expect(guest).toContain('E2E-Gastgruss')
    expect(guest).not.toContain('E2E-Offener Text')
    expect(guest).not.toContain('E2E-Geheimcode')

    // Leitung: alles, eingeschränkte Bausteine markiert; Sichtbarkeit im Reiter ändern
    await page.context().clearCookies()
    await login(page, 'visboss', info)
    await page.goto(`/portal/missionen/${missionId}?tab=brief`)
    await expect(view).toContainText('E2E-Geheimcode')
    await expect(view).toContainText('E2E-Erst zum Beginn')
    await expect(page.getByTestId('block-vis-mark')).toHaveCount(2)
    await shot(page, 'sichtbarkeit-ansicht', v)

    await page.getByTestId('briefing-edit').click()
    await page.locator('[data-testid="builder-block-text"]').first().locator('button[aria-expanded]').click()
    await page.getByTestId('builder-tab-sichtbarkeit').click()
    await page.getByTestId('vis-who-teilnehmer').click()
    await expect(page.locator('[data-testid="builder-block-text"]').first().getByTestId('builder-vis-chip')).toHaveText('Teilnehmer')
    await shot(page, 'sichtbarkeit-editor', v)
    await page.getByTestId('briefing-save').click()
    await expect(page.getByTestId('block-vis-mark')).toHaveCount(3)

    // Jetzt sieht das Mitglied (nicht angemeldet) auch den offenen Text nicht mehr
    await page.context().clearCookies()
    await login(page, 'peeker', info)
    const after = await (await page.request.get(`/api/missions/${missionId}`)).text()
    expect(after).not.toContain('E2E-Offener Text')
  })
})

test.describe('Baustein „Weiterführendes“ (WUN-60)', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Further Reading wird zum Baustein, verbotene Links sperren das Speichern', async ({ page }, info) => {
    const v = variantOf(info.project.name)
    const me = await reset('librarian', info)
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    let missionId: number
    try {
      for (const key of ['briefing.builder', 'briefing.reading']) await db.insert(s.featureFlag).values({ key, stage: 'test', changedAt: new Date() }).onDuplicateKeyUpdate({ set: { stage: 'test' } })
      await db.insert(s.featureTester).values({ memberId: me.memberId! }).onDuplicateKeyUpdate({ set: { memberId: me.memberId! } })
      missionId = (await seedFlowMission(db, v, 'Lesestoff', { type: 'off_duty' })).id
      const data = { blocks: [{ t: 'text', id: 'x', d: { label: 'Intro', text: 'E2E-Einstieg' } }], reading: [{ title: 'E2E-Altes Dokument', url: 'https://docs.google.com/document/d/e2e' }] }
      await db.insert(s.briefing).values({ missionId, data }).onDuplicateKeyUpdate({ set: { data } })
    }
    finally {
      await pool.end()
    }
    await page.waitForTimeout(5_500)
    await login(page, 'librarian', info)
    await page.goto(`/portal/missionen/${missionId}?tab=brief`)
    // Ohne Baustein steht Further Reading weiter als eigener Abschnitt
    await expect(page.getByTestId('briefing-reading')).toContainText('E2E-Altes Dokument')

    await page.getByTestId('briefing-edit').click()
    const blk = page.getByTestId('builder-block-lesen')
    await expect(blk).toHaveCount(1)
    await blk.locator('button[aria-expanded]').click()
    await expect(blk.getByTestId('reading-url')).toHaveValue('https://docs.google.com/document/d/e2e')
    await blk.getByTestId('reading-add').click()
    await blk.getByTestId('reading-title').last().fill('E2E-Fremd')
    await blk.getByTestId('reading-url').last().fill('https://example.org/x')
    await expect(page.getByTestId('builder-issues').locator('[data-level="error"]')).toContainText('Link 2')
    await expect(page.getByTestId('briefing-save')).toBeDisabled()
    await blk.getByTestId('reading-url').last().fill('https://cloud.eudef.eu/s/e2e')
    await expect(page.getByTestId('briefing-save')).toBeEnabled()
    await shot(page, 'weiterfuehrendes-editor', v)
    await page.getByTestId('briefing-save').click()

    const view = page.getByTestId('briefing-blocks-view')
    await expect(view.getByTestId('block-lesen').getByTestId('reading-link')).toHaveCount(2)
    await expect(page.getByTestId('briefing-reading')).toHaveCount(0)
    await shot(page, 'weiterfuehrendes-ansicht', v)
    const r = await page.request.get(`/api/missions/${missionId}`)
    const reading = (await r.json() as { briefing: { data: { reading?: { url: string }[] } } }).briefing.data.reading
    expect(reading?.map(x => x.url)).toEqual(['https://docs.google.com/document/d/e2e', 'https://cloud.eudef.eu/s/e2e'])

    // Server: verbotener Link im Baustein → 400
    const bad = await page.request.post(`/api/missions/${missionId}/briefing`, { data: { data: { blocks: [{ t: 'lesen', d: { links: [{ title: 'X', url: 'https://example.org' }] } }] } } })
    expect(bad.status()).toBe(400)
  })
})

test.describe('Baukasten im Erstell-Assistenten', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('„Mission erstellen“ zeigt den Baukasten, auch nach Neuladen', async ({ page }, info) => {
    const me = await reset('drafter', info)
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      await db.insert(s.featureFlag).values({ key: 'briefing.builder', stage: 'test', changedAt: new Date() }).onDuplicateKeyUpdate({ set: { stage: 'test' } })
      await db.insert(s.featureTester).values({ memberId: me.memberId! }).onDuplicateKeyUpdate({ set: { memberId: me.memberId! } })
    }
    finally {
      await pool.end()
    }
    await page.waitForTimeout(5_500)
    const errors: string[] = []
    page.on('console', m => m.type() === 'error' && /before initialization/.test(m.text()) && errors.push(m.text()))
    await login(page, 'drafter', info)
    await page.goto('/portal/missionen/neu')
    await expect(page.getByTestId('briefing-builder')).toBeVisible()
    await expect(page.getByTestId('builder-block-auftrag')).toHaveCount(1)
    // Vorlagenzeile oben, Bibliothek links neben den Bausteinen bzw. im schmalen Assistenten darüber
    await expect(page.getByTestId('builder-layout-bar')).toBeVisible()
    // Layout kann sich nach dem Laden (Schriften, Entwurf) noch setzen: bis dahin wiederholt prüfen
    await expect.poll(async () => {
      const lib = (await page.getByTestId('builder-library').boundingBox())!
      const list = (await page.getByTestId('briefing-builder').boundingBox())!
      return lib.x >= list.x + list.width || lib.y + lib.height <= list.y
    }).toBe(true)
    // Abschnitte nummeriert
    await expect(page.getByTestId('builder-block-abschnitt').first()).toContainText('1.')
    const r = await page.reload()
    expect(r?.status()).toBe(200)
    await expect(page.getByTestId('briefing-builder')).toBeVisible()
    expect(errors).toEqual([])
  })
})

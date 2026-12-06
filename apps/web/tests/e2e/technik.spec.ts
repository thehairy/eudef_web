import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { eq, schema } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { E2E_MISSION, openDb, seedModset } from './support/seed.ts'

/**
 * Phase 8 (vorgezogen): 05 Lexikon & Technik, 05.1 Modset mit Preset-Download und Editor, 07 Changelog,
 * Links von Dashboard und Einsatzseite. Eigene Personen („Leser“, „Techniker“, „Chronist“).
 * Modset und Guides gibt es nur einmal: Ändern nur im Desktop-Lauf, und jede Änderung wird zurückgenommen.
 */

const url = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!

async function e2eModset() {
  const { db, pool } = openDb(url())
  try {
    return await seedModset(db)
  }
  finally {
    await pool.end()
  }
}

test.describe('Lexikon, Modset und Changelog', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'default' })

  test('Lexikon: Technik, Sync-Anleitung, Guides, Bereiche, Zeitarten und Rangordnung (LX-01 bis LX-05)', async ({ page }, info) => {
    await reset('reader', info)
    await login(page, 'reader', info)
    await page.goto('/portal/lexikon')
    await expect(page.getByRole('heading', { name: 'Lexikon & Technik' })).toBeVisible()
    await expect(page.getByTestId('lex-teamspeak')).toContainText('ts.example.invalid')
    await expect(page.getByTestId('lex-teamspeak')).toContainText('Anwärter buchen ihn in ihrem Profil')
    await expect(page.getByTestId('lex-server')).toContainText('GAMESERVER')
    await expect(page.getByText('MODPACK-SYNC IN 5 SCHRITTEN')).toBeVisible()
    await expect(page.getByText('Preset laden, Spiel starten, Server per Direktverbindung beitreten.')).toBeVisible()
    for (const g of ['Medizinsystem & Interaktionsmenü', 'Funkgeräte, Netze & Funkdisziplin', 'Performance-Optimierung', 'Ränge & Beförderungen']) {
      await expect(page.getByTestId('lex-guides')).toContainText(g)
    }
    await expect(page.getByRole('button', { name: 'Guides bearbeiten' })).toHaveCount(0)
    await expect(page.getByTestId('lex-areas')).toContainText('E2E-Bereich')
    await expect(page.getByTestId('lex-areas')).toContainText(/keine Weitergabe|gibt weiter/)
    for (const k of ['Einsatzzeit', 'Ausbildungszeit', 'Besondere', 'Offduty']) await expect(page.getByRole('region', { name: 'Zeitarten' })).toContainText(k)
    const ranks = page.getByTestId('lex-ranks')
    await expect(ranks).toContainText('E2E-Gruppe')
    await expect(ranks).toContainText('E2E-Tabelle')
    await expect(ranks).toContainText('E2E-Gefreiter')
    await expect(ranks.getByRole('columnheader', { name: 'TAGE MIN/REG' }).first()).toBeVisible()
    await expect(page.getByTestId('lex-avg')).toHaveText(/^\d+(,\d+)? h$/)
    // „Zum Modset“ führt zu 05.1
    await page.getByRole('link', { name: 'Zum Modset' }).click()
    await expect(page).toHaveURL(/\/portal\/modset$/)
  })

  test('Modset: DLCs, optionale Mods, Preset-Name und Download wie aus dem Launcher (LX-06 bis LX-09, LX-12)', async ({ page }, info) => {
    test.skip(!(await e2eModset()), 'lokale Datenbank hat ein echtes Modset')
    await reset('reader', info)
    await login(page, 'reader', info)
    await page.goto('/portal/modset')
    await expect(page.getByTestId('modset-stand')).toHaveText(/^Stand v\d+\.\d+\.\d+ · aktualisiert am \d\d\.\d\d\.\d{4}/)
    await expect(page.getByRole('button', { name: 'Modset bearbeiten' })).toHaveCount(0)
    await page.evaluate(() => localStorage.removeItem('eudef.modset'))
    await page.reload()

    const name = page.getByTestId('preset-name')
    const meta = page.getByTestId('preset-meta')
    await expect(name).toHaveText(/^E2E Core v\d+\.\d+\.\d+$/)
    await expect(meta).toContainText('2 DLC-Kompatibilität')

    // Gekauft → keine Kompatibilitätsdaten, DLC steht in der DLC-Liste
    await page.getByRole('radiogroup', { name: 'E2E DLC Nord' }).getByLabel('Gekauft', { exact: true }).check()
    await expect(meta).toContainText('1 DLC-Kompatibilität')
    await expect(page.getByTestId('modset-preset')).toContainText('DLCs im Preset')
    await expect(page.getByTestId('modset-preset').getByText('E2E DLC Nord')).toBeVisible()

    // Option ohne Workshop-ID ist gesperrt; eine optionale Mod macht das Preset zu „Additional“, ihre Abhängigkeit kommt mit
    await expect(page.getByRole('checkbox', { name: 'E2E Option ohne ID' })).toBeDisabled()
    await expect(page.getByText('Workshop-ID fehlt')).toBeVisible()
    await page.getByRole('checkbox', { name: 'E2E Option Karte' }).check()
    await expect(name).toHaveText(/^E2E Additional v\d+\.\d+\.\d+$/)
    await expect(meta).toContainText('1 optional · 1 Abhängigkeit')
    await page.getByRole('button', { name: 'Info zu E2E Option Karte' }).click()
    await expect(page.getByText('Kontrastreiche Karte.')).toBeVisible()

    // Gruppe mit genau einer Auswahl hat „Ohne“
    const inv = page.getByRole('group', { name: /E2E Inventar/ })
    await expect(inv.getByRole('radio', { name: 'Ohne' })).toBeChecked()
    await inv.getByRole('radio', { name: 'E2E Inventar A' }).check()
    await expect(inv.getByRole('radio', { name: 'Ohne' })).not.toBeChecked()
    await inv.getByRole('radio', { name: 'Ohne' }).check()

    // Mod-Liste in Ladereihenfolge: Compat zuerst, Abhängigkeit „für …“
    await page.getByRole('button', { name: /^Alle \d+ Mods anzeigen$/ }).click()
    const list = page.getByTestId('preset-list')
    await expect(list.locator('li').first()).toContainText('E2E Compat Süd (statt E2E DLC Süd · lädt zuerst)')
    await expect(list).toContainText('E2E Abhängigkeit (für E2E Option Karte)')

    // Download: Launcher-Datei mit Preset-Namen
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('preset-download').click()])
    expect(download.suggestedFilename()).toMatch(/^Arma 3 Preset E2E Additional v\d+\.\d+\.\d+\.html$/)
    const html = readFileSync((await download.path())!, 'utf8')
    expect(html.startsWith('<?xml version="1.0" encoding="utf-8"?>\n<html>\n  <!--Created by Arma 3 Launcher: https://arma3.com-->')).toBe(true)
    expect(html).toContain('<td data-type="DisplayName">E2E Abhängigkeit</td>')
    expect(html).toContain('<a href="http://store.steampowered.com/app/990001" data-type="Link">')

    // Die Auswahl bleibt nach dem Neuladen erhalten
    await page.reload()
    await expect(name).toHaveText(/^E2E Additional /)
  })

  test('Modset bearbeiten: Kern-Mod hinzufügen, SemVer-Vorschau, speichern und zurücknehmen (LX-10, LX-13, RE-12)', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Modset gibt es nur einmal: nur im Desktop-Lauf ändern')
    test.skip(!(await e2eModset()), 'lokale Datenbank hat ein echtes Modset')
    await reset('techie', info)
    await login(page, 'techie', info)
    await page.goto('/portal/modset')
    const before = (await page.getByTestId('modset-stand').textContent())!.match(/v(\d+)\.(\d+)\.(\d+)/)!
    const [M, N] = [Number(before[1]), Number(before[2])]

    await page.getByRole('button', { name: 'Modset bearbeiten' }).click()
    const editor = page.getByTestId('modset-editor')
    await expect(editor.getByTestId('modset-plan')).toContainText('Kern unverändert')
    await editor.getByLabel('Neuer Mod').fill('E2E Kern Drei')
    await editor.getByLabel('Workshop-ID', { exact: true }).fill('900003')
    await editor.getByLabel('An Position (optional)').fill('1')
    await editor.getByRole('button', { name: '+ Hinzufügen' }).click()
    await expect(editor.getByTestId('modset-core-row').first().getByLabel('Name')).toHaveValue('E2E Kern Drei')
    await expect(editor.getByTestId('modset-plan')).toContainText(`→ v${M}.${N + 1}.0 (Minor: 1 neu)`)
    await editor.getByRole('button', { name: 'E2E Kern Drei nach unten' }).click()
    await expect(editor.getByTestId('modset-core-row').nth(1).getByLabel('Name')).toHaveValue('E2E Kern Drei')
    await editor.getByTestId('modset-save').click()
    await expect(page.getByText(`Modset gespeichert – Stand v${M}.${N + 1}.0.`)).toBeVisible()
    await expect(page.getByTestId('modset-stand')).toContainText('von E2E-Techniker-1')

    // Zurücknehmen: entfernen → Major
    await page.getByRole('button', { name: 'Modset bearbeiten' }).click()
    await page.getByRole('button', { name: 'E2E Kern Drei entfernen' }).click()
    await expect(page.getByTestId('modset-plan')).toContainText(`→ v${M + 1}.0.0 (Major: 1 entfernt)`)
    await page.getByTestId('modset-save').click()
    await expect(page.getByTestId('modset-stand')).toContainText(`Stand v${M + 1}.0.0`)
  })

  test('Modset: Warnung je Mod, Version von Hand, ältere Version laden und löschen, Mods auf der Landingpage', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Modset gibt es nur einmal: nur im Desktop-Lauf ändern')
    test.skip(!(await e2eModset()), 'lokale Datenbank hat ein echtes Modset')
    await reset('techie', info)
    await login(page, 'techie', info)
    await page.goto('/portal/modset')
    await page.evaluate(() => localStorage.removeItem('eudef.modset'))
    await page.reload()
    try {
      await page.getByRole('button', { name: 'Modset bearbeiten' }).click()
      const editor = page.getByTestId('modset-editor')
      await editor.getByLabel('Warnung E2E Option Karte').fill('Nur für den Missionsbau – nicht auf dem Server laden.')
      await editor.getByLabel('E2E Kern Eins auf der Landingpage').check()
      await editor.getByTestId('modset-version').fill('v1.5.0')
      await editor.getByTestId('modset-save').click()
      await expect(page.getByText('Modset gespeichert – Stand v1.5.0.')).toBeVisible()

      // Warnung steht immer sichtbar an der Mod und, sobald gewählt, noch einmal am Preset
      await expect(page.getByTestId('modset-option-warning')).toContainText('Nur für den Missionsbau')
      await expect(page.getByTestId('preset-warnings')).toHaveCount(0)
      await page.getByRole('checkbox', { name: 'E2E Option Karte' }).check()
      await expect(page.getByTestId('preset-warnings')).toContainText('E2E Option Karte: Nur für den Missionsbau')

      // Die vorige Version bleibt im Archiv und lässt sich laden
      const versions = page.getByTestId('modset-versions')
      await expect(versions).toContainText('v1.5.0')
      await expect(versions).toContainText('v1.0.0')
      await page.getByTestId('modset-version-select').selectOption('v1.0.0')
      await expect(page).toHaveURL(/\?version=v1\.0\.0$/)
      await expect(page.getByTestId('modset-archived')).toContainText('Aktuell ist v1.5.0')
      await expect(page.getByTestId('preset-name')).toHaveText('E2E Additional v1.0.0')
      await expect(page.getByTestId('modset-option-warning')).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Modset bearbeiten' })).toHaveCount(0)

      // Zurück zur aktuellen, ältere Version löschen
      await page.getByRole('link', { name: 'Zur aktuellen Version' }).click()
      await expect(page.getByTestId('preset-name')).toHaveText('E2E Additional v1.5.0')
      await versions.getByRole('button', { name: 'v1.0.0 löschen' }).click()
      await versions.getByRole('button', { name: 'Wirklich löschen' }).click()
      await expect(page.getByText('Version v1.0.0 gelöscht.')).toBeVisible()
      await expect(versions).not.toContainText('v1.0.0')

      // Markierte Mod erscheint auf der Landingpage mit der Beschreibung aus dem Workshop (Steam-Attrappe), ohne Bild-BBCode
      await page.goto('/')
      const featured = page.getByTestId('landing-featured-mods')
      // Mods als Chips; ein Klick zeigt Beschreibung und Workshop-Link darunter in derselben Box
      const chip = featured.getByRole('button', { name: 'E2E Kern Eins' })
      await expect(chip).toHaveAttribute('aria-expanded', 'false')
      await expect(page.getByTestId('landing-mod-info')).toHaveCount(0)
      await chip.click()
      await expect(chip).toHaveAttribute('aria-expanded', 'true')
      const info = featured.getByTestId('landing-mod-info')
      await expect(info).toContainText('Erfundene Beschreibung aus dem Workshop für die Landingpage.')
      await expect(info).not.toContainText('example.invalid')
      await expect(info.getByRole('link', { name: 'STEAM WORKSHOP ↗' })).toHaveAttribute('href', /id=900001$/)
      await expect(featured.locator('img')).toHaveCount(0)
    }
    finally {
      await e2eModset()
    }
  })

  test('Guides pflegen mit „Modset & optionale Mods bearbeiten“ (LX-02)', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Guides gibt es nur einmal: nur im Desktop-Lauf ändern')
    await reset('techie', info)
    await login(page, 'techie', info)
    await page.goto('/portal/lexikon')
    const guides = page.getByTestId('lex-guides')
    await guides.getByRole('button', { name: 'Guides bearbeiten' }).click()
    await guides.getByRole('button', { name: '+ Guide' }).click()
    await guides.getByLabel('Kürzel').last().fill('E2E')
    await guides.getByLabel('Titel').last().fill('E2E-Leitfaden')
    await guides.getByLabel('Adresse').last().fill('https://example.org/e2e')
    await guides.getByRole('button', { name: 'Guides speichern' }).click()
    await expect(guides.getByRole('link', { name: /E2E-Leitfaden/ })).toHaveAttribute('href', 'https://example.org/e2e')
    await expect(guides.getByRole('link', { name: /Ränge & Beförderungen/ })).toHaveAttribute('href', '#rangordnung')
    // wieder entfernen
    await guides.getByRole('button', { name: 'Guides bearbeiten' }).click()
    await guides.getByRole('button', { name: 'E2E-Leitfaden entfernen' }).click()
    await guides.getByRole('button', { name: 'Guides speichern' }).click()
    await expect(guides).not.toContainText('E2E-Leitfaden')
  })

  test('Changelog: mit „Changelog pflegen“ Einträge anlegen, ändern und löschen; neueste oben mit „NEU“ (CL-01)', async ({ page }, info) => {
    const title = `E2E-Änderung ${variantOf(info.project.name)}-${Date.now().toString(36)}`
    await reset('reader', info)
    await login(page, 'reader', info)
    await page.goto('/portal/changelog')
    await expect(page.getByRole('heading', { name: 'Changelog', level: 1 })).toBeVisible()
    await expect(page.getByTestId('changelog-new')).toHaveCount(0)

    await reset('chronist', info)
    await page.context().clearCookies()
    await login(page, 'chronist', info)
    await page.goto('/portal/changelog')
    await page.getByTestId('changelog-new').click()
    const form = page.getByTestId('changelog-form')
    await form.getByLabel('Datum').fill('2099-12-31')
    await form.getByLabel('Titel').fill(title)
    await form.getByLabel('Tags (kommagetrennt)').fill('Portal, Modset')
    await form.getByLabel('Punkte (einer je Zeile)').fill('Erster Punkt\nZweiter Punkt')
    await form.getByRole('button', { name: 'Eintrag anlegen' }).click()
    const entry = page.getByTestId('changelog-entry').filter({ hasText: title })
    await expect(entry).toContainText('31.12.2099')
    await expect(entry).toContainText('Modset')
    await expect(entry.locator('ul li')).toHaveText(['Erster Punkt', 'Zweiter Punkt'])
    await expect(page.getByTestId('changelog-entry').first()).toContainText('NEU')

    await entry.getByRole('button', { name: `${title} bearbeiten` }).click()
    await page.getByTestId('changelog-form').getByLabel('Punkte (einer je Zeile)').fill('Nur ein Punkt')
    await page.getByTestId('changelog-form').getByRole('button', { name: 'Speichern' }).click()
    await expect(entry.locator('ul li')).toHaveText(['Nur ein Punkt'])

    await entry.getByRole('button', { name: `${title} löschen` }).click()
    await entry.getByRole('button', { name: 'Wirklich löschen' }).click()
    await expect(page.getByTestId('changelog-entry').filter({ hasText: title })).toHaveCount(0)
  })

  test('Dashboard und Einsatzseite verlinken das Modset-Preset (DB-15, MI-30)', async ({ page }, info) => {
    await reset('reader', info)
    await login(page, 'reader', info)
    await page.goto('/portal')
    await expect(page.getByRole('link', { name: 'Modset-Preset laden' })).toHaveAttribute('href', '/portal/modset')
    const { db, pool } = openDb(url())
    const [mission] = await db.select({ id: schema.mission.id }).from(schema.mission).where(eq(schema.mission.title, E2E_MISSION)).finally(() => pool.end())
    await page.goto(`/portal/missionen/${mission!.id}`)
    await expect(page.getByTestId('mission-modset')).toHaveAttribute('href', '/portal/modset')
    await page.getByRole('tab', { name: 'Briefing / OPORD' }).click()
    await expect(page.getByTestId('briefing-attachments').getByRole('link', { name: 'Modset-Preset (HTML) →' })).toHaveAttribute('href', '/portal/modset')
    await page.getByTestId('mission-modset').click()
    await expect(page).toHaveURL(/\/portal\/modset$/)
  })
})

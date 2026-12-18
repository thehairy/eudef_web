import { expect, test } from '@playwright/test'
import { inArray, schema } from '@eudef/db'
import { OTHER_GUILD_ID, variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * 06.8 Discord (nur Superuser „Herold“): Zugangsdaten mit verschlüsseltem Token, Verbindung testen gegen die
 * Discord-Attrappe, Funktionen mit Channel-Auswahl, Rollen-Zuordnung. Die Einstellung gibt es nur einmal:
 * geändert wird nur im Desktop-Lauf, am Ende wird sie gelöscht.
 */

const url = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!

async function cleanup() {
  const { db, pool } = openDb(url())
  try {
    await db.delete(schema.setting).where(inArray(schema.setting.key, ['discord', 'discord.messages']))
    await db.delete(schema.roleMapping).where(inArray(schema.roleMapping.externalId, ['900000000000000961', '900000000000000962']))
  }
  finally {
    await pool.end()
  }
}

test.describe('06.8 Discord', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'default' })

  test('Superuser richtet Bot, Channels und Rollen-Zuordnung ein', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Einstellung gibt es nur einmal: nur im Desktop-Lauf')
    await cleanup()
    await reset('herald', info)
    await login(page, 'herald', info)
    await page.goto('/portal/admin/discord')
    await expect(page.getByTestId('admin-discord')).toBeVisible()
    await expect(page.getByRole('link', { name: '06.4 Verbindungen' })).toBeVisible()
    await expect(page.getByTestId('admin-tab-discord')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('admin-tab-teamspeak')).toBeVisible()

    await page.getByTestId('discord-token').fill('mein-bot-token')
    await page.getByTestId('discord-save').click()
    await expect(page.getByText('Discord-Einstellungen gespeichert.').first()).toBeVisible()
    await expect(page.getByText('Stand: gesetzt (Adminpanel)')).toBeVisible()
    // Das Token kommt nie zurück an den Browser
    const api = await page.request.get('/api/admin/discord')
    expect(await api.text()).not.toContain('mein-bot-token')

    await page.getByTestId('discord-test').click()
    await expect(page.getByText('Bot EUDEF-Bot · Server „EUDEF Testserver“')).toBeVisible()

    // Andere Server-ID im Feld, ungespeichert: der Test lädt genau diesen Server
    await page.getByTestId('discord-guild').fill(OTHER_GUILD_ID)
    await expect(page.getByText('Anderer Server im Feld')).toBeVisible()
    await page.getByTestId('discord-test').click()
    await expect(page.getByText('Server „Zweiter Testserver“')).toBeVisible()
    await expect(page.getByLabel('Changelog: Channel')).toContainText('#anderswo')
    await page.getByTestId('discord-guild').fill('')
    await page.getByTestId('discord-test').click()
    await expect(page.getByText('Bot EUDEF-Bot · Server „EUDEF Testserver“')).toBeVisible()

    await page.getByTestId('discord-missions').locator('input').check()
    await page.getByLabel('Kategorie für neue Missionen').selectOption({ label: 'Missionen' })
    await expect(page.getByTestId('discord-placement')).toHaveValue('top')
    await page.getByTestId('discord-placement').selectOption('below')
    await page.getByLabel('Unter diesem Channel').selectOption({ label: '#regeln' })
    // Archiv als Forum: Tags werden wählbar
    await page.getByLabel('Archiv-Channel').selectOption({ label: 'Forum: einsatzarchiv · Events' })
    await page.getByLabel('Forum-Tag abgeschlossen').selectOption({ label: 'Abgeschlossen' })
    await page.getByLabel('Personalankündigung: Channel').selectOption({ label: '#personalankündigung' })
    await page.getByTestId('discord-save').click()
    await expect(page.getByText('Discord-Einstellungen gespeichert.').first()).toBeVisible()
    const saved = await (await page.request.get('/api/admin/discord')).json() as { settings: { missions: Record<string, string> } }
    expect(saved.settings.missions).toMatchObject({ placement: 'below', placementAnchorId: '900000000000000977', archiveChannelId: '900000000000000976', archiveTagDone: '900000000000000981' })

    await page.getByLabel('Quelle').selectOption({ label: 'OE' })
    await page.getByLabel('Eintrag im Portal').selectOption({ index: 1 })
    await page.getByLabel('Discord-Rolle').selectOption({ label: '1. OE' })
    await page.getByTestId('discord-mapping-add').click()
    await expect(page.getByTestId('discord-mapping')).toHaveCount(1)
    await expect(page.getByTestId('discord-mapping')).toContainText('1. OE')

    if (process.env.SCREENSHOT_DIR) {
      await page.setViewportSize({ width: 1440, height: 1560 })
      await page.getByRole('region', { name: /Notifications/i }).waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => {})
      await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/discord-admin.png` })
    }
    await cleanup()
  })

  test('Superuser gestaltet die Missions-Nachricht mit Vorschau und JSON', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Einstellung gibt es nur einmal: nur im Desktop-Lauf')
    await cleanup()
    await reset('herald', info)
    await login(page, 'herald', info)
    await page.goto('/portal/admin/discord')
    await page.getByTestId('discord-tab-messages').click()
    await expect(page.getByTestId('discord-messages')).toBeVisible()
    const preview = page.getByTestId('discord-preview-message')
    // Standard: Titel als Überschrift, Knopf zur Mission
    await expect(preview.getByRole('link', { name: /Anmeldung & Briefing/ })).toBeVisible()

    // Text ändern: Vorschau folgt sofort, Platzhalter per Klick an der Schreibmarke
    const first = page.getByLabel('Text (Markdown)').first()
    await first.fill('## Einsatz: ')
    await page.getByRole('button', { name: '{titel}' }).click()
    await expect(first).toHaveValue('## Einsatz: {titel}')
    await expect(preview).toContainText('Einsatz: ')
    await expect(preview).not.toContainText('{titel}')

    // Knopf ergänzen und speichern
    await page.getByTestId('dc-add-buttons-nested').first().click()
    // Die Bausteine bleiben in ihrer Spalte: breite Eingabefelder ragten sonst über „Übernehmen“ im JSON-Kasten
    const blocks = page.getByTestId('discord-messages').locator(':scope > :nth-child(3)')
    expect(await blocks.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    await page.getByTestId('dc-messages-save').click()
    await expect(page.getByText('Nachrichten gespeichert.', { exact: false }).first()).toBeVisible()
    type Api = { configs: Record<string, { enabled: boolean, format: string, text: string, delivery: string, split: boolean, components: { components: { content?: string }[] }[] }> }
    const api = await (await page.request.get('/api/admin/discord/messages')).json() as Api
    expect(api.configs['mission.intro']!.components[0]!.components[0]!.content).toBe('## Einsatz: {titel}')

    // Andere Nachricht: ausschalten, Text ändern, normale Nachricht mit Vorschau
    await page.getByTestId('dc-msg-mission.signup').click()
    await expect(page.getByTestId('dc-msg-title')).toHaveText('Anmeldung offen')
    await page.getByTestId('dc-msg-text').fill('Jetzt anmelden: {titel}')
    await expect(preview).toContainText('Jetzt anmelden: ')
    await page.getByTestId('dc-msg-enabled').click()
    await expect(page.getByTestId('dc-msg-mission.signup')).toContainText('Aus')
    // Persönlich: Ziel Channel ohne Channel wird beim Speichern abgelehnt
    await page.getByTestId('dc-msg-person.slotChanged').click()
    // Ziel Direktnachricht: Test an eine Nutzer-ID statt in einen Channel
    await expect(page.getByTestId('dc-test-send')).toBeDisabled()
    await page.getByTestId('dc-test-user').fill('900000000000000123')
    await expect(page.getByTestId('dc-test-send')).toBeEnabled()
    await page.getByTestId('dc-msg-delivery').selectOption('channel')
    await page.getByTestId('dc-messages-save').click()
    await expect(page.getByText(/Bitte einen Channel wählen/).first()).toBeVisible()
    await page.getByTestId('dc-msg-delivery').selectOption('mission')
    // 1st UP / 2nd UP: Haken „Eigener Text für 2nd UP“ öffnet den Reiter 2nd UP mit der bisherigen Vorlage
    await page.getByTestId('dc-msg-mission.uptier').click()
    await expect(page.getByTestId('dc-msg-mission.uptier2')).toHaveCount(0)
    await page.getByTestId('dc-msg-split').click()
    await expect(page.getByTestId('dc-msg-title')).toHaveText('2nd UP')
    await page.getByTestId('dc-msg-text').fill('Zweiter Aufruf: {up}')
    await expect(preview).toContainText('Zweiter Aufruf: 2nd UP')
    await page.getByTestId('dc-msg-split-mission.uptier').click()
    await expect(page.getByTestId('dc-msg-title')).toHaveText('1st UP / 2nd UP')
    await page.getByTestId('dc-messages-save').click()
    await expect(page.getByText('Nachrichten gespeichert.', { exact: false }).first()).toBeVisible()
    const api2 = await (await page.request.get('/api/admin/discord/messages')).json() as Api
    expect(api2.configs['mission.signup']).toMatchObject({ enabled: false, text: 'Jetzt anmelden: {titel}' })
    expect(api2.configs['person.slotChanged']!.delivery).toBe('mission')
    expect(api2.configs['mission.uptier']).toMatchObject({ split: true })
    expect(api2.configs['mission.uptier2']).toMatchObject({ enabled: true, text: 'Zweiter Aufruf: {up}' })
    await page.getByTestId('dc-msg-mission.intro').click()

    // JSON aus discord.builders übernehmen: Knöpfe mit Aktion gehen nicht und werden beim Speichern abgelehnt
    await page.getByTestId('dc-json-toggle').click()
    await page.getByTestId('dc-json').fill(JSON.stringify({ flags: 32768, components: [{ type: 17, accent_color: 0xFF0000, components: [{ type: 10, content: 'Aus dem Baukasten' }] }] }))
    await page.getByTestId('dc-json-take').click()
    await expect(preview).toContainText('Aus dem Baukasten')
    await page.getByTestId('dc-json-toggle').click()
    await page.getByTestId('dc-json').fill(JSON.stringify({ components: [{ type: 1, components: [{ type: 2, style: 1, custom_id: 'x', label: 'Aktion' }] }] }))
    await page.getByTestId('dc-json-take').click()
    await page.getByTestId('dc-messages-save').click()
    await expect(page.getByText(/Nur Link-Knöpfe/).first()).toBeVisible()

    if (process.env.SCREENSHOT_DIR) {
      await page.getByRole('button', { name: 'Verwerfen' }).click()
      await page.setViewportSize({ width: 1600, height: 1400 })
      await page.getByRole('region', { name: /Notifications/i }).waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => {})
      await page.screenshot({ path: `${process.env.SCREENSHOT_DIR}/discord-messages.png`, fullPage: true })
    }
    await cleanup()
  })

  test('ohne „Discord verwalten“ kein Zugriff', async ({ page }, info) => {
    await reset('reader', info)
    await login(page, 'reader', info)
    const res = await page.request.get('/api/admin/discord')
    expect(res.status()).toBe(403)
  })
})

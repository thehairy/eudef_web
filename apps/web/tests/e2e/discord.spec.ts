import { expect, test } from '@playwright/test'
import { eq, inArray, schema } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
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
    await db.delete(schema.setting).where(eq(schema.setting.key, 'discord'))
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
    await expect(page.getByRole('link', { name: '06.3 Verbindungen' })).toBeVisible()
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

    await page.getByTestId('discord-missions').locator('input').check()
    await page.getByLabel('Kategorie für neue Missionen').selectOption({ label: 'Missionen' })
    await page.getByLabel('Archiv-Channel').selectOption({ label: '#events' })
    await page.getByLabel('Personalankündigung: Channel').selectOption({ label: '#personalankündigung' })
    await page.getByTestId('discord-save').click()
    await expect(page.getByText('Discord-Einstellungen gespeichert.').first()).toBeVisible()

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

  test('ohne Superuser kein Zugriff', async ({ page }, info) => {
    await reset('reader', info)
    await login(page, 'reader', info)
    const res = await page.request.get('/api/admin/discord')
    expect(res.status()).toBe(403)
  })
})

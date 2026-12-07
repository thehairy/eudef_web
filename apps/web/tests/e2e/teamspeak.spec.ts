import { expect, type Page, test } from '@playwright/test'
import { eq, inArray, schema } from '@eudef/db'
import { hasDb, login, reset, who } from './support/login.ts'
import { openDb } from './support/seed.ts'
import { defaultState, type FakeTs3, startFakeTs3 } from './support/fake-ts3.ts'

/**
 * TeamSpeak (AN-05, AN-06): Superuser richtet die Anbindung im Adminpanel 06.7 ein, ordnet eine Servergruppe dem
 * Rang zu und wählt den In-Game-Channel; ein Mitglied verknüpft seine TS-Identität per Code und erscheint auf dem
 * Dashboard „im Einsatz“. Gegen die ServerQuery-Attrappe. Die Einstellung gibt es nur einmal: nur im Desktop-Lauf.
 */

const url = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!
const SHOTS = process.env.TS_SHOTS_DIR
const toast = (page: Page, text: string | RegExp) => page.locator('[data-slot="title"]').filter({ hasText: text })

async function clean() {
  const { db, pool } = openDb(url())
  try {
    await db.delete(schema.setting).where(inArray(schema.setting.key, ['teamspeak', 'teamspeak.presence']))
    await db.delete(schema.roleMapping).where(eq(schema.roleMapping.target, 'teamspeak'))
    await db.delete(schema.tsClient)
    await db.delete(schema.jobRun).where(eq(schema.jobRun.name, 'teamspeak:sync'))
  }
  finally {
    await pool.end()
  }
}

test.describe('TeamSpeak-Anbindung', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'serial' })
  const desktopOnly = (name: string) => name !== 'chromium'

  let fake: FakeTs3 | undefined
  test.beforeEach(({ browserName: _b }, info) => {
    test.skip(desktopOnly(info.project.name), 'eine gemeinsame Einstellung: nur im Desktop-Lauf')
  })
  test.beforeAll(async ({ browserName: _b }, info) => {
    if (desktopOnly(info.project.name)) return
    await clean()
    const state = defaultState()
    state.serverName = 'EUDEF Test-TS'
    state.clients = [
      { clid: 31, cldbid: 301, uid: 'e2e-ts-lauscher=', nickname: 'Lauscher im TS', cid: 3 },
      { clid: 32, cldbid: 302, uid: 'e2e-ts-gast=', nickname: 'Gast Probe', cid: 1 },
      { clid: 33, cldbid: 303, uid: 'e2e-ts-afk=', nickname: 'Muster AFK', cid: 5, away: true },
    ]
    fake = await startFakeTs3(state)
  })
  test.afterAll(async () => {
    if (!fake) return
    await fake.close()
    await clean()
  })

  test('Superuser richtet Verbindung, Zuordnung und In-Game-Channel ein', async ({ page }, info) => {
    await reset('tsadmin', info)
    await reset('tsuser', info)
    await login(page, 'tsadmin', info)
    await page.goto('/portal/admin/teamspeak')
    await expect(page.getByRole('heading', { name: 'TeamSpeak' })).toBeVisible()

    await page.getByTestId('ts-host').fill('127.0.0.1')
    await page.getByTestId('ts-query-port').fill(String(fake!.port))
    await page.getByTestId('ts-server-port').fill('9987')
    await page.getByTestId('ts-user').fill('portal')
    await page.getByTestId('ts-password').fill('geheim')
    await page.getByTestId('ts-enabled').click()
    await page.getByTestId('ts-save-connection').click()
    await expect(toast(page, 'Verbindung gespeichert.')).toBeVisible()
    await expect(page.getByTestId('ts-connection')).toContainText('gespeichert (verschlüsselt)')

    await page.getByTestId('ts-test').click()
    await expect(page.getByTestId('ts-test-result')).toContainText('Verbunden mit „EUDEF Test-TS“: 3 online')

    await page.getByTestId('ts-sync').click()
    await expect(toast(page, /Abgleich fertig/)).toBeVisible()
    await expect(page.getByTestId('ts-channel')).toHaveCount(5)

    // Rang → zwei Servergruppen in einem Schritt, In-Game-Channel „Einsatz“ samt Unterchannels
    await page.getByTestId('ts-map-source-id').selectOption({ label: 'E2E-Gefreiter' })
    const add = page.getByTestId('ts-map-group-add')
    const options = page.getByRole('listbox', { name: 'Servergruppe hinzufügen' }).getByRole('option')
    // Liste in TeamSpeak-Reihenfolge (sortid), nicht nach Name oder ID
    await add.click()
    await expect(options).toHaveText(['Server Admin', 'Jäger', 'Gefreiter', 'Mitglied', 'Guest'])
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/zuordnung-liste.png` })
    await options.filter({ hasText: 'Jäger' }).click()
    // Suche + Enter
    await add.fill('xyz')
    await expect(options).toHaveText([])
    await expect(page.getByText('Keine Treffer')).toBeVisible()
    await add.fill('gef')
    await expect(options).toHaveText(['Gefreiter'])
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/zuordnung-suche.png` })
    await add.press('Enter')
    await page.getByRole('button', { name: 'Gefreiter entfernen' }).click()
    await add.fill('mit')
    await add.press('Enter')
    await expect(page.getByTestId('ts-map-pill')).toHaveText([/Jäger/, /Mitglied/])
    if (SHOTS) await page.getByTestId('ts-mappings').screenshot({ path: `${SHOTS}/zuordnung-auswahl.png` })
    await page.getByTestId('ts-map-add').click()
    await expect(toast(page, '2 Gruppen zugeordnet.')).toBeVisible()
    await expect(page.getByTestId('ts-mapping-row')).toHaveCount(1)
    await expect(page.getByTestId('ts-mapping-row').getByTestId('ts-mapping-group')).toHaveText(['Jäger', 'Mitglied'].map(n => new RegExp(n)))
    // Schon zugeordnete Gruppen stehen für diesen Rang nicht mehr zur Auswahl
    await add.click()
    await expect(options).toHaveText(['Server Admin', 'Gefreiter', 'Guest'])
    await add.press('Escape')
    if (SHOTS) await page.getByTestId('ts-mappings').screenshot({ path: `${SHOTS}/zuordnung-gespeichert.png` })
    await page.getByTestId('ts-channel').filter({ hasText: 'Einsatz' }).click()
    await page.getByTestId('ts-save-channels').click()
    await expect(toast(page, 'In-Game-Channels gespeichert.')).toBeVisible()
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/admin.png`, fullPage: true })
  })

  test('Mitglied verknüpft TeamSpeak per Code und bekommt die Ranggruppe', async ({ page, browser }, info) => {
    await login(page, 'tsuser', info)
    await page.goto('/portal/konto')
    const card = page.getByTestId('teamspeak-link')
    await card.getByTestId('ts-start').click()
    await expect(page.getByTestId('ts-online-list')).toContainText('Lauscher im TS')
    await page.getByRole('button', { name: /Lauscher im TS/ }).click()
    await expect.poll(() => fake!.state.messages.length).toBe(1)
    expect(fake!.state.messages[0]!.clid).toBe(31)
    if (SHOTS) await card.screenshot({ path: `${SHOTS}/konto-code.png` })
    await page.getByTestId('ts-code').fill('000000')
    await page.getByTestId('ts-confirm').click()
    await expect(toast(page, /Der Code stimmt nicht/)).toBeVisible()
    const code = /(\d{6})/.exec(fake!.state.messages[0]!.text)![1]!
    await page.getByTestId('ts-code').fill(code)
    await page.getByTestId('ts-confirm').click()
    await expect(card).toContainText('Lauscher im TS')
    await expect(card.getByTestId('ts-unlink')).toBeVisible()

    // Abgleich anstoßen (sonst nächster Takt)
    const admin = await browser.newPage()
    await login(admin, 'tsadmin', info)
    await admin.goto('/portal/admin/teamspeak')
    await admin.getByTestId('ts-sync').click()
    // Der Takt im Website-Prozess kann schneller gewesen sein; entscheidend ist die Gruppe auf dem TS
    await expect(toast(admin, /Abgleich fertig|läuft gerade/)).toBeVisible()
    await expect.poll(() => [...fake!.state.membership.get(301) ?? []].sort()).toEqual(['10', '11'])
    await expect(admin.getByTestId('ts-link-row')).toContainText([who('tsuser', info).callsign])
    await admin.close()

    await page.reload()
    if (SHOTS) await page.getByTestId('teamspeak-link').screenshot({ path: `${SHOTS}/konto-verknuepft.png` })

    // Dashboard „Wer ist da“: Rufname statt TS-Name, im Einsatz (Unterchannel von „Einsatz“), Unverknüpfte als Gast
    await page.goto('/portal')
    const dash = page.getByTestId('dash-who')
    await expect(dash).toContainText('3 auf dem TS')
    await expect(dash.getByTestId('who-ingame')).toContainText(who('tsuser', info).callsign)
    await expect(dash.getByTestId('who-ingame').locator('li[data-ts="ingame"]')).toHaveCount(1)
    await expect(dash.getByTestId('who-ts')).toContainText('Gast Probe')
    await expect(dash.getByTestId('who-ts').locator('li[data-ts="away"]')).toContainText('ABWESEND')
    if (SHOTS) await dash.screenshot({ path: `${SHOTS}/dashboard.png` })

    // Trennen
    await page.goto('/portal/konto')
    await page.getByTestId('ts-unlink').click()
    await expect(toast(page, /Verknüpfung gelöst/)).toBeVisible()
    await expect(page.getByTestId('ts-start')).toHaveText('TeamSpeak verknüpfen')
  })
})

import { mkdirSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { eq, like, schema as s } from '@eudef/db'
import { STATUS_SETTING } from '@eudef/domain'
import { startFakeA2s } from './support/fake-a2s.ts'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, openNav, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Serverstatus: Superuser legt unter Verbindungen › Gameserver einen Server gegen eine A2S-Attrappe an, schaltet die
 * Prüfung ein, prüft sofort, kündigt eine Wartung an und schaltet die öffentliche Seite ein. Ein Mitglied sieht 05.3 mit
 * Spielernamen, die Leiste auf dem Dashboard und auf der Missionsseite IP, Port, Passwort und „Verbinden“ (Server offen
 * ab einer Stunde vor Beginn); ein Gast sieht /status ohne Namen und Adressen. Die Einstellung ist global, deshalb nur im Desktop-Lauf; am Ende wird alles
 * gelöscht. Mit SHOTS=<Ordner> entstehen Bildschirmfotos.
 */
const SHOTS = process.env.SHOTS
test.describe.configure({ mode: 'serial' })

async function shot(page: Page, name: string) {
  if (!SHOTS) return
  mkdirSync(SHOTS, { recursive: true })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
}

async function clearStatus() {
  const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
  try {
    await db.delete(s.statusNotice)
    await db.delete(s.statusSample)
    await db.delete(s.statusService)
    await db.delete(s.setting).where(eq(s.setting.key, STATUS_SETTING))
    await db.delete(s.mission).where(like(s.mission.title, 'E2E-Server %'))
    await db.delete(s.gameServer).where(like(s.gameServer.name, 'E2E-Probe%'))
    // Portal-Prüfung aus: sie wertet die Hintergrund-Jobs aus, und teamspeak.spec löscht parallel den Job-Stand von
    // teamspeak:sync → „Portal langsam“ verdrängte sonst die angekündigte Wartung im Seitenkopf (CI, 07.12.2026)
    await db.insert(s.setting).values({ key: STATUS_SETTING, value: { portal: { enabled: false } } })
  }
  finally {
    await pool.end()
  }
}

test.describe('Serverstatus', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('einrichten, Wartung ankündigen, Mitglied und Gast sehen den Stand', async ({ page, browser }, info) => {
    test.skip(variantOf(info.project.name) === 2, 'globale Einstellung: nur im Desktop-Lauf')
    await reset('statusboss', info)
    const viewer = await reset('statusviewer', info)
    await clearStatus()
    const fake = await startFakeA2s({ mission: 'E2E-Probe-Einsatz', players: [{ name: viewer.callsign, duration: 1800 }, { name: 'Gast-Probe', duration: 60 }] })
    try {
      /* Einrichten und sofort prüfen */
      await login(page, 'statusboss', info)
      await page.goto('/portal/admin/gameserver')
      const add = page.getByTestId('gameserver-new')
      await add.getByTestId('gs-name').fill('E2E-Probe-Server')
      await add.getByTestId('gs-host').fill('127.0.0.1')
      await add.getByTestId('gs-query-port').fill(String(fake.port))
      await add.getByTestId('gs-password').fill('probe-pw')
      await page.getByTestId('gs-add').click()
      await expect(page.getByTestId('gameservers')).toContainText('E2E-Probe-Server')
      await shot(page, 'gameserver')
      const serverId = Number((await page.getByTestId('gameservers').locator('[data-testid^="gs-row-"]', { hasText: 'E2E-Probe-Server' }).getAttribute('data-testid'))!.slice('gs-row-'.length))
      const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
      // Mission in 30 Minuten auf diesem Server: Zugangsdaten sind schon sichtbar (ab einer Stunde vor Beginn)
      const missionId = (await db.insert(s.mission).values({
        type: 'main_event', status: 'published', title: 'E2E-Server Einsatz', startsAt: new Date(Date.now() + 30 * 60_000), endsAt: new Date(Date.now() + 3 * 3_600_000), gameServerId: serverId,
      }))[0].insertId
      await pool.end()

      await page.goto('/portal/admin/status')
      await expect(page.getByTestId('status-services')).toContainText('Noch keine Prüfung')
      await page.getByTestId('status-game-enabled').locator('input').check()
      await expect(page.getByTestId('status-game-servers')).toContainText('1 mit „Status prüfen“')
      await page.getByTestId('status-public-toggle').locator('input').check()
      await page.getByTestId('status-settings-save').click()
      await expect(page.getByText('Einstellungen gespeichert').first()).toBeVisible()
      await page.getByTestId('status-check').click()
      await expect(page.getByTestId('status-services')).toContainText('E2E-Probe-Server')
      await expect(page.getByTestId('status-services').locator('li', { hasText: 'E2E-Probe-Server' })).toContainText('Betriebsbereit')

      /* Wartung ankündigen (Standard: in einer Stunde, zwei Stunden lang) */
      await page.getByTestId('status-kind-maintenance').click()
      await page.getByTestId('status-title').fill('E2E-Status Modset-Update')
      await page.getByTestId('status-body').fill('Neues Modset wird aufgespielt.')
      await page.getByTestId('status-save').click()
      await expect(page.getByTestId('status-notice-list')).toContainText('E2E-Status Modset-Update')
      await shot(page, 'admin')

      /* Mitglied: 05.3 mit Spielernamen, Leiste auf dem Dashboard */
      const ctx = await browser.newContext({ ...info.project.use })
      const p2 = await ctx.newPage()
      try {
        await login(p2, 'statusviewer', info)
        await p2.goto('/portal/status')
        const game = p2.getByTestId(`status-gs:${serverId}`)
        await expect(game).toContainText('E2E-Probe-Einsatz')
        await expect(p2.getByTestId('status-notices')).toContainText('E2E-Status Modset-Update')
        await game.getByRole('button', { name: /Wer ist auf dem Server/ }).click()
        await expect(game.getByTestId('status-players')).toContainText(viewer.callsign)
        await shot(p2, 'mitglied')
        await p2.goto('/portal')
        await expect(p2.getByTestId('dash-status')).toContainText('E2E-Probe-Server')
        // Statussymbol im Seitenkopf: Wartung beginnt in einer Stunde → Kurztext, Klick führt zur Statusseite
        const head = p2.getByTestId('status-header')
        await expect(head).toHaveAttribute('data-state', 'planned')
        await expect(head).toContainText(/Wartung (heute|morgen) \d\d:\d\d/)
        await shot(p2, 'dashboard')
        // Handy: Statusknopf steht im Schnellzugriff oben in der Navigation
        await openNav(p2)
        await head.click()
        await expect(p2).toHaveURL(/\/portal\/status$/)

        /* Missionsseite: Server offen → IP, Port, Passwort (verdeckt) und Verbinden */
        await p2.goto(`/portal/missionen/${missionId}`)
        const srv = p2.getByTestId('mission-gameserver')
        await expect(srv).toContainText('E2E-Probe-Server')
        await expect(srv.getByTestId('gs-ip')).toHaveText('127.0.0.1')
        await expect(srv.getByTestId('gs-port')).toHaveText('2302')
        await expect(srv.getByTestId('gs-pw')).not.toContainText('probe-pw')
        await srv.getByTestId('gs-pw-toggle').click()
        await expect(srv.getByTestId('gs-pw')).toHaveText('probe-pw')
        await expect(srv.getByTestId('gs-connect')).toHaveAttribute('href', /^steam:\/\/run\/107410\/\/-connect%3D127\.0\.0\.1%20-port%3D2302%20-password%3Dprobe-pw$/)
        await shot(p2, 'mission')
      }
      finally {
        await ctx.close()
      }

      /* Gast: öffentliche Seite ohne Namen */
      const guest = await browser.newContext({ ...info.project.use })
      const p3 = await guest.newPage()
      try {
        await p3.goto('/status')
        await expect(p3.getByTestId(`status-gs:${serverId}`)).toBeVisible()
        await expect(p3.getByTestId('status-notices')).toContainText('E2E-Status Modset-Update')
        await expect(p3.locator('body')).not.toContainText(viewer.callsign)
        await expect(p3.locator('body')).not.toContainText('127.0.0.1')
        await shot(p3, 'oeffentlich')
      }
      finally {
        await guest.close()
      }
    }
    finally {
      await fake.close()
      await clearStatus()
    }
  })
})

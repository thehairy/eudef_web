import { expect, test } from '@playwright/test'
import { eq, inArray, like, schema as s } from '@eudef/db'
import { BINGO_SETTING } from '@eudef/domain'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/*
 * Missions-Bingo: Superuser schaltet das Modul an (Discord-Post bleibt aus), ein Mitglied schaltet Bingo im Konto an,
 * sieht in der laufenden Mission den Reiter „Bingo“ und hakt ein Feld für sich ab. Der Mitspieler sieht die Abhakung,
 * auf seiner Karte bleibt sie offen. Der Superuser nimmt sie über „Abhakungen verwalten“ zurück.
 * Das Modul wird nur angeschaltet, nie wieder aus (Desktop- und Handy-Lauf teilen sich die Einstellung).
 */
test.describe('Missions-Bingo', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  // Die laufende Test-Mission stünde sonst auf der Landingpage („Nächste Einsätze“, max. 6) und verdrängt andere Tests
  // eslint-disable-next-line no-empty-pattern -- Playwright verlangt ein Objektmuster als erstes Argument
  test.afterEach(async ({}, info) => {
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      await db.delete(s.mission).where(like(s.mission.title, `E2E Bingo-Op ${variantOf(info.project.name)}`))
      await db.delete(s.bingoField).where(like(s.bingoField.text, `E2E Bingofeld ${variantOf(info.project.name)}%`))
    }
    finally {
      await pool.end()
    }
  })

  test('Modul an, Opt-in im Konto, Karte und Meldung in der laufenden Mission', async ({ page, browser }, info) => {
    const v = variantOf(info.project.name)
    const boss = await reset('bingoboss', info)
    const me = await reset('bingoplayer', info)
    const mate = await reset('bingomate', info)
    const title = `E2E Bingo-Op ${v}`
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    let missionId = 0
    try {
      await db.delete(s.mission).where(like(s.mission.title, title))
      const now = Date.now()
      missionId = (await db.insert(s.mission).values({
        type: 'main_event', status: 'published', title, mapName: 'Altis',
        startsAt: new Date(now - 10 * 60_000), endsAt: new Date(now + 2 * 3_600_000),
      }))[0].insertId
      await db.insert(s.signup).values([me, mate].map(p => ({ missionId, memberId: p.memberId!, status: 'yes' as const })))
      // Personen bleiben zwischen Läufen bestehen: Opt-in auf den Ausgangszustand
      await db.delete(s.bingoPlayer).where(inArray(s.bingoPlayer.memberId, [me.memberId!, mate.memberId!]))
      await db.insert(s.bingoPlayer).values({ memberId: mate.memberId! })
      await db.delete(s.bingoField).where(like(s.bingoField.text, `E2E Bingofeld ${v}%`))
      // Portal-Feld (ohne Ersteller) über den Mitspieler dieses Laufs: so landet es nie auf Karten des parallelen
      // Laufs (dort wäre es gesperrt)
      await db.insert(s.bingoField).values({ text: `E2E Bingofeld ${v}`, subjectId: mate.memberId! })
    }
    finally {
      await pool.end()
    }

    // Superuser: Modul an; der Discord-Post ist standardmäßig aus
    await login(page, 'bingoboss', info)
    await page.goto('/portal/admin/bingo')
    const enabled = page.getByTestId('bingo-enabled').getByRole('checkbox')
    if (!(await enabled.isChecked())) {
      await enabled.check()
      await page.getByTestId('bingo-save').click()
    }
    await expect(page.getByTestId('bingo-state')).toHaveText('An')
    await expect(page.getByTestId('bingo-pool')).toBeVisible()
    // Portal-Feld im Adminpanel anlegen und eines bearbeiten (liegt auf keiner Karte einer laufenden Runde)
    await page.getByTestId('bingo-new-text').fill(`E2E Bingofeld ${v} Portal-Neu`)
    await page.getByTestId('bingo-new-add').click()
    await expect(page.getByTestId('bingo-pool-row').filter({ hasText: `E2E Bingofeld ${v} Portal-Neu` })).toContainText('Portal')
    const editButton = page.getByRole('button', { name: `Feld „E2E Bingofeld ${v}“ bearbeiten` })
    await editButton.click()
    await page.getByTestId('bingo-edit-text').fill(`E2E Bingofeld ${v} geändert`)
    await page.getByTestId('bingo-edit-save').click()
    await expect(page.getByTestId('bingo-pool-edit')).toHaveCount(0)
    await expect(page.getByTestId('bingo-pool-row').filter({ hasText: `E2E Bingofeld ${v} geändert` })).toBeVisible()
    // Bingo-Ergebnis auf Discord ist ohne Einstellung aus (Schalter unter Discord → Nachrichten)
    const msgs = await (await page.request.get('/api/admin/discord/messages')).json() as { configs: Record<string, { enabled: boolean }> }
    expect(msgs.configs['mission.bingo']!.enabled).toBe(false)
    expect(boss.memberId).toBeTruthy()

    // Mitglied: ohne Opt-in kein Reiter, nach dem Anschalten im Konto schon
    const ctx = await browser.newContext({ ...info.project.use })
    const p2 = await ctx.newPage()
    await login(p2, 'bingoplayer', info)
    await p2.goto(`/portal/missionen/${missionId}`)
    await expect(p2.getByTestId('tab-slots')).toBeVisible()
    await expect(p2.getByTestId('tab-bingo')).toHaveCount(0)
    await p2.goto('/portal/konto')
    await p2.getByTestId('bingo-join').getByRole('checkbox').check()
    await expect(p2.getByTestId('bingo-notify')).toBeVisible()

    await p2.goto(`/portal/missionen/${missionId}?tab=bingo`)
    const cells = p2.getByTestId('bingo-cell')
    await expect(cells).toHaveCount(25)
    await expect(cells.nth(12)).toHaveText(/EUDEF/)
    const target = cells.filter({ hasNotText: /AUTO|FREI/ }).first()
    const text = (await target.locator('span').last().textContent())!.trim()
    await target.click()
    await expect(target).toHaveAttribute('aria-pressed', 'true')
    await expect(p2.getByTestId('bingo-feed-row').filter({ hasText: text })).toContainText('von dir abgehakt')

    // Mitspieler sieht die Abhakung, auf seiner Karte bleibt das Feld offen
    const ctx2 = await browser.newContext({ ...info.project.use })
    const p3 = await ctx2.newPage()
    await login(p3, 'bingomate', info)
    await p3.goto(`/portal/missionen/${missionId}?tab=bingo`)
    await expect(p3.getByTestId('bingo-feed-row').filter({ hasText: text })).toContainText(`${me.callsign} hat abgehakt`)
    await expect(p3.getByTestId('bingo-cell').filter({ hasText: text }).and(p3.locator('[aria-pressed="true"]'))).toHaveCount(0)
    await expect(p3.getByTestId('bingo-manage-open')).toHaveCount(0)
    await ctx.close()
    await ctx2.close()

    // Superuser (spielt nicht mit): Seitenleiste mit allen Karten, nimmt die Abhakung zurück
    await page.goto(`/portal/missionen/${missionId}?tab=bingo`)
    await expect(page.getByTestId('bingo-spectator')).toBeVisible()
    await page.getByTestId('bingo-manage-open').click()
    const drawer = page.getByTestId('bingo-manage')
    const player = drawer.getByTestId('bingo-manage-player').filter({ hasText: me.callsign })
    await player.getByRole('button', { name: new RegExp(me.callsign) }).click()
    const cell = player.getByTestId('bingo-manage-cell').filter({ hasText: text })
    await expect(cell).toHaveAttribute('aria-pressed', 'true')
    await cell.click()
    await expect(cell).toHaveAttribute('aria-pressed', 'false')
    await drawer.getByTestId('bingo-manage-close').click()
    await expect(drawer).toHaveCount(0)

    const check = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      const reports = await check.db.select().from(s.bingoReport).where(eq(s.bingoReport.missionId, missionId))
      // zurückgenommen: keine Abhakung von „me“ mehr
      expect(reports.map(r => r.reportedById)).not.toContain(me.memberId)
      const [setting] = await check.db.select().from(s.setting).where(eq(s.setting.key, BINGO_SETTING))
      expect((setting?.value as { enabled?: boolean } | undefined)?.enabled).toBe(true)
    }
    finally {
      await check.pool.end()
    }
  })
})

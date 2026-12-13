import { expect, test } from '@playwright/test'
import { eq, schema as s } from '@eudef/db'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

test.describe('Online-Status im Portal', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  // Beide Tests setzen dieselben Personen zurück (das meldet ab): nacheinander laufen lassen
  test.describe.configure({ mode: 'serial' })

  test('Dashboard „Im Portal“ und Punkt in der Mitgliederliste: grün, gelb, grau', async ({ page }, info) => {
    const me = await reset('lurker', info)
    const other = await reset('napper', info)
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      await db.delete(s.memberPresence).where(eq(s.memberPresence.memberId, me.memberId!))
      // Fenster offen, aber seit 20 Minuten keine Eingabe
      const now = Date.now()
      await db.insert(s.memberPresence).values({ memberId: other.memberId!, lastSeenAt: new Date(now - 30_000), lastActiveAt: new Date(now - 20 * 60_000) })
        .onDuplicateKeyUpdate({ set: { lastSeenAt: new Date(now - 30_000), lastActiveAt: new Date(now - 20 * 60_000) } })
    }
    finally {
      await pool.end()
    }

    await login(page, 'lurker', info)
    await page.goto('/portal')
    const card = page.getByTestId('dash-who')
    // Eigener Herzschlag beim Laden: man selbst erscheint grün
    await expect(card.locator('li[data-presence="online"]', { hasText: me.callsign })).toBeVisible()
    await expect(card.locator('li[data-presence="idle"]', { hasText: other.callsign })).toBeVisible()

    await page.goto('/portal/mitglieder')
    await page.getByTestId('filter-online').click()
    const row = (name: string) => page.getByTestId('member-row').filter({ has: page.getByRole('link', { name, exact: true }) })
    await expect(row(me.callsign).locator('[data-presence="online"]')).toBeVisible()
    await expect(row(other.callsign).locator('[data-presence="idle"]')).toHaveAttribute('title', /^Abwesend · keine Eingabe seit 2\d Min\.$/)
    // Filter „Im Portal“ blendet Offline aus
    await expect(page.getByTestId('member-row').locator('[data-presence="offline"]')).toHaveCount(0)
  })

  test('Dossier „Zuletzt im Portal“: abwesend, offline mit Zeitpunkt, noch nie (WUN-48)', async ({ page }, info) => {
    await reset('lurker', info)
    const other = await reset('napper', info)
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    const setPresence = async (lastSeenAt: Date, lastActiveAt: Date) => {
      await db.insert(s.memberPresence).values({ memberId: other.memberId!, lastSeenAt, lastActiveAt })
        .onDuplicateKeyUpdate({ set: { lastSeenAt, lastActiveAt } })
    }
    try {
      const now = Date.now()
      await setPresence(new Date(now - 30_000), new Date(now - 20 * 60_000))
      await login(page, 'lurker', info)
      await page.goto(`/portal/mitglieder/${other.memberId}`)
      const cell = page.getByTestId('dossier-last-portal')
      await expect(cell.locator('[data-presence="idle"]')).toBeVisible()
      await expect(cell).toContainText('Im Portal, abwesend')

      // Vor drei Stunden zuletzt da: Zeitpunkt + „vor 3 Std.“
      await setPresence(new Date(now - 3 * 3_600_000), new Date(now - 3 * 3_600_000))
      await page.reload()
      await expect(cell.locator('[data-presence="offline"]')).toBeVisible()
      await expect(cell).toContainText('vor 3 Std.')
      await expect(cell).toContainText(/\d{2}\.\d{2}\.\d{4}, \d{2}:\d{2} Uhr/)

      // Nie im Portal
      await db.delete(s.memberPresence).where(eq(s.memberPresence.memberId, other.memberId!))
      await page.reload()
      await expect(cell).toContainText('Noch nie')
    }
    finally {
      await pool.end()
    }
  })
})

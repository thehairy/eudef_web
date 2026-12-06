import { expect, test } from '@playwright/test'
import { eq, schema as s } from '@eudef/db'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

test.describe('Online-Status im Portal', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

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
    const card = page.getByTestId('dash-presence')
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
})

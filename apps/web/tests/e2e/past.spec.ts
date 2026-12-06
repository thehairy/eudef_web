import { expect, test } from '@playwright/test'
import { like, schema as s } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * 02 Missionen, „Vergangene Einsätze & AAR“ (MI-04): mehr als 30 Einsätze lassen sich nachladen und durchsuchen.
 * Eigene Person „Rückblicker“ und eigene, weit zurückliegende Einsätze „E2E-Rückblick-…“.
 */
const COUNT = 35

test.describe('Vergangene Einsätze', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('lädt über 30 Einsätze nach und sucht darin (MI-04)', async ({ page }, info) => {
    const v = variantOf(info.project.name)
    const prefix = `E2E-Rückblick-${v}`
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      await db.delete(s.operation).where(like(s.operation.title, `${prefix} %`))
      await db.insert(s.operation).values(Array.from({ length: COUNT }, (_, i) => ({
        type: 'main_event' as const,
        title: `${prefix} Nr ${i + 1}`,
        date: new Date(Date.UTC(1995, 0, 1 + i)).toISOString().slice(0, 10),
        mapName: i === 0 ? `${prefix}-Altkarte` : 'E2E-Karte',
      })))
    }
    finally {
      await pool.end()
    }
    await reset('veteran', info)
    await login(page, 'veteran', info)
    await page.goto('/portal/missionen')

    await page.getByTestId('past-search').fill(prefix)
    await expect(page.getByTestId('past-count')).toHaveText(`30 von ${COUNT} angezeigt`)
    await expect(page.getByRole('link', { name: `${prefix} Nr ${COUNT}`, exact: true })).toBeVisible()
    await page.getByTestId('past-more').click()
    await expect(page.getByTestId('past-count')).toHaveText(`${COUNT} von ${COUNT} angezeigt`)
    await expect(page.getByRole('link', { name: `${prefix} Nr 1`, exact: true })).toBeVisible()
    await expect(page.getByTestId('past-more')).toHaveCount(0)

    await page.getByTestId('past-search').fill(`${prefix}-Altkarte`)
    await expect(page.getByTestId('past-count')).toHaveText('1 von 1 angezeigt')
    await page.getByTestId('past-search').fill(`${prefix}-gibtsnicht`)
    await expect(page.getByText('Kein vergangener Einsatz passt zur Suche.')).toBeVisible()
  })
})

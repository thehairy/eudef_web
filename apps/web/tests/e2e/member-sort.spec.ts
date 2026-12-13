import { expect, test } from '@playwright/test'
import { hasDb, login, reset } from './support/login.ts'

const SHOTS = process.env.SHOT_DIR

test.describe('Mitgliederliste sortieren (WUN-57)', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Spaltenkopf: aufsteigend, absteigend, dann Standard', async ({ page }, info) => {
    await reset('idleboss', info)
    await login(page, 'idleboss', info)
    await page.goto('/portal/mitglieder')
    const table = page.getByTestId('member-table')
    const names = () => table.getByTestId('member-row').locator('td:first-child a').allTextContents()
    await expect(table.getByTestId('member-row').first()).toBeVisible()
    const standard = await names()
    const byName = [...standard].sort((a, b) => a.localeCompare(b, 'de'))

    const head = table.getByTestId('sort-name')
    const th = table.locator('th').filter({ has: page.getByTestId('sort-name') })
    await head.click()
    await expect(th).toHaveAttribute('aria-sort', 'ascending')
    expect(await names()).toEqual(byName)
    await head.click()
    await expect(th).toHaveAttribute('aria-sort', 'descending')
    expect(await names()).toEqual([...byName].reverse())
    await head.click()
    await expect(th).not.toHaveAttribute('aria-sort', /./)
    expect(await names()).toEqual(standard)

    // Rang: aufsteigend = niedrigster zuerst, absteigend = Standardreihenfolge (höchster zuerst)
    const rank = table.getByTestId('sort-rank')
    await rank.click()
    await expect(table.locator('th').filter({ has: page.getByTestId('sort-rank') })).toHaveAttribute('aria-sort', 'ascending')
    if (SHOTS) {
      await table.locator('thead').scrollIntoViewIfNeeded()
      await page.screenshot({ path: `${SHOTS}/rang-auf-${info.project.name}.png` })
    }
    await rank.click()
    expect(await names()).toEqual(standard)
    await table.getByTestId('sort-reset').click()
    await expect(table.getByTestId('sort-reset')).toHaveCount(0)
    expect(await names()).toEqual(standard)
  })
})

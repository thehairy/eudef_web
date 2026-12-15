import { expect, test } from '@playwright/test'
import { like, schema as s } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/* Katalog-Listen seitenweise: Karten 9, Loadouts/DLCs/Fahrzeuge 10, Funkgeräte 5; Suche über alle Seiten */
test.describe('Katalog: Seiten und Suche', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Loadouts blättern, suchen, neuer Eintrag springt auf seine Seite; Karten 9 je Seite', async ({ page }, info) => {
    const v = variantOf(info.project.name)
    await reset('pager', info)
    const lo = (i: number) => `E2E-Pg-${v}-Lo ${String(i).padStart(2, '0')}`
    const mp = (i: number) => `E2E-Pg-${v}-Karte ${String(i).padStart(2, '0')}`
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      await db.delete(s.catalogLoadout).where(like(s.catalogLoadout.name, `E2E-Pg-${v}-%`))
      await db.delete(s.catalogMap).where(like(s.catalogMap.name, `E2E-Pg-${v}-%`))
      await db.insert(s.catalogLoadout).values(Array.from({ length: 12 }, (_, i) => ({ name: lo(i + 2) })))
      await db.insert(s.catalogMap).values(Array.from({ length: 10 }, (_, i) => ({ name: mp(i + 1), biome: 'wald' })))
    }
    finally {
      await pool.end()
    }
    await login(page, 'pager', info)
    await page.goto('/portal/admin/katalog')

    // Loadouts: Suche über alle Seiten, 10 je Seite
    const card = page.locator('section').filter({ has: page.getByRole('textbox', { name: 'Loadouts suchen' }) })
    await card.getByRole('textbox', { name: 'Loadouts suchen' }).fill(`E2E-Pg-${v}-Lo`)
    const pager = card.getByTestId('list-pager')
    await expect(pager).toContainText('1–10 von 12')
    await expect(card.getByRole('textbox', { name: new RegExp(`^Name E2E-Pg-${v}-Lo`) })).toHaveCount(10)
    await pager.getByRole('button', { name: 'Seite 2' }).click()
    await expect(pager).toContainText('11–12 von 12')
    await expect(card.getByRole('textbox', { name: `Name ${lo(13)}`, exact: true })).toBeVisible()
    await card.getByRole('textbox', { name: 'Loadouts suchen' }).fill(`${lo(5)}`)
    await expect(pager).toContainText('1–1 von 1')

    // Neuer Eintrag: Suche leer, auf seiner Seite und hervorgehoben
    await page.getByRole('textbox', { name: 'Neues Loadout' }).fill(lo(1))
    await page.getByRole('button', { name: '+ Loadout' }).click()
    await expect(card.getByRole('textbox', { name: 'Loadouts suchen' })).toHaveValue('')
    await expect(card.getByRole('textbox', { name: `Name ${lo(1)}`, exact: true })).toBeVisible()

    // Karten: 9 je Seite
    const maps = page.locator('section').filter({ has: page.getByRole('textbox', { name: 'Karten suchen' }) })
    await maps.getByRole('textbox', { name: 'Karten suchen' }).fill(`E2E-Pg-${v}-Karte`)
    await expect(maps.getByTestId('catalog-map')).toHaveCount(9)
    await expect(maps.getByTestId('list-pager')).toContainText('1–9 von 10')
    await maps.getByTestId('list-pager').getByRole('button', { name: 'Nächste Seite' }).click()
    await expect(maps.getByTestId('catalog-map')).toHaveCount(1)
    await maps.getByRole('textbox', { name: 'Karten suchen' }).fill('gibt es nicht')
    await expect(maps.getByText('Nichts gefunden.')).toBeVisible()

    const { db: db2, pool: pool2 } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      await db2.delete(s.catalogLoadout).where(like(s.catalogLoadout.name, `E2E-Pg-${v}-%`))
      await db2.delete(s.catalogMap).where(like(s.catalogMap.name, `E2E-Pg-${v}-%`))
    }
    finally {
      await pool2.end()
    }
  })
})

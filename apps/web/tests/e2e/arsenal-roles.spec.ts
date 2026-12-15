import { expect, test } from '@playwright/test'
import { eq, schema as s } from '@eudef/db'
import { hasDb, login, openNav, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Arsenale je Rolle, Seite 05.3 Arsenal (Schalter arsenal.roles auf „Tester“, eigene Person „Quartiermeister“ ohne
 * Arsenal-Rechte). Die Zuordnung steht in der Einstellung „arsenal.roles“ (gilt für alle; Desktop und Handy schreiben
 * denselben Wert). Ohne Arma-DB im Browser-Test zeigt die Seite einen Hinweis statt der Waffen; die Zuordnung selbst,
 * eigene Rollen laut Slotfreigaben und die Schublade bleiben sichtbar. Die Arbeit gegen eine Arma-DB (Inhalte, Stufen,
 * Custom-Rang, Umbenennen) prüft tests/unit/arsenal-roles.integration.test.ts.
 */
const DB_URL = (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!

test.describe('05.3 Arsenal', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Eigene Rollen, Zuordnung, Schublade; Verwaltung nur mit Rechten', async ({ page }, info) => {
    const me = await reset('quartermaster', info)
    const { db, pool } = openDb(DB_URL)
    let roleId: number
    try {
      // Stufe „Tester“ bleibt stehen (der Handy-Lauf läuft parallel)
      await db.insert(s.featureFlag).values({ key: 'arsenal.roles', stage: 'test', changedAt: new Date() }).onDuplicateKeyUpdate({ set: { stage: 'test' } })
      await db.insert(s.featureTester).values({ memberId: me.memberId! }).onDuplicateKeyUpdate({ set: { memberId: me.memberId! } })
      const [role] = await db.select({ id: s.role.id }).from(s.role).where(eq(s.role.slug, 'e2e-schuetze'))
      roleId = role!.id
      await db.insert(s.unlock).values({ memberId: me.memberId!, roleId, level: 'X' })
      const value = {
        all: { weapons: ['Keine'], items: [], arsenals: ['Basis'] },
        roles: { [roleId]: { weapons: ['Standard'], items: ['Items_EH'], same: null, note: 'E2E-Hinweis Rolle' } },
      }
      await db.insert(s.setting).values({ key: 'arsenal.roles', value }).onDuplicateKeyUpdate({ set: { value } })
    }
    finally {
      await pool.end()
    }
    // der Server merkt sich die Schalter 5 s
    await page.waitForTimeout(5_500)

    await login(page, 'quartermaster', info)
    await openNav(page)
    await page.getByRole('link', { name: /05\.3\s*Arsenal/ }).click()
    await expect(page).toHaveURL(/\/portal\/arsenal$/)

    await expect(page.getByTestId('arsenal-my-rank')).toBeVisible()
    await expect(page.getByTestId('arsenal-for-all')).toContainText('Keine')
    await expect(page.getByTestId('arsenal-for-all')).toContainText('Basis')

    // Eigene Rolle laut Slotfreigabe (X = ohne Zusatz)
    const mine = page.getByTestId('arsenal-my-role').filter({ hasText: 'E2E-Schütze' })
    await expect(mine).toHaveCount(1)
    await expect(mine).not.toContainText('UP')

    // Karte der Rolle mit Klassen, Hinweis und „Meine“
    const card = page.getByTestId('arsenal-role-card').filter({ hasText: 'E2E-Hinweis Rolle' })
    await expect(card).toHaveCount(1)
    await expect(card).toContainText('E2E-Schütze')
    await expect(card).toContainText('Standard')
    await expect(card).toContainText('EH')
    await expect(card).toContainText('MEINE')

    // Schublade: Waffenklasse und Items der Rolle, Esc schließt
    await mine.click()
    const drawer = page.getByTestId('arsenal-drawer')
    await expect(drawer).toBeVisible()
    await expect(drawer).toContainText('E2E-Hinweis Rolle')
    await expect(drawer.getByTestId('arsenal-drawer-weapons')).toContainText('WAFFENKLASSE · Standard')
    await expect(drawer.getByTestId('arsenal-drawer-items')).toContainText('EH')
    await page.keyboard.press('Escape')
    await expect(drawer).toHaveCount(0)

    // „Für alle“ öffnet dieselbe Schublade mit der Klasse Keine
    await page.getByTestId('arsenal-for-all-open').click()
    await expect(page.getByTestId('arsenal-drawer').getByTestId('arsenal-drawer-weapons')).toContainText('WAFFENKLASSE · Keine')
    await page.keyboard.press('Escape')

    // Ohne Arsenal-Rechte: kein Lesen und kein Speichern der Zuordnung
    expect((await page.request.get('/api/admin/arsenal/roles')).status()).toBe(403)
    expect((await page.request.put(`/api/admin/arsenal/roles/${roleId}`, { data: { weapons: ['Standard'], items: [], same: null, note: '' } })).status()).toBe(403)
    expect((await page.request.put('/api/admin/arsenal/roles/all', { data: { weapons: [], items: [], arsenals: [] } })).status()).toBe(403)
  })

  test('Ohne Schalter weder Menüpunkt noch Daten', async ({ page }, info) => {
    // „Waffenlos“ steht nie auf der Tester-Liste von arsenal.roles
    await reset('armguest', info)
    await login(page, 'armguest', info)
    await openNav(page)
    await expect(page.getByRole('link', { name: /05\.3\s*Arsenal/ })).toHaveCount(0)
    expect((await page.request.get('/api/arsenal')).status()).toBe(404)
  })
})

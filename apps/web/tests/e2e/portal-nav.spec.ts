import { expect, test } from '@playwright/test'
import { and, eq, schema as s } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, openNav, reset, who } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Adminpanel › Portal & Rechte › Navigation: Ein Superuser tauscht 05.1/05.2, benennt „Meine Bibliothek“ um und stellt
 * sie auf „Superuser + Tester“. Ein Tester öffnet die Seite, ein Mitglied landet auf dem Dashboard. Die Einstellung gilt
 * für das ganze Portal: nur im Desktop-Lauf, nacheinander, und am Ende wieder leer. Bewusst nur Punkte, die andere Tests
 * nicht über die Navigation ansteuern.
 */
async function withDb<T>(fn: (db: ReturnType<typeof openDb>['db']) => Promise<T>): Promise<T> {
  const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
  try {
    return await fn(db)
  }
  finally {
    await pool.end()
  }
}

async function clearNav() {
  await withDb(db => db.delete(s.setting).where(eq(s.setting.key, 'portalNav')))
}

test.describe('Adminpanel › Navigation', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'serial' })
  test.afterAll(clearNav)

  test('Superuser ordnet um, benennt um und beschränkt auf Tester', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Navigation gilt global: nur im Desktop-Lauf')
    await clearNav()
    await reset('navboss', info)
    await reset('navtester', info)
    await reset('navmember', info)
    // Tester-Liste (Entwicklerportal › Feature-Schalter) direkt setzen
    const tester = who('navtester', info).callsign
    await withDb(async (db) => {
      const [m] = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, tester)).limit(1)
      await db.delete(s.featureTester).where(and(eq(s.featureTester.memberId, m!.id)))
      await db.insert(s.featureTester).values({ memberId: m!.id })
    })

    await login(page, 'navboss', info)
    await page.goto('/portal/admin/navigation')
    await expect(page.getByRole('heading', { name: 'Navigation' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Adminpanel-Reiter' }).getByRole('link', { name: 'Navigation' })).toBeVisible()

    const save = page.getByTestId('nav-save')
    await expect(save).toBeDisabled()
    const modset = page.getByTestId('nav-row-/portal/modset')
    await expect(modset).toContainText('05.1')
    await modset.getByTestId('nav-down').click()
    await expect(page.getByTestId('nav-row-/portal/skilltree')).toContainText('05.1')
    await expect(page.getByTestId('nav-row-/portal/modset')).toContainText('05.2')
    // Hauptpunkte lassen sich nicht unter andere Punkte schieben: Dashboard ganz oben kann nicht hoch
    await expect(page.getByTestId('nav-row-/portal').getByTestId('nav-up')).toBeDisabled()
    await expect(page.getByTestId('nav-row-/portal').getByTestId('nav-visibility')).toBeDisabled()

    const lib = page.getByTestId('nav-row-/portal/bibliothek')
    await lib.getByTestId('nav-label').fill('E2E-Sammlung')
    await lib.getByTestId('nav-visibility').selectOption('test')
    // Vorschau als Mitglied ohne den Punkt, als Tester mit
    const preview = page.getByTestId('nav-preview')
    await expect(preview).not.toContainText('E2E-Sammlung')
    await preview.getByRole('button', { name: 'Tester' }).click()
    await expect(preview).toContainText('E2E-Sammlung')
    await expect(preview).toContainText('TEST')

    await save.click()
    await expect(page.locator('[data-slot="title"]').filter({ hasText: 'Navigation gespeichert' })).toBeVisible()
    await expect(save).toBeDisabled()

    // Eigene Navigation sofort neu: 05.1 Skilltree
    await openNav(page)
    const nav = page.getByRole('navigation', { name: 'Portal-Navigation' })
    await expect(nav.getByRole('link', { name: '05.1 Skilltree' })).toBeVisible()
    await expect(nav.getByRole('link', { name: '05.2 Modset' })).toBeVisible()
  })

  test('Tester öffnet die Seite, ein Mitglied landet auf dem Dashboard', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Navigation gilt global: nur im Desktop-Lauf')
    await login(page, 'navtester', info)
    await page.goto('/portal/bibliothek')
    await expect(page).toHaveURL(/\/portal\/bibliothek$/)

    await page.context().clearCookies()
    await login(page, 'navmember', info)
    await page.goto('/portal/bibliothek')
    await expect(page).toHaveURL(/\/portal\/?$/)
    const nav = page.getByRole('navigation', { name: 'Portal-Navigation' })
    await expect(nav.getByRole('link', { name: /E2E-Sammlung/ })).toHaveCount(0)
    await expect(nav.getByRole('link', { name: '05.1 Skilltree' })).toBeVisible()
  })
})

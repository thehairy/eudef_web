import { expect, test } from '@playwright/test'
import { eq, like, schema as s } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * BUG-26 Freigaben begrenzen: Rolle auf höchstens 2nd UP setzen, Vorschau zählt, Verbote erst mit Haken, danach stehen
 * die neuen Stufen in der DB. Mit SHOT_DIR entstehen Screenshots.
 */
const shot = async (page: import('@playwright/test').Page, name: string) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` })
}

test.describe('Freigaben begrenzen', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('höchstens 2nd UP, Verbote überschreiben', async ({ page }, info) => {
    const v = variantOf(info.project.name)
    const role = `E2E-Pionier ${v}`
    const url = (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!
    await reset('instructor', info)
    const { db, pool } = openDb(url)
    const ids: number[] = []
    const roleId = await (async () => {
      try {
        await db.delete(s.role).where(eq(s.role.name, role))
        await db.delete(s.member).where(like(s.member.callsign, `E2E-Cap${v}-%`))
        const [area] = await db.select({ id: s.area.id }).from(s.area).where(eq(s.area.code, 'E2E'))
        const id0 = (await db.insert(s.role).values({ name: role, slug: `e2e-pionier-${v}`, areaId: area!.id }))[0].insertId
        for (const [n, level] of [['a', 'X'], ['b', '1'], ['c', '2'], ['d', 'N']] as const) {
          const id = (await db.insert(s.member).values({ callsign: `E2E-Cap${v}-${n}` }))[0].insertId
          ids.push(id)
          await db.insert(s.unlock).values({ memberId: id, roleId: id0, level, source: level === 'N' ? 'NE' : null })
        }
        return id0
      }
      finally {
        await pool.end()
      }
    })()

    await login(page, 'instructor', info)
    await page.goto('/portal/admin/rollen')
    await page.getByTestId('role-row').filter({ has: page.getByRole('textbox', { name: `Name ${role}` }) }).getByTestId('unlock-cap-row').click()
    const dlg = page.getByTestId('unlock-cap-dialog')
    await expect(dlg.getByTestId('unlock-cap-role')).toHaveValue(String(roleId))
    const preview = dlg.getByTestId('unlock-cap-preview')
    await expect(preview).toContainText('4 Mitglieder mit Eintrag')
    await expect(dlg.getByTestId('unlock-cap-pair')).toHaveCount(2)
    await expect(dlg.getByTestId('unlock-cap-apply')).toHaveText('2 Freigaben herabsetzen')
    await dlg.getByTestId('unlock-cap-bans').click()
    await expect(dlg.getByTestId('unlock-cap-apply')).toHaveText('3 Freigaben herabsetzen')
    await expect(preview).toContainText('davon 1 „nicht existent“')
    await dlg.getByTestId('unlock-cap-note').fill('Baum überarbeitet')
    await shot(page, 'unlock-cap-dialog')
    await dlg.getByTestId('unlock-cap-apply').click()
    await expect(dlg).toBeHidden()

    const check = openDb(url)
    try {
      const rows = await check.db.select({ memberId: s.unlock.memberId, level: s.unlock.level }).from(s.unlock).where(eq(s.unlock.roleId, roleId))
      expect(ids.map(id => rows.find(r => r.memberId === id)?.level)).toEqual(['2', '2', '2', '2'])
      await check.db.delete(s.role).where(eq(s.role.id, roleId))
      await check.db.delete(s.member).where(like(s.member.callsign, `E2E-Cap${v}-%`))
    }
    finally {
      await check.pool.end()
    }
  })
})

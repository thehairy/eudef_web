import { mkdirSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { eq, like, schema as s } from '@eudef/db'
import type { BriefingBlock } from '@eudef/domain'
import { variantOf } from './support/fixtures.ts'
import { seedFlowMission } from './support/flow-seed.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Bewaffnung je Mission (WUN-71): Katalog-Bewaffnung ist Standard, der Zeus passt sie im Baukasten an (Menge,
 * Munition eingerückt unter der Waffe), das Briefing zeigt die angepasste Liste mit Chip „Für diese Mission“.
 * Nach Missionsende bleibt der Katalog-Stand von damals stehen. Mit SHOTS=<Ordner> entstehen Bildschirmfotos.
 */
const SHOTS = process.env.SHOTS
async function shot(page: Page, name: string, v: number) {
  if (!SHOTS) return
  mkdirSync(SHOTS, { recursive: true })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${SHOTS}/${name}-${v === 1 ? 'desktop' : 'handy'}.png`, fullPage: true })
}

test.describe('Bewaffnung je Mission', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('anpassen, mit Menge und Munition, Briefing zeigt sie, Katalog-Stand friert beim Missionsende ein', async ({ page }, info) => {
    const v = variantOf(info.project.name)
    const me = await reset('gunsmith', info)
    const url = (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!
    const { db, pool } = openDb(url)
    const jet = `E2E-Arm-${v}-Jet`
    const gun = `E2E-Arm-${v}-Haubitze`
    const truck = `E2E-Arm-${v}-Lkw`
    let missionId: number
    try {
      await db.delete(s.catalogVehicle).where(like(s.catalogVehicle.name, `E2E-Arm-${v}-%`))
      await db.insert(s.catalogVehicle).values([
        { name: jet, kind: 'jet', crew: 2, passengers: 0, arms: ['Bordkanone 20 mm', '20 × Hardpoint (var.)'] },
        { name: gun, kind: 'geschuetz', crew: 5, passengers: 0, arms: ['Haubitze 155 mm'] },
        { name: truck, kind: 'rad', crew: 1, passengers: 8, arms: ['MG3'] },
      ])
      await db.insert(s.featureFlag).values({ key: 'briefing.builder', stage: 'test', changedAt: new Date() }).onDuplicateKeyUpdate({ set: { stage: 'test' } })
      await db.insert(s.featureTester).values({ memberId: me.memberId! }).onDuplicateKeyUpdate({ set: { memberId: me.memberId! } })
      missionId = (await seedFlowMission(db, v, 'Bewaffnung', { type: 'off_duty' })).id
    }
    finally {
      await pool.end()
    }
    await page.waitForTimeout(5_500)
    await login(page, 'gunsmith', info)
    if (info.project.name !== 'mobile') await page.setViewportSize({ width: 1600, height: 900 })

    await page.goto(`/portal/missionen/${missionId}?tab=brief`)
    await page.getByTestId('briefing-edit').click()
    const blk = page.getByTestId('builder-block-fahrzeuge')
    await blk.locator('button[aria-expanded]').first().click()
    for (const n of [jet, gun, truck]) {
      await blk.getByTestId('vehicle-search').fill(n)
      await blk.getByRole('button', { name: new RegExp(`^${n} `) }).click()
    }
    const rows = blk.getByTestId('briefing-vehicle')
    await expect(rows).toHaveCount(3)

    // Jet: Standard übernehmen, „Hardpoint“ raus, einzelne Waffen mit Menge rein
    const r0 = rows.nth(0)
    await r0.getByTestId('vehicle-arms-toggle').click()
    await r0.getByTestId('arms-custom').click()
    await expect(r0.getByTestId('arm-row')).toHaveCount(2)
    await r0.getByRole('button', { name: 'Hardpoint (var.) entfernen' }).click()
    const add0 = r0.getByTestId('arm-add')
    await add0.fill('6 GBU-12')
    await add0.press('Enter')
    await add0.fill('2× AIM-9X')
    await add0.press('Enter')
    await expect(r0.getByTestId('vehicle-arms-line')).toContainText('Bordkanone 20 mm · 6× GBU-12 · 2× AIM-9X')
    await expect(r0.getByTestId('vehicle-arms-custom')).toBeVisible()

    // Haubitze: Munition eingerückt unter die Waffe, die nächste rückt automatisch mit ein
    const r1 = rows.nth(1)
    await r1.getByTestId('vehicle-arms-toggle').click()
    await r1.getByTestId('arms-custom').click()
    const add1 = r1.getByTestId('arm-add')
    await add1.fill('20 HE')
    await add1.press('Enter')
    await r1.getByRole('button', { name: 'HE einrücken' }).click()
    await add1.fill('10 Nebel')
    await add1.press('Enter')
    await expect(r1.getByRole('button', { name: 'Nebel ausrücken' })).toBeVisible()
    await shot(page, 'bewaffnung-editor', v)

    // Lkw bleibt Standard
    await expect(rows.nth(2).getByTestId('vehicle-arms-custom')).toHaveCount(0)

    await page.getByTestId('briefing-save').click()
    const cards = page.getByTestId('briefing-blocks-view').getByTestId('vehicle-card')
    await expect(cards).toHaveCount(3)
    await expect(cards.nth(0).getByTestId('vehicle-arms-custom')).toBeVisible()
    await expect(cards.nth(0).getByTestId('vehicle-arms')).toContainText('6×GBU-12')
    await expect(cards.nth(0).getByTestId('vehicle-arms')).not.toContainText('Hardpoint')
    await expect(cards.nth(1).getByTestId('vehicle-arms')).toContainText('Haubitze 155 mm')
    await expect(cards.nth(1).getByTestId('vehicle-arms')).toContainText('20×HE')
    await expect(cards.nth(2).getByTestId('vehicle-arms-custom')).toHaveCount(0)
    await expect(cards.nth(2).getByTestId('vehicle-arms')).toHaveText('MG3')
    await shot(page, 'bewaffnung-briefing', v)

    // Missionsende: der Katalog-Stand von damals bleibt, auch wenn der Katalog sich danach ändert
    const { db: db2, pool: pool2 } = openDb(url)
    try {
      const [b] = await db2.select({ data: s.briefing.data }).from(s.briefing).where(eq(s.briefing.missionId, missionId))
      const veh = ((b!.data as { blocks: BriefingBlock[] }).blocks.find(x => x.t === 'fahrzeuge')!.d.vehicles)!
      expect(veh[0]!.arms).toEqual([{ n: 'Bordkanone 20 mm', q: null }, { n: 'GBU-12', q: 6 }, { n: 'AIM-9X', q: 2 }])
      expect(veh[1]!.arms).toEqual([{ n: 'Haubitze 155 mm', q: null }, { n: 'HE', q: 20, sub: true }, { n: 'Nebel', q: 10, sub: true }])
      expect(veh[2]!.arms).toBeUndefined()
      await db2.update(s.mission).set({ closedAt: new Date(Date.now() - 60_000) }).where(eq(s.mission.id, missionId))
    }
    finally {
      await pool2.end()
    }
    await page.reload()
    await expect(page.getByTestId('briefing-blocks-view').getByTestId('vehicle-card').nth(2).getByTestId('vehicle-arms')).toHaveText('MG3')
    const { db: db3, pool: pool3 } = openDb(url)
    try {
      await db3.update(s.catalogVehicle).set({ arms: ['MG5'] }).where(eq(s.catalogVehicle.name, truck))
    }
    finally {
      await pool3.end()
    }
    await page.reload()
    await expect(page.getByTestId('briefing-blocks-view').getByTestId('vehicle-card').nth(2).getByTestId('vehicle-arms')).toHaveText('MG3')
  })
})

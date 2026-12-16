import { expect, test, type TestInfo } from '@playwright/test'
import { and, eq, inArray, schema as s } from '@eudef/db'
import { callsignOf, variantOf } from './support/fixtures.ts'
import { seedFlowMission } from './support/flow-seed.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * WUN-72: Belegte Slots zeigen die tatsächliche Freigabe des Inhabers (außer „Frei“) und „M“, wenn ihn jemand anderes
 * eingeteilt hat. Eigene Personen („Markenzeus“, „Markenträger“, „Selbstslotter“), eigene Mission.
 */
async function seed(info: TestInfo) {
  const variant = variantOf(info.project.name)
  const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
  try {
    const m = await seedFlowMission(db, variant, 'Marken')
    const ids = async (k: 'markzeus' | 'markone' | 'marktwo') => (await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, callsignOf(k, variant))))[0]!.id
    const [zeus, one, two] = [await ids('markzeus'), await ids('markone'), await ids('marktwo')]
    const [role] = await db.select({ id: s.role.id }).from(s.role).where(eq(s.role.slug, 'e2e-schuetze'))
    // Markenträger: keine Freigabe, vom Zeus eingeteilt; Selbstslotter: 2nd, selbst eingetragen
    await db.delete(s.unlock).where(and(inArray(s.unlock.memberId, [one, two]), eq(s.unlock.roleId, role!.id)))
    await db.insert(s.unlock).values({ memberId: two, roleId: role!.id, level: '2' })
    const [alpha] = await db.select({ id: s.slotGroup.id }).from(s.slotGroup).where(and(eq(s.slotGroup.missionId, m.id), eq(s.slotGroup.key, 'alpha')))
    const slots = await db.select({ id: s.slot.id }).from(s.slot).where(eq(s.slot.groupId, alpha!.id)).orderBy(s.slot.sort, s.slot.id)
    const now = new Date()
    await db.insert(s.signup).values([{ missionId: m.id, memberId: one, status: 'yes' }, { missionId: m.id, memberId: two, status: 'yes' }])
    await db.insert(s.slotAssignment).values([
      { missionId: m.id, slotId: slots[0]!.id, memberId: one, assignedAt: now, assignedById: zeus, zeusConfirmedAt: now, zeusConfirmedById: zeus },
      { missionId: m.id, slotId: slots[1]!.id, memberId: two, assignedAt: now, assignedById: two },
    ])
    return m
  }
  finally {
    await pool.end()
  }
}

test.describe('Freigabe-Marke im Slot (WUN-72)', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Inhaber-Freigabe und „M“ für Eingeteilte, Kachel und Liste', async ({ page }, info) => {
    for (const k of ['markzeus', 'markone', 'marktwo'] as const) await reset(k, info)
    const m = await seed(info)
    await login(page, 'marktwo', info)
    await page.goto(`/portal/missionen/${m.id}`)
    await expect(page.getByTestId('mission-heading')).toHaveText(m.title)

    const zeusSlot = page.getByTestId('slot-alpha:0')
    await expect(zeusSlot.getByTestId('slot-mark-m')).toHaveText('M')
    await expect(zeusSlot.getByTestId('slot-mark-level')).toHaveText('—')
    await expect(zeusSlot).toHaveAttribute('title', /Eingeteilt \(nicht selbst eingetragen\).*keine Freigabe/)

    const selfSlot = page.getByTestId('slot-alpha:1')
    await expect(selfSlot.getByTestId('slot-mark-level')).toHaveText('2nd')
    await expect(selfSlot.getByTestId('slot-mark-m')).toHaveCount(0)

    await page.getByRole('button', { name: 'Liste' }).click()
    await expect(zeusSlot.getByTestId('slot-mark-m')).toBeVisible()
    await expect(selfSlot.getByTestId('slot-mark-level')).toBeVisible()
  })
})

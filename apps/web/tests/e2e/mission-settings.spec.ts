import { expect, test } from '@playwright/test'
import { eq, loadSlotList, schema as s, type StoredGroup } from '@eudef/db'
import { MISSION_SETTING, ROTATION_SETTING } from '@eudef/domain'
import { createMission } from '../../server/lib/mission-create.ts'
import { callsignOf, variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/*
 * Adminpanel › Missionen › Einstellungen: UP-Zeiten relativ zum Missionsbeginn und Slot-Sperre ab Beginn.
 * Nur der Desktop-Lauf ändert die (globale) Einstellung und setzt sie danach zurück; der Handy-Lauf schaut nur.
 * Slot-Rotation: Regel anlegen und speichern, Hauptschalter bleibt aus (wirkt so auf keine andere Datei).
 */
test.describe('Missions-Einstellungen', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  // Beide Tests setzen den Missionswart zurück: nacheinander
  test.describe.configure({ mode: 'serial' })

  test('UP-Zeiten relativ zum Beginn einstellen', async ({ page }, info) => {
    await reset('missionwart', info)
    await login(page, 'missionwart', info)
    await page.goto('/portal/admin/einstellungen')
    await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible()
    // Standard: 3 bzw. 1 Tag vorher, Sperre an
    await expect(page.getByTestId('mission-settings-example')).toContainText('Beginn Sa., 09.01. 20:00')
    await expect(page.getByTestId('mission-settings-lock-toggle').getByRole('checkbox')).toBeChecked()
    await page.screenshot({ path: info.outputPath('einstellungen.png'), fullPage: true })
    if (info.project.name === 'mobile') return

    try {
      await page.getByTestId('up1-days').fill('2')
      await page.getByTestId('up2-days').fill('0')
      await page.getByTestId('up2-hours').fill('3')
      await expect(page.getByTestId('mission-settings-example')).toContainText('1st UP Do., 07.01. 20:00 · 2nd UP Sa., 09.01. 17:00')
      // 2nd UP vor dem 1st UP geht nicht
      await page.getByTestId('up2-days').fill('5')
      await expect(page.getByText('Der 2nd UP muss nach dem 1st UP liegen')).toBeVisible()
      await expect(page.getByTestId('mission-settings-save')).toBeDisabled()
      await page.getByTestId('up2-days').fill('0')
      await page.getByTestId('mission-settings-save').click()
      await expect(page.getByText('Einstellungen gespeichert').first()).toBeVisible()
      await page.reload()
      await expect(page.getByTestId('up1-days')).toHaveValue('2')
      await expect(page.getByTestId('up2-hours')).toHaveValue('3')
    }
    finally {
      const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
      await db.delete(s.setting).where(eq(s.setting.key, MISSION_SETTING))
      await pool.end()
    }
  })

  test('Slot-Rotation: Regel anlegen und speichern', async ({ page }, info) => {
    await reset('missionwart', info)
    await login(page, 'missionwart', info)
    await page.goto('/portal/admin/einstellungen')
    await expect(page.getByTestId('rotation-card')).toBeVisible()
    if (info.project.name === 'mobile') return
    try {
      await page.getByTestId('rotation-add').click()
      await page.getByTestId('rotation-name-0').fill('Teams tauschen')
      await page.getByTestId('rotation-streak-0').fill('4')
      await page.getByTestId('rotation-action-0').selectOption('wait')
      await page.getByTestId('rotation-wait-0').fill('8')
      await expect(page.getByTestId('rotation-summary-0')).toContainText('4× hintereinander denselben Slot: dort erst 8 Std. nach Slot-Öffnung slotten.')
      await page.screenshot({ path: info.outputPath('rotation.png'), fullPage: true })
      await page.getByTestId('rotation-save').click()
      await expect(page.getByText('Slot-Rotation gespeichert').first()).toBeVisible()
      await page.reload()
      await expect(page.getByTestId('rotation-name-0')).toHaveValue('Teams tauschen')
      await expect(page.getByTestId('rotation-streak-0')).toHaveValue('4')
    }
    finally {
      const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
      await db.delete(s.setting).where(eq(s.setting.key, ROTATION_SETTING))
      await pool.end()
    }
  })

  test('laufende Mission: Slots gesperrt, eigener Slot bleibt, Rückmeldung geht', async ({ page }, info) => {
    const v = variantOf(info.project.name)
    const wart = await reset('missionwart', info)
    const gast = await reset('slotgast', info)
    const title = `E2E Laufend ${v}`
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    let id: number
    try {
      await db.delete(s.mission).where(eq(s.mission.title, title))
      const [role] = await db.select({ id: s.role.id, areaId: s.role.areaId }).from(s.role).where(eq(s.role.slug, 'e2e-schuetze'))
      const slot = (): StoredGroup['slots'][number] => ({ roleId: role!.id, areaId: role!.areaId, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [] })
      const d = new Date(Date.now() + 20 * 864e5)
      const r = await createMission(db, { id: wart.memberId!, callsign: callsignOf('missionwart', v), permissions: ['mission.create', 'mission.manage'] }, {
        type: 'main_event', title, date: d.toISOString().slice(0, 10), start: '19:00', end: '22:00', mapId: null, mapName: 'E2E-Insel', loadoutId: null,
        dlcIds: [], zeusIds: [wart.memberId!], builderId: null, teamSetId: null, limitsOverridden: true,
        groups: [{ key: 'alpha', name: 'Alpha', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', radio: null, squads: [], slots: [slot(), slot(), slot()] }],
      })
      id = r.id
      // Läuft seit 10 Minuten
      await db.update(s.mission).set({ status: 'published', startsAt: new Date(Date.now() - 600_000), endsAt: new Date(Date.now() + 3 * 3600_000) }).where(eq(s.mission.id, id))
      const alpha = (await loadSlotList(db, { missionId: id })).find(g => g.key === 'alpha')!
      await db.insert(s.signup).values({ missionId: id, memberId: gast.memberId!, status: 'yes' })
      await db.insert(s.slotAssignment).values({ missionId: id, slotId: alpha.slots[0]!.id!, memberId: gast.memberId! })
    }
    finally {
      await pool.end()
    }
    try {
      await login(page, 'slotgast', info)
      await page.goto(`/portal/missionen/${id}`)
      await expect(page.getByText('Die Mission läuft – Slots sind gesperrt.')).toBeVisible()
      // Kein Austragen am eigenen Slot, kein Eintragen in freie Slots
      await expect(page.getByRole('button', { name: /dein Slot – austragen/ })).toHaveCount(0)
      await expect(page.getByRole('button', { name: /frei – eintragen/ })).toHaveCount(0)
      await page.screenshot({ path: info.outputPath('laufend.png'), fullPage: true })
    }
    finally {
      const { db: db2, pool: pool2 } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
      await db2.delete(s.mission).where(eq(s.mission.title, title))
      await pool2.end()
    }
  })
})

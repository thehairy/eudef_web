import { expect, type Page, test } from '@playwright/test'
import { eq, schema as s, type StoredGroup } from '@eudef/db'
import { createMission } from '../../server/lib/mission-create.ts'
import { callsignOf, variantOf } from './support/fixtures.ts'
import { hasDb, login, reset, who } from './support/login.ts'
import { openDb } from './support/seed.ts'

/*
 * Live-Aktualisierung: Was eine Person an einer Mission ändert, sieht eine andere auf derselben offenen Seite ohne Neuladen
 * (Zähler je Mission, GET /api/live). Zwei Browser-Kontexte = zwei Personen.
 */
const dbUrl = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!

async function seedMission(title: string, info: Parameters<typeof reset>[1], opts: { running?: boolean, overtime?: boolean } = {}) {
  const v = variantOf(info.project.name)
  const zeus = await reset('livezeus', info)
  const { db, pool } = openDb(dbUrl())
  try {
    await db.delete(s.mission).where(eq(s.mission.title, title))
    const [role] = await db.select({ id: s.role.id, areaId: s.role.areaId }).from(s.role).where(eq(s.role.slug, 'e2e-schuetze'))
    const slot = (): StoredGroup['slots'][number] => ({ roleId: role!.id, areaId: role!.areaId, condition: null, squadKey: '', fixedMemberId: null, buddyTeam: null, note: '', dlcIds: [] })
    const d = new Date(Date.now() + 20 * 864e5)
    const r = await createMission(db, { id: zeus.memberId!, callsign: callsignOf('livezeus', v), permissions: ['mission.create', 'mission.manage'] }, {
      type: 'main_event', title, date: d.toISOString().slice(0, 10), start: '19:00', end: '22:00', mapId: null, mapName: 'E2E-Insel', loadoutId: null,
      dlcIds: [], zeusIds: [zeus.memberId!], builderId: null, teamSetId: null, limitsOverridden: true,
      groups: [{ key: 'alpha', name: 'Alpha', kind: 'gruppe', side: 'BLUFOR', mode: 'on', isOpen: false, note: '', radio: null, squads: [], slots: [slot(), slot(), slot()] }],
    })
    // Überziehung: geplantes Ende vor 23 Minuten, noch nicht beendet
    const times = opts.overtime
      ? { startsAt: new Date(Date.now() - 4 * 3600_000), endsAt: new Date(Date.now() - 23 * 60_000) }
      : opts.running
        ? { startsAt: new Date(Date.now() - 600_000), endsAt: new Date(Date.now() + 3 * 3600_000) }
        : {}
    await db.update(s.mission).set({ status: 'published', ...times }).where(eq(s.mission.id, r.id))
    return r.id
  }
  finally {
    await pool.end()
  }
}

async function dropMission(title: string) {
  const { db, pool } = openDb(dbUrl())
  try {
    await db.delete(s.mission).where(eq(s.mission.title, title))
  }
  finally {
    await pool.end()
  }
}

/** Seite einer zweiten Person im eigenen Browser-Kontext */
async function second(page: Page) {
  const browser = page.context().browser()!
  const ctx = await browser.newContext({ ...(page.viewportSize() ? { viewport: page.viewportSize()! } : {}), baseURL: 'http://127.0.0.1:3000' })
  return ctx.newPage()
}

test.describe('Live-Aktualisierung', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'serial' })

  test('Slot und Anmeldung erscheinen bei anderen ohne Neuladen', async ({ page }, info) => {
    const title = `E2E Live Slot ${variantOf(info.project.name)}`
    await reset('liveone', info)
    await reset('livetwo', info)
    const id = await seedMission(title, info)
    const other = await second(page)
    try {
      await login(page, 'liveone', info)
      await login(other, 'livetwo', info)
      await page.goto(`/portal/missionen/${id}`)
      await other.goto(`/portal/missionen/${id}`)
      await expect(other.getByTestId('slot-alpha:0')).toBeVisible()
      // Erst nach dem Hydrieren: Abfrage im Browser läuft
      await other.waitForResponse(r => r.url().includes('/api/live?'))

      const { callsign } = who('liveone', info)
      await page.getByTestId('signup-yes').click()
      await expect(page.getByTestId('participants')).toContainText(callsign)
      await page.getByTestId('slot-alpha:0').click()
      await expect(page.getByTestId('slot-alpha:0')).toContainText(callsign)

      // Die zweite Person hat nichts getan und sieht den belegten Slot trotzdem
      await expect(other.getByTestId('slot-alpha:0')).toContainText(callsign, { timeout: 15_000 })
      await other.screenshot({ path: info.outputPath('zweite-person.png'), fullPage: true })
    }
    finally {
      await other.context().close()
      await dropMission(title)
    }
  })

  test('Tippen geht vor: kein Nachladen, solange ein Feld den Fokus hat', async ({ page }, info) => {
    const title = `E2E Live Tippen ${variantOf(info.project.name)}`
    await reset('liveone', info)
    await reset('livetwo', info)
    const id = await seedMission(title, info)
    const other = await second(page)
    try {
      await login(page, 'liveone', info)
      await login(other, 'livetwo', info)
      await page.goto(`/portal/missionen/${id}`)
      await other.goto(`/portal/missionen/${id}`)
      await other.waitForResponse(r => r.url().includes('/api/live?'))
      const field = other.getByTestId('signup-comment')
      await field.click()
      await field.pressSequentially('komme etwas spä')

      const { callsign } = who('liveone', info)
      await page.getByTestId('signup-yes').click()
      await expect(page.getByTestId('participants')).toContainText(callsign)
      await page.getByTestId('slot-alpha:0').click()
      await expect(page.getByTestId('slot-alpha:0')).toContainText(callsign)

      // Mehrere Abfragen später: Feld unverändert, Seite nicht nachgeladen
      await other.waitForTimeout(12_000)
      await expect(field).toHaveValue('komme etwas spä')
      await expect(field).toBeFocused()
      await expect(other.getByTestId('slot-alpha:0')).not.toContainText(callsign)
      // Feld verlassen: die liegengebliebene Änderung kommt sofort
      await field.press('Tab')
      await expect(other.getByTestId('slot-alpha:0')).toContainText(callsign, { timeout: 5_000 })
    }
    finally {
      await other.context().close()
      await dropMission(title)
    }
  })

  test('Mission beendet: offene Seite zeigt das neue Ende ohne Neuladen', async ({ page }, info) => {
    const title = `E2E Live Ende ${variantOf(info.project.name)}`
    await reset('liveone', info)
    const id = await seedMission(title, info, { running: true })
    const lead = await second(page)
    try {
      await login(page, 'liveone', info)
      await login(lead, 'livezeus', info)
      await page.goto(`/portal/missionen/${id}`)
      await page.waitForResponse(r => r.url().includes('/api/live?'))
      await expect(page.getByText(/geplant bis/)).toHaveCount(0)
      // Missionsuhr zählt bis zum geplanten Ende herunter
      await expect(page.getByTestId('mission-clock')).toHaveAttribute('data-state', 'running')
      await expect(page.getByTestId('mission-clock-value')).toHaveText(/^2:\d\d:\d\d$/)

      const res = await lead.request.post(`/api/missions/${id}/end`, { data: { aborted: false } })
      expect(res.ok()).toBe(true)

      await expect(page.getByText(/geplant bis/)).toBeVisible({ timeout: 15_000 })
      await expect(page.getByTestId('mission-clock')).toBeHidden()
    }
    finally {
      await lead.context().close()
      await dropMission(title)
    }
  })

  test('Überziehung: Mission läuft nach dem geplanten Ende weiter, die Uhr zählt hoch, die Leitung beendet', async ({ page }, info) => {
    const title = `E2E Live Lang ${variantOf(info.project.name)}`
    await reset('liveone', info)
    const id = await seedMission(title, info, { overtime: true })
    const lead = await second(page)
    try {
      await login(page, 'liveone', info)
      await login(lead, 'livezeus', info)
      await page.goto(`/portal/missionen/${id}`)
      const clock = page.getByTestId('mission-clock')
      await expect(clock).toHaveAttribute('data-state', 'overtime')
      await expect(page.getByTestId('mission-clock-value')).toHaveText(/^\+0:2\d:\d\d$/)
      await expect(clock).toContainText('die Leitung beendet die Mission')
      // Mitglied ohne Leitung: kein Beenden-Knopf, kein AAR
      await expect(page.getByTestId('mission-clock-end')).toHaveCount(0)

      await lead.goto(`/portal/missionen/${id}`)
      await lead.getByTestId('mission-clock-end').click()
      await expect(lead.getByTestId('end-form')).toBeVisible()
      await expect(lead.getByTestId('end-regular')).toHaveText('Fertig')
      await lead.getByTestId('end-submit').click()
      await expect(lead.getByTestId('mission-clock')).toBeHidden({ timeout: 15_000 })
      await expect(page.getByTestId('mission-clock')).toBeHidden({ timeout: 15_000 })
      await expect(page.getByTestId('chip-overtime')).toBeVisible()
    }
    finally {
      await lead.context().close()
      await dropMission(title)
    }
  })

  test('Zähler: Schreiben zählt hoch, Lesen und Fehler nicht', async ({ request }, info) => {
    const title = `E2E Live Zähler ${variantOf(info.project.name)}`
    const id = await seedMission(title, info)
    try {
      const rev = async () => (await (await request.get(`/api/live?s=mission:${id},missions,unbekannt`)).json()).revs as Record<string, number>
      const before = await rev()
      expect(Object.keys(before).sort()).toEqual([`mission:${id}`, 'missions'])
      await request.get(`/api/missions/${id}`)
      expect(await rev()).toEqual(before)
      // Ohne Anmeldung abgelehnt: kein Hochzählen
      await request.post(`/api/missions/${id}/signup`, { data: { status: 'yes' } })
      expect(await rev()).toEqual(before)
    }
    finally {
      await dropMission(title)
    }
  })
})

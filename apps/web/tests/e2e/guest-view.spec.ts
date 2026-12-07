import { expect, test } from '@playwright/test'
import { eq, schema as s } from '@eudef/db'
import { callsignOf, variantOf } from './support/fixtures.ts'
import { seedFlowMission } from './support/flow-seed.ts'
import { hasDb, login } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Gastansicht einer Mission (/einsatz/<id>): öffentlich, nur freigegebene Teile des Briefings, Aufstellung mit
 * Rufnamen, Ablauf des Abends (Standard aus der Landingpage oder eigener der Mission); Mitglieder sehen eine Leiste
 * zurück zur Mission und öffnen die Gastansicht aus der Missionsseite. Eigener Ablauf über „Event-Details bearbeiten“.
 */

const url = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!
const SECRET = 'E2E-Codewort Nordlicht'

async function seed(variant: 1 | 2, name: string) {
  const { db, pool } = openDb(url())
  try {
    const m = await seedFlowMission(db, variant, name)
    const pending = await seedFlowMission(db, variant, `${name} wartet`, { pending: true })
    await db.insert(s.briefing).values({ missionId: m.id, data: { feind: 'E2E-Feind hält die Brücke auf [Karte].', auftrag: 'E2E-Brücke nehmen.', absicht: 'E2E-Von Süden.', codes: SECRET, sanitaet: 'E2E-Sanitätsplan' } })
      .onDuplicateKeyUpdate({ set: { data: { feind: 'E2E-Feind hält die Brücke auf [Karte].', auftrag: 'E2E-Brücke nehmen.', absicht: 'E2E-Von Süden.', codes: SECRET, sanitaet: 'E2E-Sanitätsplan' } } })
    return { m, pending }
  }
  finally {
    await pool.end()
  }
}

test.describe('Gastansicht einer Mission', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Gäste sehen Aufstellung, Auszug aus dem Briefing und Ablauf', async ({ page, request }, info) => {
    const variant = variantOf(info.project.name)
    const { m, pending } = await seed(variant, 'Gastansicht')
    const zeus = callsignOf('admin', variant)

    await page.goto(`/einsatz/${m.id}`)
    await expect(page).toHaveTitle(new RegExp(m.title))
    await expect(page.getByTestId('guest-title')).toHaveText(m.title)
    await expect(page.getByTestId('guest-member-bar')).toHaveCount(0)

    // Standard-Ablauf aus dem Baustein: Joinen 30 Minuten vor Beginn (19:00), Briefing zum Beginn
    const steps = page.getByTestId('guest-steps')
    await expect(steps).toContainText('18:30')
    await expect(steps).toContainText('Joinen')
    await expect(steps).toContainText('19:00')
    await expect(steps).toContainText('Briefing')

    // Aufstellung: Zeus sitzt auf dem Hauptzeus-Slot; Sierra ist „bei Bedarf“ und fehlt
    const teams = page.getByTestId('guest-teams')
    await expect(teams.getByTestId('guest-team')).toHaveCount(3)
    await expect(teams).not.toContainText('Sierra')
    await expect(teams.getByTestId('guest-team').filter({ hasText: 'Zeus' })).toContainText(zeus)
    await expect(teams).toContainText('1 / 4 Slots belegt')

    // Briefing: Platzhalter aufgelöst; Codewörter und Sanität nicht – auch nicht im HTML
    const brief = page.getByTestId('guest-briefing')
    await expect(brief).toContainText('E2E-Feind hält die Brücke auf E2E-Insel.')
    await expect(brief).toContainText('E2E-Brücke nehmen.')
    const html = await (await request.get(`/einsatz/${m.id}`)).text()
    expect(html).not.toContain(SECRET)
    expect(html).not.toContain('E2E-Sanitätsplan')
    expect(await (await request.get(`/api/public/missions/${m.id}`)).text()).not.toContain(SECRET)

    // Einstieg für Gäste
    await expect(page.getByTestId('guest-discord')).toBeVisible()
    await expect(page.getByTestId('guest-join')).toContainText(/E2E-DLC/i)

    // Nicht veröffentlichte Missionen gibt es nicht
    expect((await request.get(`/api/public/missions/${pending.id}`)).status()).toBe(404)
    expect((await request.get(`/einsatz/${pending.id}`)).status()).toBe(404)
  })

  test('Eigener Ablauf über die Event-Details, Mitglieder kommen zurück zur Mission', async ({ page }, info) => {
    test.skip(variantOf(info.project.name) !== 1, 'Bearbeiten nur im Desktop-Lauf')
    const variant = variantOf(info.project.name)
    const { m } = await seed(variant, 'Gastablauf')
    await login(page, 'admin', info)
    await page.goto(`/portal/missionen/${m.id}`)
    await page.getByTestId('mission-actions').click()
    await expect(page.getByTestId('guest-view')).toHaveAttribute('href', `/einsatz/${m.id}`)

    await page.getByTestId('details-edit').click()
    const field = page.getByTestId('schedule-field')
    await expect(field.getByTestId('schedule-default')).toContainText('18:30 Joinen')
    await field.getByTestId('schedule-own').click()
    const first = field.getByTestId('schedule-step').first()
    await first.getByRole('textbox', { name: 'Zeitpunkt Schritt 1' }).fill('-45')
    await expect(first).toContainText('18:15')
    await first.getByRole('textbox', { name: 'Titel Schritt 1' }).fill('E2E-Sammeln')
    await page.getByTestId('details-save').click()
    await expect(page.getByText('Event-Details gespeichert.').first()).toBeVisible()

    const { db, pool } = openDb(url())
    try {
      const [row] = await db.select({ schedule: s.mission.schedule }).from(s.mission).where(eq(s.mission.id, m.id))
      expect(row?.schedule?.[0]).toEqual({ at: '-45', title: 'E2E-Sammeln', text: expect.any(String) })
    }
    finally {
      await pool.end()
    }

    // Gastansicht zeigt den eigenen Ablauf (vorher nie abgerufen, also nicht zwischengespeichert)
    await page.goto(`/einsatz/${m.id}`)
    await expect(page.getByTestId('guest-steps')).toContainText('18:15')
    await expect(page.getByTestId('guest-steps')).toContainText('E2E-Sammeln')
    await expect(page.getByTestId('guest-member-bar')).toBeVisible()
    await page.getByTestId('guest-member-bar').getByRole('link', { name: /Zur Mission/ }).click()
    await expect(page).toHaveURL(new RegExp(`/portal/missionen/${m.id}`))
  })
})

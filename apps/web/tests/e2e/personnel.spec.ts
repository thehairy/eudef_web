import { expect, type Page, test, type TestInfo } from '@playwright/test'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset, who } from './support/login.ts'
import { E2E_OFFENSE, E2E_STAFF, seedAbsenceStreak, seedPersonnelBase, seedPersonnelMission, seedPromotionRequest } from './support/personnel-seed.ts'
import { openDb } from './support/seed.ts'

/**
 * Phase 7 im Browser: Rang ändern und vormerken, Dienstakte korrigieren, Entlassung und Wiederaufnahme, Sanktion nach
 * Matrix mit Mitteilung und Rücknahme, Sanktion mit Wirkung, vorgemerkte Beförderung im AAR aussprechen, Dashboard,
 * 06.4 Ränge, 06.5 Sanktionen, 06.6 Wechselregeln. Eigene Personen „Kommandeur“, „Musketier“, „Kanonier“.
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

async function people(info: TestInfo) {
  const out: Record<string, number> = {}
  for (const k of ['commander', 'musketeer', 'gunner'] as const) out[k] = (await reset(k, info)).memberId!
  return out
}

async function pick(page: Page, testId: string, label: string | RegExp) {
  const sel = page.getByTestId(testId)
  const value = await sel.locator('option', { hasText: label }).first().getAttribute('value')
  await sel.selectOption(value!)
}

test.describe('Beförderungen, Dienstakte und Sanktionen (Phase 7)', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'default' })

  test('Rang vormerken, zurückziehen, sofort befördern; Akte korrigieren; Entlassen und wieder aufnehmen (DO-03, DO-04, DO-11, DO-12, DO-15, DO-20, DO-24, MG-11, ZR-14)', async ({ page }, info) => {
    const ids = await people(info)
    await login(page, 'commander', info)
    await page.goto(`/portal/mitglieder/${ids.musketeer}`)
    // Übersicht: Beförderungsstand
    await expect(page.getByTestId('promotion-card')).toContainText('E2E-Hauptmann')

    await page.getByTestId('tab-adm').click()
    const rank = page.getByTestId('rank-form')
    await pick(page, 'rank-select', 'E2E-Hauptmann')
    await rank.getByRole('button', { name: 'Vormerken' }).click()
    await rank.getByTestId('rank-submit').click()
    await expect(page.getByTestId('rank-plan')).toContainText('E2E-Hauptmann')
    await expect(page.getByTestId('dossier-plan')).toContainText('VORGEMERKT')
    await page.getByTestId('rank-plan').getByRole('button', { name: 'Zurückziehen' }).click()
    await expect(page.getByTestId('rank-plan')).toHaveCount(0)
    await expect(page.getByTestId('dossier-plan')).toHaveCount(0)

    await pick(page, 'rank-select', 'E2E-Hauptmann')
    await rank.getByRole('button', { name: 'Sofort' }).click()
    await rank.getByTestId('rank-submit').click()
    await expect(page.getByTestId('rank-select').locator('option', { hasText: '(aktuell)' })).toContainText('E2E-Hauptmann')

    await page.getByTestId('tab-akte').click()
    const row = page.getByTestId('record-row').filter({ hasText: 'E2E-Gefreiter → E2E-Hauptmann' })
    await expect(row).toContainText('BEFÖRDERUNG')
    await row.getByRole('button', { name: /bearbeiten$/ }).click()
    const editing = page.getByTestId('record-row').filter({ has: page.getByRole('button', { name: 'Speichern' }) })
    await editing.getByLabel('Text').fill('E2E-korrigierte Beförderung')
    await editing.getByRole('button', { name: 'Speichern' }).click()
    await expect(page.getByTestId('record-row').filter({ hasText: 'E2E-korrigierte Beförderung' })).toBeVisible()
    await page.getByRole('button', { name: /Korrekturprotokoll \(1\)/ }).click()
    await expect(page.getByTestId('record-fixes')).toContainText('E2E-korrigierte Beförderung')

    await page.getByTestId('tab-adm').click()
    const form = page.getByTestId('record-form')
    await form.getByRole('button', { name: 'Entlassung' }).click()
    await form.getByTestId('record-text').fill('E2E-Inaktivität')
    await form.getByTestId('record-submit').click()
    await expect(page.getByText(/Entlassen am .* durch E2E-Kommandeur/)).toBeVisible()
    await page.getByTestId('reinstate').click()
    await expect(page.getByTestId('reinstate')).toHaveCount(0)
    await page.getByTestId('tab-akte').click()
    await expect(page.getByTestId('record-row').filter({ hasText: 'Wiederaufnahme nach Entlassung' })).toBeVisible()
  })

  test('Sanktion nach Matrix mit Mitteilung und Rücknahme; Sanktion mit Wirkung und Zähler (DO-19, DO-21, DO-25, SA-17)', async ({ page }, info) => {
    const ids = await people(info)
    const name = who('musketeer', info).callsign
    await login(page, 'commander', info)
    await page.goto(`/portal/mitglieder/${ids.musketeer}`)
    await page.getByTestId('tab-adm').click()
    const mx = page.getByTestId('matrix-form')
    await pick(page, 'matrix-offense', E2E_OFFENSE)
    await expect(mx.getByTestId('matrix-stage')).toContainText('Stufe 1 · +1 Punkt')
    await mx.getByTestId('pen-E2VW').click()
    await mx.getByTestId('matrix-submit').click()
    await expect(mx.getByTestId('matrix-message')).toHaveValue(new RegExp(`Hallo ${name}`))

    const fx = page.getByTestId('record-form')
    await fx.getByRole('button', { name: 'Sanktion' }).click()
    await fx.getByTestId('record-effects').getByText('Wartezeit beim Slotten').click()
    await fx.getByLabel('Stunden nach Öffnung').fill('6')
    await fx.getByLabel('für Tage').first().fill('10')
    await fx.getByTestId('record-text').fill('E2E-Verspätung')
    await fx.getByTestId('record-submit').click()

    await page.getByTestId('tab-akte').click()
    await expect(page.getByTestId('sanction-box')).toContainText('Wartezeit: +6 h')
    const box = page.getByTestId('matrix-box')
    await expect(box.getByTestId('matrix-points')).toContainText('1')
    const mrow = box.getByTestId('matrix-row').filter({ hasText: E2E_OFFENSE })
    await mrow.getByRole('button', { name: 'Mitteilung' }).click()
    await expect(box.locator('textarea')).toHaveValue(new RegExp(`Hallo ${name}`))
    await mrow.getByRole('button', { name: 'Zurücknehmen' }).click()
    await box.getByRole('button', { name: 'Ja, zurücknehmen' }).click()
    await expect(box.getByTestId('matrix-row').filter({ hasText: E2E_OFFENSE })).toContainText('ZURÜCKGENOMMEN')
    await expect(page.getByTestId('record-row').filter({ hasText: 'Sanktion zurückgenommen' })).toBeVisible()

    // Zähler zurücksetzen mit Aufheben der laufenden Sanktionen
    const sbox = page.getByTestId('sanction-box')
    await sbox.getByRole('button', { name: 'Zähler zurücksetzen …' }).click()
    const confirm = sbox.getByRole('alertdialog', { name: 'Zähler zurücksetzen' })
    await confirm.getByText('Laufende Sanktionen sofort aufheben').click()
    await confirm.getByRole('button', { name: 'Zurücksetzen' }).click()
    await expect(page.getByTestId('sanction-box')).toContainText('Keine laufenden Sanktionen.')
  })

  test('Vorgemerkte Beförderung im AAR aussprechen (kein Vorschlagen mehr); Dashboard mit Vorschlägen, Vormerkungen und Fehl-Hinweis (AA-13, AA-22, ZR-15)', async ({ page }, info) => {
    const ids = await people(info)
    const variant = variantOf(info.project.name)
    const m = await withDb(db => seedPersonnelMission(db, variant, 'AAR'))
    const musk = who('musketeer', info).callsign
    const gunner = who('gunner', info).callsign
    await login(page, 'commander', info)

    // Vormerkung für den Kanonier, im AAR aussprechen
    await page.goto(`/portal/mitglieder/${ids.gunner}`)
    await page.getByTestId('tab-adm').click()
    await pick(page, 'rank-select', 'E2E-Hauptmann')
    await page.getByTestId('rank-form').getByRole('button', { name: 'Vormerken' }).click()
    await page.getByTestId('rank-submit').click()
    await expect(page.getByTestId('rank-plan')).toBeVisible()

    await page.goto(`/portal/missionen/${m.id}?tab=aar`)
    await expect(page.getByTestId('aar-form')).toBeVisible()
    await page.getByTestId('aar-result-fulfilled').click()
    await page.getByTestId('aar-summary').fill('E2E-Bericht Phase 7.')
    // Vorschlagen im AAR gibt es nicht mehr: nur vorgemerkte Beförderungen werden ausgesprochen
    await expect(page.getByTestId('aar-propose')).toHaveCount(0)
    const plans = page.getByTestId('aar-plans')
    await expect(plans.locator('li', { hasText: musk })).toHaveCount(0)
    await plans.locator('li', { hasText: gunner }).getByRole('button', { name: 'Ausgesprochen?' }).click()
    await page.getByTestId('aar-publish').click()
    await expect(page.getByTestId('event-report-stats')).toBeVisible()
    await expect(page.getByTestId('event-promotions')).toHaveCount(0)

    await page.goto(`/portal/mitglieder/${ids.gunner}`)
    await page.getByTestId('tab-akte').click()
    await expect(page.getByTestId('record-row').filter({ hasText: 'ausgesprochen bei' })).toBeVisible()

    // Dashboard: offener Vorschlag, Vormerkung „Jetzt aussprechen“, Hinweis wiederholtes Fehlen
    await withDb(async (db) => {
      await seedPromotionRequest(db, variant)
      await seedAbsenceStreak(db, variant)
    })
    await page.goto(`/portal/mitglieder/${ids.musketeer}`)
    await page.getByTestId('tab-adm').click()
    // Erst sofort befördern (früher über den freigegebenen AAR-Vorschlag), dann Degradierung vormerken
    await pick(page, 'rank-select', 'E2E-Hauptmann')
    await page.getByTestId('rank-form').getByRole('button', { name: 'Sofort' }).click()
    await page.getByTestId('rank-submit').click()
    await expect(page.getByTestId('rank-select').locator('option', { hasText: '(aktuell)' })).toContainText('E2E-Hauptmann')
    await pick(page, 'rank-select', 'E2E-Gefreiter')
    await page.getByTestId('rank-form').getByRole('button', { name: 'Degradierung' }).click()
    await page.getByTestId('rank-form').getByRole('button', { name: 'Vormerken' }).click()
    await page.getByTestId('rank-form').getByLabel(/Begründung/).fill('E2E-Rückstufung')
    await page.getByTestId('rank-submit').click()
    await expect(page.getByTestId('rank-plan')).toBeVisible()

    await page.goto('/portal')
    await expect(page.getByTestId('dash-promo-requests')).toContainText(gunner)
    const plan = page.getByTestId('dash-promo-plans').locator('li', { hasText: musk })
    await expect(plan).toContainText('DEGRADIERUNG')
    await plan.getByTestId('plan-pronounce').click()
    await expect(page.getByTestId('dash-promo-plans').locator('li', { hasText: musk })).toHaveCount(0)
    const alert = page.getByTestId('dash-absence-alerts').locator('li', { hasText: gunner })
    await expect(alert).toContainText('in Folge')
    await alert.getByTestId('alert-ack').click()
    await expect(page.getByTestId('dash-absence-alerts').locator('li', { hasText: gunner })).toHaveCount(0)
  })

  test('Adminpanel 06.4 Ränge, 06.5 Sanktionen, 06.6 Wechselregeln (AD-14, AD-16, AD-21)', async ({ page }, info) => {
    test.skip(info.project.name === 'mobile', 'Admin-Seiten teilen Stammdaten: nur Desktop')
    await people(info)
    const musk = who('musketeer', info).callsign
    await login(page, 'commander', info)

    await page.goto('/portal/admin/raenge')
    await expect(page.getByTestId('ranks-avg')).toContainText('h')
    await page.getByRole('tab', { name: 'E2E-Tabelle' }).click()
    const rank = page.getByTestId('admin-rank').filter({ hasText: 'E2E-Hauptmann' })
    await rank.getByRole('button', { name: 'Bearbeiten' }).click()
    const abbr = rank.getByLabel('Abkürzung')
    await abbr.fill('E2H')
    await abbr.blur()
    await expect(rank).toContainText('E2H ·')
    await abbr.fill('')
    await abbr.blur()
    await expect(rank).toContainText('— ·')

    await page.goto('/portal/admin/sanktionen')
    await expect(page.getByTestId('sanc-stage').first()).toBeVisible()
    // Fehlen im Slot: Stufen hinzufügen und wieder entfernen
    const roleStages = page.getByTestId('sanc-role-stage')
    const before = await roleStages.count()
    await page.locator('[aria-label="Wiederholtes Fehlen in derselben Rolle"]').getByRole('button', { name: '+ Stufe' }).click()
    await expect(roleStages).toHaveCount(before + 1)
    await expect(roleStages.last()).toContainText('jedes weitere Fehlen')
    await roleStages.last().getByRole('button', { name: 'Stufe entfernen' }).click()
    await expect(roleStages).toHaveCount(before)
    await page.getByTestId('admin-matrix').getByRole('button', { name: E2E_OFFENSE }).click()
    const stage = page.getByTestId('matrix-stage-edit').first()
    const min = stage.getByLabel('Min', { exact: true })
    await min.fill('E2E-Verwarnung neu')
    await min.blur()
    await page.reload()
    await page.getByTestId('admin-matrix').getByRole('button', { name: E2E_OFFENSE }).click()
    const again = page.getByTestId('matrix-stage-edit').first().getByLabel('Min', { exact: true })
    await expect(again).toHaveValue('E2E-Verwarnung neu')
    await again.fill('E2E-Verwarnung')
    await again.blur()

    await page.goto('/portal/admin/organisation')
    await page.getByTestId('org-tab-careers').click()
    const career = page.getByTestId('admin-career').filter({ has: page.locator(`input[value="${E2E_STAFF}"]`) })
    await career.getByLabel(`Mindestrang für ${E2E_STAFF}`).selectOption({ label: 'E2E-Gefreiter · E2E-Tabelle' }).catch(async () => {
      const sel = career.getByLabel(`Mindestrang für ${E2E_STAFF}`)
      const v = await sel.locator('option', { hasText: 'E2E-Gefreiter' }).first().getAttribute('value')
      await sel.selectOption(v!)
    })
    await expect(career.getByRole('link', { name: musk })).toBeVisible()
    // Regel wieder leeren, damit andere Tests keine „wechselbereit“-Hinweise sehen
    await withDb(db => seedPersonnelBase(db))
  })
})

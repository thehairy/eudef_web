import { expect, test } from '@playwright/test'
import { eq, schema as s } from '@eudef/db'
import { hasDb, login, reset, who } from './support/login.ts'
import { openDb } from './support/seed.ts'

const SHOTS = process.env.SHOT_DIR

test.describe('Inaktive anschreiben & Zuletzt aktiv', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'default' })

  test('Liste der Inaktiven, Dialog mit Vorschau, als aktiv markieren im Profil', async ({ page }, info) => {
    await reset('idleboss', info)
    const idler = await reset('idler', info)
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      await db.update(s.member).set({ lastActiveOn: '2026-01-15' }).where(eq(s.member.id, idler.memberId!))
    }
    finally {
      await pool.end()
    }
    const name = who('idler', info).callsign
    await login(page, 'idleboss', info)
    await page.goto('/portal/mitglieder')
    const card = page.getByTestId('work-inactive')
    await expect(card).toBeVisible()
    await card.getByTestId('inactive-toggle').click()
    const row = card.getByTestId('inactive-member').filter({ hasText: name })
    await expect(row).toContainText('zuletzt aktiv 15.01.2026')
    await expect(row).toContainText('noch nicht angeschrieben')
    if (SHOTS) await card.screenshot({ path: `${SHOTS}/liste-${info.project.name}.png` })

    await row.getByRole('button', { name: 'Anschreiben' }).click()
    const dialog = page.getByTestId('inactive-contact-dialog')
    await expect(dialog).toContainText(`Direktnachricht an ${name}`)
    await dialog.getByTestId('inactive-contact-zusatz').fill('Am Samstag startet die neue Kampagne.')
    await expect(dialog.getByTestId('inactive-contact-preview')).toContainText(`Hallo ${name}, wir haben dich seit dem 15.01.2026`)
    await expect(dialog.getByTestId('inactive-contact-preview')).toContainText('Am Samstag startet die neue Kampagne.')
    if (SHOTS) await dialog.screenshot({ path: `${SHOTS}/dialog-${info.project.name}.png` })
    await dialog.getByRole('button', { name: 'Abbrechen' }).click()

    await page.goto(`/portal/mitglieder/${idler.memberId}`)
    const last = page.getByTestId('dossier-last-active')
    await expect(last).toContainText('15.01.2026')
    await expect(last).toContainText('Eintrag in der Mitgliederliste')
    await last.getByTestId('dossier-mark-active').click()
    await expect(last).toContainText('von Hand markiert')
    await expect(last.getByTestId('dossier-mark-active')).toBeDisabled()
    if (SHOTS) await last.locator('xpath=ancestor::dl').screenshot({ path: `${SHOTS}/profil-${info.project.name}.png` })
  })

  test('Ausklammern aus der Liste, Status, Filter und Zurücknehmen im Profil', async ({ page }, info) => {
    await reset('idleboss', info)
    const idler = await reset('idler', info)
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      await db.update(s.member).set({ lastActiveOn: '2026-01-15', activityExemptAt: null, activityExemptReason: '', activityExemptById: null }).where(eq(s.member.id, idler.memberId!))
    }
    finally {
      await pool.end()
    }
    const name = who('idler', info).callsign
    await login(page, 'idleboss', info)
    await page.goto('/portal/mitglieder')
    const card = page.getByTestId('work-inactive')
    await card.getByTestId('inactive-toggle').click()
    await card.getByTestId('inactive-member').filter({ hasText: name }).getByTestId('inactive-exempt').click()
    const dialog = page.getByTestId('activity-exempt-dialog')
    await dialog.getByTestId('activity-exempt-reason').fill('Auslandseinsatz bis Sommer')
    if (SHOTS) await dialog.screenshot({ path: `${SHOTS}/ausklammern-${info.project.name}.png` })
    await dialog.getByTestId('activity-exempt-save').click()
    await expect(card.getByTestId('inactive-member').filter({ hasText: name })).toHaveCount(0)
    await page.getByTestId('filter-Ausgeklammert').click()
    await page.getByTestId('member-search').fill(name)
    const row = page.getByTestId('member-row').filter({ hasText: name })
    await expect(row.getByTestId('status')).toHaveText('AUSGEKLAMMERT')

    await page.goto(`/portal/mitglieder/${idler.memberId}`)
    const info2 = page.getByTestId('dossier-exempt-info')
    await expect(info2).toContainText('Auslandseinsatz bis Sommer')
    if (SHOTS) await page.getByTestId('dossier-last-active').locator('xpath=ancestor::dl').screenshot({ path: `${SHOTS}/profil-ausgeklammert-${info.project.name}.png` })
    await info2.getByTestId('dossier-unexempt').click()
    await expect(page.getByTestId('dossier-exempt-info')).toHaveCount(0)
    await expect(page.getByTestId('dossier-exempt')).toBeVisible()
  })

  test('ohne Recht keine Liste und keine Knöpfe', async ({ page }, info) => {
    await reset('idler', info)
    const other = await reset('idleboss', info)
    await login(page, 'idler', info)
    await page.goto('/portal/mitglieder')
    await expect(page.getByTestId('member-table')).toBeVisible()
    await expect(page.getByTestId('work-inactive')).toHaveCount(0)
    await page.goto(`/portal/mitglieder/${other.memberId}`)
    await expect(page.getByTestId('dossier-last-active')).toBeVisible()
    await expect(page.getByTestId('dossier-mark-active')).toHaveCount(0)
  })
})

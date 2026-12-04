import { expect, type Page, test, type TestInfo } from '@playwright/test'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset, who } from './support/login.ts'
import { openDb, removeMembers } from './support/seed.ts'
import { and, eq, schema as s } from '@eudef/db'

/** Datenbank direkt (Aufräumen, Anfragen anlegen) */
async function withDb<T>(fn: (db: ReturnType<typeof openDb>['db']) => Promise<T>): Promise<T> {
  const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
  try {
    return await fn(db)
  }
  finally {
    await pool.end()
  }
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Portal' })
const suffix = (info: TestInfo) => variantOf(info.project.name)

async function openDossier(page: Page, callsign: string) {
  await page.goto('/portal/mitglieder')
  await page.getByTestId('member-search').fill(callsign)
  await page.getByRole('link', { name: callsign, exact: true }).click()
  await expect(page.getByTestId('dossier-callsign')).toHaveText(callsign)
}

test.describe('Mitglieder & Organisation', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'default' })

  test('Navigation nach Rechten; Adminpanel führt zum ersten erlaubten Unterpunkt (NV-01, NV-02, NV-04, NV-05)', async ({ page }, info) => {
    await reset('soldier', info)
    await login(page, 'soldier', info)
    for (const label of ['Mitglieder', 'Organigramm', 'Organisationseinheiten', 'Mein Profil']) {
      await expect(nav(page).getByRole('link', { name: new RegExp(`^[\\d.]+ ${label}$`) })).toBeVisible()
    }
    await expect(nav(page).getByRole('link', { name: /Adminpanel|Organisation$/ })).toHaveCount(0)
    await page.goto('/portal/admin/rechte')
    await expect(page.getByText('Die Rechte verwalten nur Superuser.')).toBeVisible()

    await page.context().clearCookies()
    await reset('chief', info)
    await login(page, 'chief', info)
    await expect(nav(page).getByRole('link', { name: '06.6 Organisation' })).toBeVisible()
    await nav(page).getByRole('link', { name: '06 Adminpanel' }).click()
    await expect(page).toHaveURL(/\/portal\/admin\/rechte$/)
    await expect(page.getByRole('heading', { name: 'Rechte' })).toBeVisible()
  })

  test('Mitgliederliste mit Suche und Filtern; Mein Profil öffnet das eigene Dossier (MG-01, MG-02, DO-01, DO-02)', async ({ page }, info) => {
    await reset('soldier', info)
    const { callsign } = who('soldier', info)
    await login(page, 'soldier', info)
    await page.goto('/portal/mitglieder')
    await page.getByTestId('member-search').fill(callsign)
    const row = page.getByTestId('member-row').filter({ hasText: callsign })
    await expect(row).toContainText('E2E-Gefreiter')
    await expect(row).toContainText('E2E-V-Soldat')
    await expect(row).toContainText('Ohne Zuordnung')
    await page.getByTestId('member-search').fill(who('discharged', info).callsign)
    await expect(page.getByTestId('member-row')).toHaveCount(0)
    await page.getByTestId('filter-Entlassen').click()
    await expect(page.getByTestId('member-row')).toHaveCount(1)
    await expect(page.getByTestId('member-row').getByTestId('status')).toHaveText('Entlassen')

    await nav(page).getByRole('link', { name: '04 Mein Profil' }).click()
    await expect(page.getByTestId('dossier-callsign')).toHaveText(callsign)
    await expect(page.getByTestId('dossier-posts')).toHaveText('E2E-V-Soldat')
    // Ohne Rechte: keine Dienstakte, keine Notizen, keine Verwaltung (GR-02, DO-09, DO-10)
    await expect(page.getByTestId('tab-ov')).toBeVisible()
    for (const t of ['akte', 'notes', 'adm']) await expect(page.getByTestId(`tab-${t}`)).toHaveCount(0)
  })

  test('Urlaub im Profil beantragen, in der Mitgliederliste bestätigen (MG-05, MG-06, MG-03)', async ({ page }, info) => {
    await reset('soldier', info)
    await reset('chief', info)
    const { callsign } = who('soldier', info)
    await login(page, 'soldier', info)
    await page.goto('/portal/profil')
    const leave = page.getByTestId('leave')
    await leave.locator('input[name=fromOn]').fill('2026-01-01')
    await leave.locator('input[name=reason]').fill('E2E-Urlaub')
    await leave.getByRole('button', { name: 'Urlaub beantragen' }).click()
    await expect(leave).toContainText('ab 01.01.2026 (bis auf Weiteres)')
    await expect(leave).toContainText('offen')

    await page.context().clearCookies()
    await login(page, 'chief', info)
    await page.goto('/portal/mitglieder')
    const request = page.getByTestId('leave-request').filter({ hasText: callsign })
    await expect(request).toContainText('E2E-Urlaub')
    await request.getByRole('button', { name: 'Bestätigen' }).click()
    await expect(request).toHaveCount(0)
    await page.getByTestId('member-search').fill(callsign)
    await expect(page.getByTestId('member-row').getByTestId('status')).toHaveText('Urlaub')
  })

  test('Anwärter aufnehmen, Checkliste abhaken, in die Mannschaft übernehmen (MG-04, MG-08, MG-09)', async ({ page }, info) => {
    const recruit = `E2E-Rekrut-${suffix(info)}`
    await withDb(db => removeMembers(db, [recruit]))
    await reset('chief', info)
    await login(page, 'chief', info)
    await page.goto('/portal/mitglieder')
    const form = page.getByTestId('work-onboard')
    await form.locator('input[name=callsign]').fill(recruit)
    await form.locator('input[name=recruitedBy]').fill('E2E-Chef')
    await form.getByRole('button', { name: 'Als Anwärter aufnehmen' }).click()
    await expect(page).toHaveURL(/\/portal\/mitglieder\/\d+$/)
    await expect(page.getByTestId('dossier-callsign')).toHaveText(recruit)
    await expect(page.getByTestId('dossier').getByTestId('status').first()).toHaveText('Anwärter')

    const onboarding = page.getByTestId('onboarding')
    await expect(onboarding).toContainText('geworben von E2E-Chef')
    const takeOver = onboarding.getByRole('button', { name: 'In die Mannschaft übernehmen' })
    await expect(takeOver).toBeDisabled()
    const boxes = onboarding.getByRole('checkbox')
    for (let i = 0; i < await boxes.count(); i++) {
      await boxes.nth(i).check()
      await expect(boxes.nth(i)).toBeChecked()
    }
    await takeOver.click()
    await expect(page.getByTestId('onboarding')).toHaveCount(0)
    await expect(page.getByTestId('dossier')).toContainText('Mannschaft')

    await page.getByTestId('tab-akte').click()
    await expect(page.getByTestId('records')).toContainText('EINTRITT')
    await expect(page.getByTestId('records')).toContainText('In die Mannschaft übernommen')
  })

  test('Verwaltung: Dienstposten mit Voraussetzung nur nach Bestätigung, Slotfreigabe, Discord (DO-16, DO-17, DO-22, DO-23)', async ({ page }, info) => {
    await reset('soldier', info)
    await reset('chief', info)
    const { callsign } = who('soldier', info)
    await login(page, 'chief', info)
    await openDossier(page, callsign)
    await page.getByTestId('tab-adm').click()
    const block = page.getByTestId('admin-assignment')
    const lead = block.locator('label').filter({ hasText: 'E2E-Zugführer' })
    await expect(lead).toContainText('fehlt: Mindestrang E2E-Hauptmann')
    await lead.getByRole('checkbox').check()
    await block.getByRole('button', { name: 'Speichern' }).click()
    await expect(block.getByRole('alert')).toContainText('E2E-Zugführer: Mindestrang E2E-Hauptmann fehlt')
    await block.getByRole('button', { name: 'Trotzdem vergeben' }).click()
    await expect(page.getByTestId('dossier-posts')).toHaveText(/E2E-Zugführer/)

    const unlocks = page.getByTestId('admin-unlocks')
    const role = unlocks.getByRole('group', { name: 'Freigabe E2E-Schütze' })
    await role.getByRole('button', { name: 'X' }).click()
    await expect(role.getByRole('button', { name: 'X' })).toHaveAttribute('aria-pressed', 'true')

    const discord = page.getByTestId('admin-discord')
    await expect(discord).toContainText(who('soldier', info).discordId)
    await expect(discord).toContainText('bestätigt')

    await page.getByTestId('tab-akte').click()
    await expect(page.getByTestId('records')).toContainText('trotz fehlender Voraussetzung')
  })

  test('Discord-Zuordnung aus dem Login bestätigen; landet in der Dienstakte (MG-07)', async ({ page }, info) => {
    const veteran = `E2E-Veteran-${suffix(info)}`
    const { discordId } = await reset('claimer', info)
    await reset('chief', info)
    await withDb(async (db) => {
      await removeMembers(db, [veteran])
      const [career] = await db.select({ id: s.career.id }).from(s.career).where(eq(s.career.name, 'E2E-Mannschaft'))
      await db.insert(s.member).values({ callsign: veteran, careerId: career!.id })
      await db.delete(s.discordClaim).where(and(eq(s.discordClaim.discordId, discordId)))
      await db.insert(s.discordClaim).values({ discordId, discordName: 'Altgedienter', requestedCallsign: veteran })
    })
    await login(page, 'chief', info)
    await page.goto('/portal/mitglieder')
    const claim = page.getByTestId('claim-request').filter({ hasText: discordId })
    await expect(claim).toContainText(`möchte Akte „${veteran}“`)
    await claim.getByRole('button', { name: 'Zuordnen' }).click()
    await expect(claim).toHaveCount(0)
    await openDossier(page, veteran)
    await page.getByTestId('tab-akte').click()
    await expect(page.getByTestId('records')).toContainText('Discord-Konto „Altgedienter“ zugeordnet')
    await withDb(db => removeMembers(db, [veteran]))
  })

  test('Rechte: direkte Funktion vergeben, „effektiv“ mit Herkunft, Änderungsprotokoll (AD-01)', async ({ page }, info) => {
    await reset('soldier', info)
    await reset('chief', info)
    const { callsign } = who('soldier', info)
    await login(page, 'chief', info)
    await page.goto('/portal/admin/rechte')
    await page.getByTestId('rights-tab-members').click()
    await page.getByTestId(`rights-target-${callsign}`).click()
    await page.getByTestId('perm-person.notes').check()
    await expect(page.getByTestId('effective-person.notes')).toContainText('über direkt')
    await page.getByTestId('rights-tab-overview').click()
    await expect(page.getByTestId('grant-log')).toContainText(`${callsign}: „Interne Notizen lesen & schreiben“ vergeben`)
    await page.getByTestId('rights-tab-super').click()
    await expect(page.getByTestId('superusers')).toContainText(who('chief', info).callsign)
  })

  test('Organisation: neue OE mit Leiter-Posten, Organigramm und OE-Kachel filtern die Liste, OE löschen (AD-18, AD-19, MG-12 bis MG-17)', async ({ page }, info) => {
    const oe = `E2E-OE-${suffix(info)}`
    await withDb(async (db) => {
      await db.delete(s.orgUnit).where(eq(s.orgUnit.name, oe))
      const [old] = await db.select({ id: s.post.id }).from(s.post).where(eq(s.post.name, `Leiter ${oe}`))
      if (old) {
        await db.delete(s.permissionGrant).where(eq(s.permissionGrant.postId, old.id))
        await db.delete(s.post).where(eq(s.post.id, old.id))
      }
    })
    await reset('soldier', info)
    await reset('chief', info)
    await login(page, 'chief', info)
    await page.goto('/portal/admin/organisation')
    await page.getByTestId('org-tab-units').click()
    await page.locator('input[name=newUnit]').fill(oe)
    await page.getByRole('button', { name: 'Anlegen' }).click()
    const unit = page.getByTestId('admin-unit').filter({ has: page.locator(`input[name=unitName]`) }).filter({ hasText: `Leitung (Leiter ${oe})` })
    await expect(unit).toBeVisible()
    await unit.locator('select[name=unitLead]').selectOption({ label: who('soldier', info).callsign })
    await expect(page.getByText('Leitung vergeben.', { exact: true })).toBeVisible()

    await page.goto('/portal/organigramm')
    const tile = page.getByTestId('org-unit').filter({ hasText: oe })
    await expect(tile).toContainText(who('soldier', info).callsign)
    await tile.click()
    await expect(page).toHaveURL(/\/portal\/oes\?oe=\d+$/)
    await expect(page.getByTestId('oe-tile').filter({ hasText: oe })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('member-row')).toHaveCount(0)

    await page.goto('/portal/admin/organisation')
    await page.getByTestId('org-tab-units').click()
    await unit.getByRole('button', { name: 'Löschen' }).click()
    await expect(page.getByText('OE gelöscht.', { exact: true })).toBeVisible()
    await expect(unit).toHaveCount(0)
  })
})

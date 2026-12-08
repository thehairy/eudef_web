import { expect, type Page, test, type TestInfo } from '@playwright/test'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, openNav, reset, who } from './support/login.ts'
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
    await openNav(page)
    for (const label of ['Mitglieder', 'Organigramm', 'Organisationseinheiten', 'Mein Profil']) {
      await expect(nav(page).getByRole('link', { name: new RegExp(`^[\\d.]+ ${label}$`) })).toBeVisible()
    }
    await expect(nav(page).getByRole('link', { name: /Adminpanel|Organisation$/ })).toHaveCount(0)
    await page.goto('/portal/admin/rechte')
    await expect(page.getByText('Die Rechte verwalten nur Superuser.')).toBeVisible()

    await page.context().clearCookies()
    await reset('chief', info)
    await login(page, 'chief', info)
    await openNav(page)
    // 06 Adminpanel ist standardmäßig eingeklappt (Unterpunkte ausgeblendet)
    await expect(nav(page).getByRole('link', { name: '06.3 Personal' })).toHaveCount(0)
    await nav(page).getByTestId('nav-toggle-06').click()
    await expect(nav(page).getByTestId('nav-toggle-06')).toHaveAttribute('aria-expanded', 'true')
    await expect(nav(page).getByRole('link', { name: '06.3 Personal' })).toBeVisible()
    await nav(page).getByRole('link', { name: '06 Adminpanel' }).click()
    await expect(page).toHaveURL(/\/portal\/admin\/slotvorlagen$/)
    await expect(page.getByRole('heading', { name: 'Team-Vorlagen' })).toBeVisible()
    // Bereich „Portal & Rechte“ führt zur ersten Seite darin; die übrigen stehen oben als Reiter
    await openNav(page)
    await nav(page).getByRole('link', { name: '06.5 Portal & Rechte' }).click()
    await expect(page).toHaveURL(/\/portal\/admin\/rechte$/)
    await expect(page.getByRole('heading', { name: 'Berechtigungen' })).toBeVisible()
    await openNav(page)
    await expect(nav(page).getByRole('link', { name: '06.5 Portal & Rechte' })).toHaveAttribute('aria-current', 'page')
    await page.keyboard.press('Escape') // Handy: Menü wieder schließen
    await expect(page.getByTestId('admin-tab-rechte')).toHaveAttribute('aria-current', 'page')
    await page.getByTestId('admin-tab-jahresrueckblick').click()
    await expect(page).toHaveURL(/\/portal\/admin\/jahresrueckblick$/)
    await expect(page.getByTestId('admin-tab-wuensche')).toHaveCount(0)
    await openNav(page)
    await expect(nav(page).getByRole('link', { name: '06.5 Portal & Rechte' })).toHaveAttribute('aria-current', 'page')
    // Innerhalb des Adminpanels bleibt die Gruppe offen
    await expect(nav(page).getByRole('link', { name: '06.3 Personal' })).toBeVisible()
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
    await page.getByTestId('member-search').fill(who('discharged', info).callsign)
    await expect(page.getByTestId('member-row')).toHaveCount(0)
    await page.getByTestId('filter-Entlassen').click()
    await expect(page.getByTestId('member-row')).toHaveCount(1)
    await expect(page.getByTestId('member-row').getByTestId('status')).toHaveText('ENTLASSEN')

    await openNav(page)
    await nav(page).getByRole('link', { name: '04 Mein Profil' }).click()
    await expect(page.getByTestId('dossier-callsign')).toHaveText(callsign)
    await expect(page.getByTestId('dossier-posts')).toHaveText('E2E-V-Soldat')
    // Ohne Rechte: eigene Dienstakte nur lesend, keine Notizen, keine Verwaltung (GR-02, DO-09, DO-10, DO-14)
    await expect(page.getByTestId('tab-ov')).toBeVisible()
    await expect(page.getByTestId('tab-akte')).toBeVisible()
    for (const t of ['notes', 'adm']) await expect(page.getByTestId(`tab-${t}`)).toHaveCount(0)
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
    await expect(leave).toContainText('ab 01.01.2026')
    await expect(leave).toContainText('OFFEN')

    await page.context().clearCookies()
    await login(page, 'chief', info)
    await page.goto('/portal/mitglieder')
    const request = page.getByTestId('leave-request').filter({ hasText: callsign })
    await expect(request).toContainText('E2E-Urlaub')
    await request.getByRole('button', { name: 'Bestätigen' }).click()
    await expect(request).toHaveCount(0)
    await page.getByTestId('member-search').fill(callsign)
    await expect(page.getByTestId('member-row').getByTestId('status')).toHaveText('URLAUB')
  })

  test('Anwärter aufnehmen, Checkliste abhaken, in die Mannschaft übernehmen (MG-04, MG-08, MG-09)', async ({ page }, info) => {
    const recruit = `E2E-Rekrut-${suffix(info)}`
    await withDb(db => removeMembers(db, [recruit]))
    await reset('chief', info)
    await login(page, 'chief', info)
    await page.goto('/portal/mitglieder')
    const chief = who('chief', info).callsign
    const form = page.getByTestId('work-onboard')
    await form.getByRole('button', { name: '+ Anwärter anlegen' }).click()
    await form.locator('input[name=callsign]').fill(recruit)
    await form.locator('select[name=recruitedBy]').selectOption({ label: chief })
    await form.getByRole('button', { name: 'Anlegen', exact: true }).click()
    await expect(page).toHaveURL(/\/portal\/mitglieder\/\d+$/)
    await expect(page.getByTestId('dossier-callsign')).toHaveText(recruit)
    await expect(page.getByTestId('dossier-status')).toHaveText('ANWÄRTER')

    const onboarding = page.getByTestId('onboarding')
    await expect(onboarding).toContainText(`Geworben von ${chief}`)
    const takeOver = onboarding.getByRole('button', { name: /In die Mannschaft übernehmen/ })
    await expect(takeOver).toHaveCount(0)
    const ticks = onboarding.getByRole('button', { name: / abhaken$/ })
    const n = await ticks.count()
    expect(n).toBeGreaterThan(0)
    for (let i = 0; i < n; i++) {
      await ticks.nth(i).click()
      await expect(ticks.nth(i)).toHaveAttribute('aria-pressed', 'true')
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
    await withDb(async (db) => {
      const [area] = await db.select({ id: s.area.id }).from(s.area).where(eq(s.area.code, 'E2E'))
      await db.insert(s.role).values({ name: 'E2E-Grundrolle', slug: 'e2e-grundrolle', areaId: area!.id, baseUnlock: true })
        .onDuplicateKeyUpdate({ set: { baseUnlock: true, disabled: false } })
    })
    const { callsign } = who('soldier', info)
    await login(page, 'chief', info)
    await openDossier(page, callsign)
    await page.getByTestId('tab-adm').click()
    const block = page.getByTestId('admin-assignment')
    const lead = block.getByTestId('post-E2E-Zugführer')
    await lead.click()
    await expect(lead).toHaveAttribute('aria-pressed', 'true')
    await expect(lead).toContainText('Voraussetzung: Mindestrang E2E-Hauptmann')
    await block.getByRole('button', { name: 'Änderungen eintragen' }).click()
    await expect(block.getByRole('alert')).toContainText('E2E-Zugführer: Mindestrang E2E-Hauptmann fehlt')
    await block.getByRole('button', { name: 'Trotzdem vergeben' }).click()
    await expect(page.getByTestId('dossier-posts')).toHaveText(/E2E-Zugführer/)

    const unlocks = page.getByTestId('admin-unlocks')
    // Grundfreigabe (für jeden freigeschaltet) ist ohne eigene Freigabe als wirksame Stufe „Frei“ markiert
    const base = unlocks.getByRole('group', { name: 'Freigabe E2E-Grundrolle' })
    await expect(base.getByRole('button', { name: 'E2E-Grundrolle: Freigeschaltet (Grundfreigabe)' })).toHaveAttribute('data-base', 'true')
    await expect(base.getByRole('button', { name: 'E2E-Grundrolle: Keine Freigabe' })).toHaveAttribute('aria-pressed', 'true')
    const role = unlocks.getByRole('group', { name: 'Freigabe E2E-Schütze' })
    await role.getByRole('button', { name: 'E2E-Schütze: Freigeschaltet' }).click()
    await unlocks.getByRole('button', { name: 'Freigaben speichern' }).click()
    await expect(page.getByText('Gespeichert und in der Dienstakte eingetragen.', { exact: true })).toBeVisible()
    await expect(role.getByRole('button', { name: 'E2E-Schütze: Freigeschaltet' })).toHaveAttribute('aria-pressed', 'true')

    // Qualifikationen & Slots: Detailansicht je Bereich, nur zum Ansehen, mit Herkunft der wirksamen Stufe
    await page.getByTestId('tab-qual').click()
    await page.getByTestId('unlock-detail-toggle').click()
    const detail = page.getByTestId('unlock-detail')
    await expect(detail.getByRole('group', { name: 'Freigabe E2E-Schütze' }).getByLabel('E2E-Schütze: Freigeschaltet', { exact: true })).toHaveAttribute('data-mark', 'own')
    await expect(detail.getByRole('group', { name: 'Freigabe E2E-Grundrolle' }).getByLabel('E2E-Grundrolle: Freigeschaltet (Grundfreigabe für alle)')).toHaveAttribute('data-mark', 'base')
    await expect(detail.getByRole('button')).toHaveCount(0)
    await page.getByTestId('tab-adm').click()

    const discord = page.getByTestId('admin-discord')
    await expect(discord).toContainText(who('soldier', info).discordId)
    await expect(discord).toContainText('bestätigt')

    await page.getByTestId('tab-akte').click()
    await expect(page.getByTestId('records')).toContainText('trotz fehlender Voraussetzung')
    await expect(page.getByTestId('records')).toContainText('Slotfreigaben: E2E-Schütze')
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
    await expect(claim).toContainText(`möchte zur Personalakte ${veteran}`)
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
    await page.getByTestId('rights-member').selectOption({ label: callsign })
    await page.getByTestId('perm-person.notes').check()
    await expect(page.getByTestId('effective-person.notes')).toContainText('direkt')
    await expect(page.getByTestId('grant-log')).toContainText(`${callsign}: „Interne Notizen lesen & schreiben“ vergeben`)
    await page.getByTestId('rights-tab-super').click()
    await expect(page.getByTestId('superusers')).toContainText(who('chief', info).callsign)
  })

  test('Rechte: Dienstposten suchen, anpinnen, Funktion und ganzen Bereich vergeben, vergleichen (AD-01)', async ({ page }, info) => {
    const name = `E2E-Rechteposten-${suffix(info)}`
    const cleanup = () => withDb(async (db) => {
      const [old] = await db.select({ id: s.post.id }).from(s.post).where(eq(s.post.name, name))
      if (!old) return
      await db.delete(s.permissionGrant).where(eq(s.permissionGrant.postId, old.id))
      await db.delete(s.post).where(eq(s.post.id, old.id))
    })
    await cleanup()
    const postId = await withDb(async (db) => {
      await db.insert(s.post).values({ name })
      const [p] = await db.select({ id: s.post.id }).from(s.post).where(eq(s.post.name, name))
      return p!.id
    })
    await reset('chief', info)
    await login(page, 'chief', info)
    try {
      await page.goto('/portal/admin/rechte')
      await page.evaluate(() => localStorage.removeItem('eudef.rights.targets'))
      await page.reload()
      await page.getByTestId('rights-target-search').fill(name)
      await page.getByTestId(`rights-target-post-${postId}`).click()
      await expect(page.getByTestId('rights-target-name')).toHaveText(name)

      await page.getByTestId('target-perm-modset.edit').check()
      await expect(page.getByTestId('grant-log')).toContainText(`Dienstposten ${name}: „`)
      await page.getByTestId('rights-area-all-Personal').click()
      await expect(page.getByTestId('rights-area-all-Personal')).toBeDisabled()
      await expect(page.getByTestId('target-perm-person.notes')).toBeChecked()
      await page.getByTestId('rights-area-none-Personal').click()
      await expect(page.getByTestId('rights-area-none-Personal')).toBeDisabled()
      await expect(page.getByTestId('target-perm-person.notes')).not.toBeChecked()

      // Nur zugewiesene: übrig bleibt die eine vergebene Funktion
      await page.getByTestId('rights-only-assigned').click()
      await expect(page.getByTestId('target-perm-modset.edit')).toBeVisible()
      await expect(page.getByTestId('target-perm-person.notes')).toHaveCount(0)

      // Anpinnen: nach dem Neuladen oben unter „Angepinnt“ und wieder gewählt
      await page.getByTestId(`rights-pin-post-${postId}`).click()
      await page.reload()
      await expect(page.getByTestId('rights-target-name')).toHaveText(name)
      await expect(page.getByTestId(`rights-pin-post-${postId}`)).toHaveAttribute('aria-pressed', 'true')

      // Vergleich zeigt den Stand des anderen Eintrags je Funktion
      await page.getByTestId('rights-compare').selectOption({ label: 'E2E-V-Soldat' })
      await expect(page.getByTestId('rights-matrix')).toContainText('E2E-V-Soldat')
    }
    finally {
      await page.evaluate(() => localStorage.removeItem('eudef.rights.targets')).catch(() => {})
      await cleanup()
    }
  })

  test('Rechte: Bezeichnung und Beschreibung einer Funktion im Adminpanel ändern', async ({ page }, info) => {
    // Der Funktionskatalog ist für alle gleich: nur der Desktop-Lauf ändert ihn und setzt ihn zurück
    test.skip(info.project.name !== 'chromium', 'Katalog nur im Desktop-Lauf ändern')
    const key = 'changelog.edit'
    const [orig] = await withDb(db => db.select({ name: s.permission.name, description: s.permission.description }).from(s.permission).where(eq(s.permission.key, key)))
    await reset('chief', info)
    await login(page, 'chief', info)
    try {
      await page.goto('/portal/admin/rechte')
      await page.getByTestId('rights-tab-texts').click()
      const row = page.getByTestId(`perm-text-${key}`)
      await expect(page.getByTestId(`perm-save-${key}`)).toBeDisabled()
      await page.getByTestId(`perm-name-${key}`).fill('Changelog bearbeiten (E2E)')
      await page.getByTestId(`perm-desc-${key}`).fill('Beschreibung aus dem Browsertest.')
      await row.getByRole('button', { name: 'Speichern' }).click()
      await expect(page.getByTestId('grant-log')).toContainText('Funktion Changelog bearbeiten (E2E): Bezeichnung')
      await page.getByTestId('rights-tab-targets').click()
      await expect(page.getByTestId('rights-matrix')).toContainText('Beschreibung aus dem Browsertest.')
    }
    finally {
      await withDb(db => db.update(s.permission).set({ name: orig!.name, description: orig!.description }).where(eq(s.permission.key, key)))
    }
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
    await page.getByRole('button', { name: '+ Hinzufügen' }).first().click()
    const unit = page.locator(`[data-testid=admin-unit][data-unit="${oe}"]`)
    await expect(unit).toBeVisible()
    await unit.locator('select[name=unitLead]').selectOption({ label: who('soldier', info).callsign })
    await expect(page.getByText('Leitung vergeben.', { exact: true })).toBeVisible()

    await page.goto('/portal/organigramm')
    const chart = page.getByTestId('org-chart')
    await expect(chart).toContainText(who('soldier', info).callsign)
    await chart.getByRole('link', { name: oe, exact: true }).click()
    await expect(page).toHaveURL(/\/portal\/oes\?oe=\d+$/)
    const id = new URL(page.url()).searchParams.get('oe')
    await expect(page.getByTestId(`oe-tile-${id}`)).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('oe-card')).toHaveCount(1)
    await expect(page.getByTestId('oe-card')).toContainText(`Leiter ${oe}`)

    await page.goto('/portal/admin/organisation')
    await page.getByTestId('org-tab-units').click()
    await unit.getByRole('button', { name: `OE ${oe} löschen` }).click()
    await expect(page.getByText('OE gelöscht.', { exact: true })).toBeVisible()
    await expect(unit).toHaveCount(0)
  })
})

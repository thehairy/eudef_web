import { expect, test, type TestInfo } from '@playwright/test'
import { and, eq, schema } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, openNav, reset, who } from './support/login.ts'
import { E2E_MAP, E2E_TEAM_SET, openDb, seedMission } from './support/seed.ts'

/** Mission für diesen Test frisch anlegen (räumt ältere E2E-Missionen der Variante weg) */
async function freshMission(info: TestInfo) {
  const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
  try {
    return await seedMission(db, variantOf(info.project.name))
  }
  finally {
    await pool.end()
  }
}

const inDays = (n: number) => {
  const d = new Date(Date.now() + n * 24 * 3600_000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

test.describe('Missionen', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  test.describe.configure({ mode: 'default' })

  test('Mission erstellen: Pflichtfelder, Team-Vorlage, Veröffentlichen, Hauptzeus geslottet (ME-01, ME-02, ME-04, ME-06)', async ({ page }, info) => {
    await reset('leader', info)
    await freshMission(info)
    const { callsign } = who('leader', info)
    const title = `E2E-Mission ${variantOf(info.project.name)}`
    await login(page, 'leader', info)
    await page.goto('/portal/missionen')
    await page.getByRole('link', { name: '+ Mission erstellen' }).click()
    await expect(page).toHaveURL(/\/portal\/missionen\/neu$/)
    await expect(page.getByTestId('mission-publish')).toBeDisabled()
    await expect(page.getByText('Titel fehlt.')).toBeVisible()

    await page.getByTestId('mission-title').fill(title)
    await page.getByTestId('mission-date').fill(inDays(25))
    // Kartenauswahl mit Bild: alphabetisch, Freitext als letzte Option
    await page.getByTestId('mission-map').click()
    const names = await page.getByRole('listbox').getByRole('option').allInnerTexts()
    const maps = names.slice(0, -1).map(n => n.replace('✓', '').trim())
    expect(maps).toEqual([...maps].sort(new Intl.Collator('de', { numeric: true, sensitivity: 'base' }).compare))
    expect(names.at(-1)).toContain('Andere Karte (Freitext)')
    // Freitext wählen öffnet das Namensfeld, auch solange es noch leer ist
    await page.getByRole('listbox').getByRole('option', { name: /Andere Karte \(Freitext\)/ }).click()
    await expect(page.getByTestId('mission-map')).toContainText('Andere Karte (Freitext)')
    await expect(page.getByRole('textbox', { name: 'Name der Karte' })).toBeVisible()
    await page.getByTestId('mission-map').click()
    await page.getByRole('listbox').getByRole('option', { name: E2E_MAP, exact: true }).click()
    await expect(page.getByTestId('mission-map')).toContainText(E2E_MAP)
    await page.getByTestId('teamset').selectOption({ label: E2E_TEAM_SET })
    // Feste Inhaber aus der Vorlage standardmäßig übernehmen
    await expect(page.getByRole('checkbox', { name: 'Feste Slots verwenden' })).toBeChecked()
    await page.getByTestId('mission-publish').click()

    await expect(page).toHaveURL(/\/portal\/missionen\/\d+$/)
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    await expect(page.getByTestId('slot-zeus:0')).toContainText(callsign)
  })

  test('Mission erstellen: automatisch als Entwurf speichern, später fortsetzen, kopieren, löschen und veröffentlichen', async ({ page }, info) => {
    await reset('leader', info)
    const title = `E2E-Entwurf ${variantOf(info.project.name)}`
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    await db.delete(schema.mission).where(eq(schema.mission.title, `${title} Teil 1`)).finally(() => pool.end())
    await login(page, 'leader', info)
    await page.goto('/portal/missionen/neu')
    await expect(page.getByTestId('draft-status')).toContainText('automatisch als Entwurf')
    // Bloßes Öffnen legt keinen Entwurf an
    await page.waitForTimeout(2000)
    await expect(page).toHaveURL(/\/portal\/missionen\/neu$/)

    await page.getByTestId('mission-title').fill(title)
    await page.getByTestId('mission-date').fill(inDays(26))
    await expect(page.getByTestId('draft-status')).toContainText('Entwurf gespeichert')
    await expect(page).toHaveURL(/entwurf=\d+/)
    // Letzte Änderung direkt vor dem Verlassen geht nicht verloren
    await page.getByTestId('mission-title').fill(`${title} Teil 1`)
    await page.getByRole('link', { name: 'Alle Missionen' }).click()

    const row = page.getByTestId('mission-draft').filter({ hasText: `${title} Teil 1` })
    await expect(row).toBeVisible()
    await row.getByTestId('draft-copy').click()
    const copy = page.getByTestId('mission-draft').filter({ hasText: `${title} Teil 1 (Kopie)` })
    await expect(copy).toBeVisible()
    await copy.getByTestId('draft-delete').click()
    await copy.getByTestId('draft-delete-confirm').click()
    await expect(copy).toHaveCount(0)

    await row.getByRole('link', { name: 'Fortsetzen' }).click()
    await expect(page.getByTestId('mission-title')).toHaveValue(`${title} Teil 1`)
    await expect(page.getByTestId('mission-date')).toHaveValue(inDays(26))
    await page.getByTestId('mission-map').click()
    await page.getByRole('listbox').getByRole('option', { name: E2E_MAP, exact: true }).click()
    await page.getByTestId('teamset').selectOption({ label: E2E_TEAM_SET })
    await page.getByTestId('mission-publish').click()
    await expect(page).toHaveURL(/\/portal\/missionen\/\d+$/)

    // Veröffentlicht: Entwurf ist weg
    await page.goto('/portal/missionen')
    await expect(page.getByTestId('mission-create')).toBeVisible()
    await expect(page.getByTestId('mission-drafts')).toHaveCount(0)

    // Bestehende Mission als neuen Entwurf kopieren: Termin leer, Kopie sofort unter „Meine Entwürfe“
    await page.getByRole('link', { name: `${title} Teil 1` }).first().click()
    await page.getByTestId('mission-actions').click()
    await page.getByTestId('mission-copy-draft').click()
    await expect(page.getByTestId('copy-notice')).toBeVisible()
    await expect(page).toHaveURL(/entwurf=\d+/)
    await expect(page).not.toHaveURL(/kopie=/)
    await expect(page.getByTestId('mission-title')).toHaveValue(`${title} Teil 1 (Kopie)`)
    await expect(page.getByTestId('mission-date')).toHaveValue('')
    await page.getByRole('link', { name: 'Alle Missionen' }).click()
    const copied = page.getByTestId('mission-draft').filter({ hasText: `${title} Teil 1 (Kopie)` })
    await expect(copied).toBeVisible()
    await copied.getByTestId('draft-delete').click()
    await copied.getByTestId('draft-delete-confirm').click()
    await expect(page.getByTestId('mission-drafts')).toHaveCount(0)
  })

  test('Mission erstellen: Aufklärungsbild ans Briefing hängen, legt Entwurf an und geht beim Veröffentlichen mit (WUN-45)', async ({ page }, info) => {
    await reset('leader', info)
    const title = `E2E-Anlage ${variantOf(info.project.name)}`
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    await db.delete(schema.mission).where(eq(schema.mission.title, title)).finally(() => pool.end())
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
    await login(page, 'leader', info)
    await page.goto('/portal/missionen/neu')
    await expect(page.getByTestId('draft-status')).toContainText('automatisch als Entwurf')

    // Erstes Bild legt den Entwurf an, auch ohne andere Änderung
    const box = page.getByTestId('briefing-attachments')
    await box.getByRole('textbox', { name: 'Titel der Anlage' }).fill('Aufklärung Nord')
    await box.getByTestId('attachment-file').setInputFiles({ name: 'aufklaerung.png', mimeType: 'image/png', buffer: PNG })
    const fig = box.getByTestId('briefing-attachment')
    // Bild lädt erst im Sichtfeld (loading="lazy"); auf dem Handy liegt es unter „0 · Aus dem Kalender“ tiefer
    await fig.scrollIntoViewIfNeeded()
    await expect(fig.getByRole('img', { name: 'Aufklärung Nord' })).toHaveJSProperty('naturalWidth', 1)
    await expect(page).toHaveURL(/entwurf=\d+/)
    await box.getByTestId('attachment-file').setInputFiles({ name: 'weg.png', mimeType: 'image/png', buffer: PNG })
    await expect(fig).toHaveCount(2)
    await fig.filter({ hasText: 'weg' }).getByRole('button', { name: 'Anlage weg entfernen' }).click()
    await expect(fig).toHaveCount(1)

    // Nach dem Neuladen noch da
    await page.reload()
    await expect(page.getByTestId('briefing-attachment').getByRole('img', { name: 'Aufklärung Nord' })).toBeVisible()

    await page.getByTestId('mission-title').fill(title)
    await page.getByTestId('mission-date').fill(inDays(27))
    await page.getByTestId('mission-map').click()
    await page.getByRole('listbox').getByRole('option', { name: E2E_MAP, exact: true }).click()
    await page.getByTestId('teamset').selectOption({ label: E2E_TEAM_SET })
    await page.getByTestId('mission-publish').click()
    await expect(page).toHaveURL(/\/portal\/missionen\/\d+$/)
    await page.goto(`${new URL(page.url()).pathname}?tab=brief`)
    await page.getByTestId('briefing-attachment').scrollIntoViewIfNeeded()
    await expect(page.getByTestId('briefing-attachment').getByRole('img', { name: 'Aufklärung Nord' })).toHaveJSProperty('naturalWidth', 1)
  })

  test('Eigenes Missionsbild beim Erstellen: ersetzt das Kartenbild in Liste, Missionsseite und Gastansicht (WUN-44)', async ({ page }, info) => {
    await reset('leader', info)
    const title = `E2E-Missionsbild ${variantOf(info.project.name)}`
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    await db.delete(schema.mission).where(eq(schema.mission.title, title)).finally(() => pool.end())
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
    await login(page, 'leader', info)
    await page.goto('/portal/missionen/neu')
    const cover = page.getByTestId('mission-cover')
    await expect(cover).toContainText('KARTENBILD')
    await cover.getByTestId('mission-cover-file').setInputFiles({ name: 'bild.png', mimeType: 'image/png', buffer: PNG })
    await expect(cover.getByTestId('mission-cover-preview')).toHaveAttribute('src', /\/api\/mission-drafts\/\d+\/cover\?v=\d+/)
    await expect(cover).not.toContainText('KARTENBILD')
    await expect(page).toHaveURL(/entwurf=\d+/)

    await page.getByTestId('mission-title').fill(title)
    await page.getByTestId('mission-date').fill(inDays(28))
    await page.getByTestId('mission-map').click()
    await page.getByRole('listbox').getByRole('option', { name: E2E_MAP, exact: true }).click()
    await page.getByTestId('teamset').selectOption({ label: E2E_TEAM_SET })
    await page.getByTestId('mission-publish').click()
    await expect(page).toHaveURL(/\/portal\/missionen\/\d+$/)
    const id = Number(new URL(page.url()).pathname.split('/').pop())
    const coverSrc = new RegExp(`/api/missions/${id}/cover\\?v=\\d+`)
    await expect(page.getByTestId('mission-head').locator('img').first()).toHaveAttribute('src', coverSrc)
    await expect(page.getByTestId('mission-head').locator('img').first()).toHaveJSProperty('naturalWidth', 1)

    // Gastansicht lädt das Bild ohne Anmeldung
    const guest = await page.context().browser()!.newPage()
    const res = await guest.request.get(`/api/missions/${id}/cover?v=1`)
    expect(res.status()).toBe(200)
    expect(res.headers()['content-type']).toBe('image/png')
    await guest.goto(`/einsatz/${id}`)
    await expect(guest.locator(`img[src*="/api/missions/${id}/cover"]`).first()).toBeVisible()
    await guest.close()

    // In Event-Details entfernen: wieder Kartenbild
    await page.getByTestId('mission-actions').click()
    await page.getByTestId('details-edit').click()
    await page.getByTestId('mission-cover-remove').click()
    await expect(page.getByTestId('mission-cover')).toContainText('KARTENBILD')
    await expect(page.getByTestId('mission-head').locator('img').first()).not.toHaveAttribute('src', coverSrc)
  })

  test('Zusagen, Slot nehmen, mit zwei Klicks austragen; Slot-Protokoll (MI-10, MI-14, MI-16, MI-19)', async ({ page }, info) => {
    await reset('leader', info)
    await reset('trooper', info)
    const m = await freshMission(info)
    const { callsign } = who('trooper', info)
    await login(page, 'trooper', info)
    await page.goto(`/portal/missionen/${m.id}`)
    await expect(page.getByRole('heading', { name: m.title })).toBeVisible()

    await page.getByTestId('signup-yes').click()
    await expect(page.getByTestId('participants')).toContainText(callsign)

    const tile = page.getByTestId('slot-alpha:0')
    await tile.click()
    await expect(tile).toContainText(callsign)
    await expect(page.getByTestId('my-slot')).toContainText('E2E-Schütze')

    await tile.click()
    await expect(tile).toContainText('Austragen?')
    await tile.click()
    await expect(tile).not.toContainText(callsign)
    await expect(page.getByTestId('slot-log')).toContainText(callsign)
  })

  test('Zeus-Modus: Slot hinzufügen, Prüfen & speichern; Ansicht Liste bleibt gespeichert (ME-19, ME-20, ZK-20, MI-17)', async ({ page }, info) => {
    await reset('leader', info)
    const m = await freshMission(info)
    await login(page, 'leader', info)
    await page.goto(`/portal/missionen/${m.id}`)
    await page.getByTestId('zeus-toggle').click()
    await page.getByTestId('editor-team').first().getByRole('button', { name: '+ Slot' }).click()
    await page.getByRole('button', { name: 'Prüfen & speichern' }).click()
    await page.getByRole('button', { name: /^Speichern/ }).click()
    // erst wenn gespeichert ist, den Zeus-Modus verlassen (sonst landet der Klick mitten im Speichern)
    await expect(page.getByTestId('zeus-review')).toHaveCount(0)
    await expect(page.getByText('Ungespeicherte Änderungen an der Slotliste')).toHaveCount(0)
    await page.getByTestId('zeus-toggle').click()
    await expect(page.getByTestId('zeus-toggle')).toHaveText('Zeus-Modus: Slots bearbeiten')
    await expect(page.getByTestId('slot-alpha:2')).toBeVisible()

    await page.getByRole('button', { name: '☰ Liste' }).click()
    await page.reload()
    await expect(page.getByRole('button', { name: '☰ Liste' })).toHaveAttribute('aria-pressed', 'true')
  })
  test('Dashboard: neue Mission ohne Neuladen, eigener Anmeldestatus und Kartenmotiv (DB-01, DB-02)', async ({ page }, info) => {
    await reset('trooper', info)
    const { callsign } = who('trooper', info)
    await login(page, 'trooper', info)
    await page.goto('/portal')
    await expect(page.getByTestId('my-signups')).toBeVisible()
    // Mission entsteht, während das Portal offen ist; ein Seitenwechsel im Portal genügt
    const m = await freshMission(info)
    await openNav(page)
    await page.locator('aside').getByRole('link', { name: /^(02\s*)?Missionen$/ }).click()
    await expect(page).toHaveURL(/\/portal\/missionen$/)
    await openNav(page)
    await page.locator('aside').getByRole('link', { name: /^(01\s*)?Dashboard$/ }).click()
    const row = page.getByTestId(`my-signup-${m.id}`)
    await expect(row).toContainText(m.title)
    await expect(row).toContainText('kein Slot')
    await expect(row.getByTestId('status')).toHaveText('OFFEN')
    await expect(page.getByTestId('next-mission-art')).toHaveAttribute('src', /^data:image\/svg\+xml/)

    await row.click()
    await expect(page.getByRole('heading', { name: m.title })).toBeVisible()
    await page.getByTestId('signup-yes').click()
    await expect(page.getByTestId('participants')).toContainText(callsign)
    await page.getByTestId('slot-alpha:0').click()
    await expect(page.getByTestId('slot-alpha:0')).toContainText(callsign)
    await openNav(page)
    await page.locator('aside').getByRole('link', { name: /^(01\s*)?Dashboard$/ }).click()
    await expect(row.getByTestId('status')).toHaveText('JA')
    await expect(row).toContainText('E2E-Schütze')
  })
  test('Dashboard-Zeitachse: Rückblick, Woche und Rückmeldung direkt vom Dashboard, Kommentar bleibt (DB-02)', async ({ page }, info) => {
    const { memberId } = await reset('trooper', info)
    const m = await freshMission(info)
    // In zwei Tagen, damit die Mission im Wochenstreifen steht; frisch veröffentlicht für den Rückblick
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      const start = new Date(Date.now() + 2 * 864e5)
      // Manöver: nur dort fragt „Nein“ nach einem Grund
      await db.update(schema.mission).set({ type: 'drill', startsAt: start, endsAt: new Date(start.getTime() + 3 * 3600_000), publishedAt: new Date() }).where(eq(schema.mission.id, m.id))
    }
    finally {
      await pool.end()
    }
    await login(page, 'trooper', info)
    await page.goto('/portal')
    await expect(page.getByTestId('dash-recap-items')).toBeHidden()
    // Rückblick ist standardmäßig eingeklappt; Klick erst nach dem Hydrieren wirksam
    await expect(async () => {
      if (await page.getByTestId('dash-recap-toggle').getAttribute('aria-expanded') !== 'true') await page.getByTestId('dash-recap-toggle').click()
      await expect(page.getByTestId('dash-recap-toggle')).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 })
    }).toPass()
    await expect(page.getByTestId('dash-recap-items')).toContainText(`Neue Mission: ${m.title}`)
    await page.getByTestId(`ahead-ev-${m.id}`).click()
    const card = page.getByTestId('next-mission')
    await expect(card).toContainText(m.title)
    const row = page.getByTestId(`my-signup-${m.id}`)

    await card.getByTestId('dash-signup-no').click()
    await page.getByTestId('dash-signup-no-form').getByRole('textbox').fill('Spätdienst')
    await page.getByTestId('dash-signup-no-form').getByRole('button', { name: 'Absagen' }).click()
    await expect(row.getByTestId('status')).toHaveText('NEIN')
    await expect(card.getByTestId('dash-signup-no')).toHaveAttribute('aria-pressed', 'true')

    await card.getByTestId('dash-signup-yes').click()
    await expect(row.getByTestId('status')).toHaveText('JA')
    await expect(page.getByTestId(`ahead-ev-${m.id}`)).toContainText('JA')
    // Ohne Kommentar vom Dashboard bleibt der bisherige stehen
    const check = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      const [sg] = await check.db.select({ status: schema.signup.status, comment: schema.signup.comment }).from(schema.signup)
        .where(and(eq(schema.signup.missionId, m.id), eq(schema.signup.memberId, memberId!)))
      expect(sg).toEqual({ status: 'yes', comment: 'Spätdienst' })
    }
    finally {
      await check.pool.end()
    }
  })
  test('Dashboard: Nein bei normaler Mission ohne Grund, Ja mit Pflicht-DLC erst nach Bestätigung', async ({ page }, info) => {
    const { memberId } = await reset('trooper', info)
    const m = await freshMission(info)
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    const signupOf = async () => (await db.select({ status: schema.signup.status }).from(schema.signup)
      .where(and(eq(schema.signup.missionId, m.id), eq(schema.signup.memberId, memberId!))))[0]?.status ?? null
    try {
      const start = new Date(Date.now() + 2 * 864e5)
      await db.update(schema.mission).set({ type: 'main_event', startsAt: start, endsAt: new Date(start.getTime() + 3 * 3600_000) }).where(eq(schema.mission.id, m.id))
      const [dlc] = await db.select({ id: schema.catalogDlc.id }).from(schema.catalogDlc).limit(1)
      await db.insert(schema.missionDlc).values({ missionId: m.id, dlcId: dlc!.id })
      await login(page, 'trooper', info)
      await page.goto('/portal')
      await page.getByTestId(`ahead-ev-${m.id}`).click()
      const card = page.getByTestId('next-mission')
      const row = page.getByTestId(`my-signup-${m.id}`)

      // Normale Mission: „Nein“ sagt direkt ab, ohne Grund-Feld
      await card.getByTestId('dash-signup-no').click()
      await expect(row.getByTestId('status')).toHaveText('NEIN')
      await expect(page.getByTestId('dash-signup-no-form')).toBeHidden()

      // Pflicht-DLC: „Ja“ fragt erst und speichert nichts, auch nicht beim Seitenwechsel
      await card.getByTestId('dash-signup-yes').click()
      await expect(card).toContainText('Besitzt du das?')
      await page.goto('/portal/missionen')
      await page.goto('/portal')
      await page.getByTestId(`ahead-ev-${m.id}`).click()
      await expect(row.getByTestId('status')).toHaveText('NEIN')
      expect(await signupOf()).toBe('no')

      await card.getByTestId('dash-signup-yes').click()
      await card.getByTestId('dash-dlc-yes').click()
      await expect(row.getByTestId('status')).toHaveText('JA')
      expect(await signupOf()).toBe('yes')
    }
    finally {
      await pool.end()
    }
  })
})

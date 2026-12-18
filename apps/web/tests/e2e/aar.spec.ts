import { expect, type Page, test, type TestInfo } from '@playwright/test'
import { and, eq, inArray, schema as s } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { type AarMission, seedAarMission } from './support/aar-seed.ts'
import { hasDb, login, reset, who } from './support/login.ts'
import { openDb } from './support/seed.ts'
import { zeusAssign } from '../../server/lib/mission-actions.ts'

/**
 * Phase 6 im Browser: AAR-Formular, vergangenes Event mit Pflicht-Feedback, Feedback an Personen, Fehlen und
 * Nachbearbeitung, Stunden im Dossier, 06.2 Bereiche. Eigene Personen („Lagezeus“, „Grenadier“, „Feldscher“,
 * „Späher“; Namen kommen in keiner anderen Datei vor) und eigene Missionen „E2E-AAR-…“.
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
const seed = (info: TestInfo, name: string, publish = false): Promise<AarMission> => withDb(db => seedAarMission(db, variantOf(info.project.name), name, { publish }))

async function people(info: TestInfo) {
  const keys = ['marshal', 'grenadier', 'medic', 'scout'] as const
  for (const k of keys) await reset(k, info)
  // Die Akten bleiben beim Zurücksetzen erhalten: Teilnahmen aus früheren Tests würden sonst als zurückgehaltene Stunden
  // („+3 h“) mitzählen, je nachdem, welche Testdateien vorher in derselben Datenbank liefen
  await withDb(async (db) => {
    const ids = (await db.select({ id: s.member.id }).from(s.member).where(inArray(s.member.callsign, keys.map(k => name(k, info))))).map(m => m.id)
    if (ids.length) await db.delete(s.participation).where(inArray(s.participation.memberId, ids))
  })
}
const name = (k: 'marshal' | 'grenadier' | 'medic' | 'scout', info: TestInfo) => who(k, info).callsign

async function pick(page: Page, testId: string, label: string | RegExp) {
  const sel = page.getByTestId(testId)
  const value = await sel.locator('option', { hasText: label }).first().getAttribute('value')
  await sel.selectOption(value!)
}

/** Alle Pflicht-Skalen der mitgelieferten Fragen mit n bewerten (Zeus je Zeus einzeln) */
async function rateAll(page: Page, n: number) {
  for (const k of ['mission', 'team', 'fps', 'atmosphere']) await page.getByTestId(`fb-${k}-${n}`).click()
  // Standardausrüstung verwendet (AAR Schritt 5)
  await page.getByTestId('fb-equipment_std-ja').click()
  const zeus = page.locator(`[data-testid^="fb-zeus-"][data-testid$="-${n}"]`)
  await expect(zeus.first()).toBeVisible()
  for (const b of await zeus.all()) await b.click()
  // Verhalten je Mitglied der eigenen Gruppe (AAR Schritt 4), sofern noch jemand in der Gruppe war
  for (const b of await page.locator(`[data-testid^="fb-conduct-"][data-testid$="-${n}"]`).all()) await b.click()
}

test.describe('AAR, Feedback, Fehlen, Stunden (Phase 6)', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  // Die Tests setzen dieselben Personen zurück: je Variante nacheinander
  test.describe.configure({ mode: 'default' })

  test('AAR schreiben: Kachel, Ergebnis, Anwesenheit, Zeit, Nachslotten, Verlauf, Fehlen, Veröffentlichen (MI-05, AA-04 bis AA-07, AA-19, AA-26, AA-27)', async ({ page }, info) => {
    await people(info)
    const m = await seed(info, 'Formular')
    await login(page, 'marshal', info)
    await page.goto('/portal/missionen')
    await expect(page.getByTestId(`mission-card-${m.id}`).getByTestId('chip-aar-pending')).toBeVisible()
    await page.goto('/portal')
    await expect(page.getByTestId('dash-aar').filter({ hasText: m.title })).toContainText(/Frist .* noch (\d+ h )?\d+ min/)

    await page.goto(`/portal/missionen/${m.id}?tab=aar`)
    const form = page.getByTestId('aar-form')
    await expect(form).toBeVisible()
    await page.getByTestId('aar-result-fulfilled').click()
    await expect(page.getByTestId('aar-result-fulfilled')).toHaveAttribute('aria-pressed', 'true')
    await page.getByTestId('aar-summary').fill('E2E-Bericht: Auftrag erfüllt.')

    // Grenadier kam um 20:00: anteilig 2 h statt 3 h
    const gren = name('grenadier', info)
    await page.getByTestId(`aar-time-${gren}`).click()
    await page.getByTestId(`aar-from-${gren}`).fill('20:00')
    await expect(page.getByText('ANTEILIG').locator('..')).toContainText(gren)
    await expect(page.getByText('ANTEILIG').locator('..')).toContainText('2 h')

    // Feldscher erschien nicht → Fehlen unentschuldigt, auf entschuldigt umstellen
    const med = name('medic', info)
    await page.getByTestId(`aar-toggle-${med}`).click()
    const abs = page.getByTestId(`aar-abs-${med}`)
    await expect(abs).toContainText('Geslottet als')
    await page.getByTestId(`aar-abs-excuse-${med}`).click()
    await expect(page.getByTestId('aar-absences')).toContainText('0 unentschuldigt · 1 entschuldigt')

    // Späher nachslotten in einen neuen Slot in Alpha
    const scout = name('scout', info)
    await pick(page, 'aar-late-member', scout)
    await pick(page, 'aar-late-target', 'Alpha – neuer Slot')
    await pick(page, 'aar-late-role', 'E2E-Schütze')
    await page.getByTestId('aar-late-add').click()
    await expect(page.getByTestId(`aar-row-${scout}`)).toContainText('NACHGESLOTTET')

    // Verlauf
    await page.getByTestId('aar-tl-time').fill('19:45')
    await page.getByTestId('aar-tl-text').fill('E2E-Brücke gesichert')
    await page.getByTestId('aar-tl-add').click()
    await expect(page.getByTestId('aar-timeline')).toContainText('E2E-Brücke gesichert')
    await expect(page.getByTestId('aar-credit')).toHaveText('3 h')

    // Entwurf bleibt beim Neuladen erhalten
    await page.reload()
    await expect(page.getByTestId('aar-summary')).toHaveValue('E2E-Bericht: Auftrag erfüllt.')
    // Zusatzblock Story & Hintergrund für den Feedbackbogen (AAR Schritt 3)
    await page.getByTestId('aar-extra-feedback').click()

    await page.getByTestId('aar-publish').click()
    // Nach dem Veröffentlichen bleibt man im AAR-Reiter, dort steht jetzt der Einsatzbericht
    await expect(page.getByTestId('event-report-stats')).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`/portal/missionen/${m.id}`))
    await expect(page.getByTestId('event-summary')).toContainText('E2E-Bericht: Auftrag erfüllt.')
    await expect(page.getByTestId('event-result')).toHaveText(/Auftrag erfüllt/i)
    await expect(page.getByTestId('event-roster')).toContainText('NEUER SLOT')
    await expect(page.getByTestId(`absence-${med}`)).toContainText('Entschuldigt')
    const [row] = await withDb(db => db.select({ extra: s.aar.extraFeedback }).from(s.aar).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId)).where(eq(s.operation.missionId, m.id)))
    expect(row?.extra).toBe(true)
  })

  test('AAR während der Mission: Anwesenheit eintragen, Zwischenstand auf dem Server, Veröffentlichen erst nach dem Ende (WUN-46)', async ({ page }, info) => {
    await people(info)
    const m = await seed(info, 'Laufend')
    // Läuft seit einer Stunde, Ende in zwei Stunden
    await withDb(db => db.update(s.mission).set({ startsAt: new Date(Date.now() - 36e5), endsAt: new Date(Date.now() + 2 * 36e5), closedAt: null }).where(eq(s.mission.id, m.id)))
    await login(page, 'marshal', info)
    await page.goto(`/portal/missionen/${m.id}?tab=aar`)
    await expect(page.getByTestId('aar-running')).toBeVisible()
    await expect(page.getByTestId('aar-publish')).toBeDisabled()
    await expect(page.getByTestId('aar-publish-later')).toBeVisible()

    // Feldscher fehlt, Grenadier kommt jetzt
    const med = name('medic', info)
    const gren = name('grenadier', info)
    await page.getByTestId(`aar-toggle-${med}`).click()
    await page.getByTestId(`aar-time-${gren}`).click()
    await page.getByTestId(`aar-from-now-${gren}`).click()
    await expect(page.getByTestId(`aar-from-${gren}`)).toHaveValue(/^\d{2}:\d{2}$/)
    await expect(page.getByTestId('aar-save-state')).toContainText('ZWISCHENSTAND', { timeout: 10_000 })

    // Zwischenstand kommt vom Server, nicht aus dem Browser
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await expect(page.getByTestId(`aar-toggle-${med}`)).toHaveText(/Erschienen/)
    await expect(page.getByTestId('aar-save-state')).toContainText(name('marshal', info))

    // Mission beendet: Veröffentlichen frei, Zwischenstand danach gelöscht
    await withDb(db => db.update(s.mission).set({ startsAt: new Date(Date.now() - 3 * 36e5), endsAt: new Date(Date.now() - 6e4), closedAt: new Date(Date.now() - 6e4) }).where(eq(s.mission.id, m.id)))
    await page.reload()
    await expect(page.getByTestId('aar-running')).toHaveCount(0)
    await expect(page.getByTestId(`aar-toggle-${med}`)).toHaveText(/Erschienen/)
    await page.getByTestId('aar-result-fulfilled').click()
    await page.getByTestId('aar-publish').click()
    await expect(page.getByTestId('event-report-stats')).toBeVisible()
    expect(await withDb(db => db.select().from(s.aarDraft).where(eq(s.aarDraft.missionId, m.id)))).toHaveLength(0)
  })

  test('AAR-Entwurf übernimmt spätere Änderungen an der Slotliste', async ({ page }, info) => {
    await people(info)
    const m = await seed(info, 'Entwurf')
    await login(page, 'marshal', info)
    await page.goto(`/portal/missionen/${m.id}?tab=aar`)
    await page.getByTestId('aar-summary').fill('E2E-Entwurf')
    const scout = name('scout', info)
    await expect(page.getByTestId(`aar-row-${scout}`)).toHaveCount(0)
    // Der Zeus teilt nach dem Anlegen des Entwurfs den Späher ein
    await withDb(db => zeusAssign(db, { id: m.ids.marshal!, callsign: '', permissions: ['mission.manage'] }, m.id, 'alpha:2', m.ids.scout!))
    await page.reload()
    await expect(page.getByTestId('aar-summary')).toHaveValue('E2E-Entwurf')
    await expect(page.getByTestId(`aar-row-${scout}`)).toBeVisible()
    await expect(page.getByTestId(`aar-row-${scout}`)).not.toContainText('NACHGESLOTTET')
  })

  test('Abgebrochene Mission im AAR: Grund, Stundenregel „Nur Kern-Infanterie“, Kennzeichnung am Einsatz', async ({ page }, info) => {
    await people(info)
    const m = await seed(info, 'Abbruch')
    await login(page, 'marshal', info)
    await page.goto(`/portal/missionen/${m.id}?tab=aar`)
    await expect(page.getByTestId('aar-form')).toBeVisible()
    await page.getByTestId('aar-aborted').click()
    await expect(page.getByTestId('aar-abort')).toContainText('Bitte wählen, wie die Stunden gutgeschrieben werden.')
    await page.getByTestId('aar-abort-reason').fill('E2E-Serverabsturz')
    await page.getByTestId('aar-abort-none').click()
    await expect(page.getByTestId('aar-credit')).toHaveText('0 h')
    await expect(page.getByTestId('aar-factor')).toHaveCount(0)
    await page.getByTestId('aar-abort-core_inf').click()
    await expect(page.getByTestId('aar-abort-core_inf')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('aar-credit')).toHaveText('3 h')
    await expect(page.getByTestId('aar-abort')).toContainText('Kern-Infanterie')

    await page.getByTestId('aar-publish').click()
    await expect(page.getByTestId('event-aborted')).toBeVisible()
    await expect(page.getByTestId('event-page')).toContainText('E2E-Serverabsturz · Stunden: Nur Kern-Infanterie')
    // Links auf /portal/einsaetze/<id> führen zur Einsatzseite der Mission (Reiter AAR), Navigation bleibt erhalten
    const opId = await withDb(async db => (await db.select({ id: s.operation.id }).from(s.operation).where(eq(s.operation.missionId, m.id)))[0]!.id)
    await page.goto(`/portal/einsaetze/${opId}`)
    await page.waitForURL(u => u.pathname === `/portal/missionen/${m.id}` && u.searchParams.get('tab') === 'aar')
    await expect(page.getByTestId('event-aborted')).toBeVisible()
    await expect(page.getByTestId('tab-brief')).toBeVisible()
    await expect(page.getByTestId('event-page')).toContainText('E2E-Serverabsturz · Stunden: Nur Kern-Infanterie')
  })

  test('Faktor ohne „Alle Missionen verwalten“: AAR braucht Genehmigung, bis dahin Faktor 1 (WUN-47)', async ({ page, browser }, info) => {
    await people(info)
    const m = await seed(info, 'Faktor')
    await login(page, 'marshal', info)
    await page.goto(`/portal/missionen/${m.id}?tab=aar`)
    await expect(page.getByTestId('aar-form')).toBeVisible()
    await expect(page.getByTestId('aar-factor-approval')).toHaveCount(0)
    await page.getByTestId('aar-factor').fill('2')
    await expect(page.getByTestId('aar-factor-approval')).toContainText('braucht ein Faktor ≠ 1 eine Genehmigung')
    await page.getByTestId('aar-publish').click()
    await expect(page.getByTestId('factor-request')).toContainText('Faktor 2 wartet auf Genehmigung')
    await expect(page.getByTestId('factor-approve')).toHaveCount(0)
    const opId = await withDb(async db => (await db.select({ id: s.operation.id }).from(s.operation).where(eq(s.operation.missionId, m.id)))[0]!.id)
    const credit = () => withDb(async db => (await db.select({ h: s.operation.creditHours }).from(s.operation).where(eq(s.operation.id, opId)))[0]!.h)
    expect(await credit()).toBe(3)

    // „Alle Missionen verwalten“ (hier Superuser) sieht den Antrag im Dashboard und genehmigt beim Einsatz
    const chief = await browser.newPage()
    await login(chief, 'chief', info)
    await chief.goto('/portal')
    await expect(chief.getByTestId('dash-factor-requests')).toContainText(m.title)
    await chief.goto(`/portal/einsaetze/${opId}`)
    await chief.getByTestId('factor-approve').click()
    await expect(chief.getByTestId('factor-request-done')).toContainText('Faktor 2 genehmigt')
    expect(await credit()).toBe(6)
    await chief.close()
  })

  test('Vergangenes Event: Feedbackbogen in der Testphase (nichts zurückgehalten), Auswertung, Feedback an Personen, Dossier (FB-01, FB-03, FB-09, AA-23, AA-30, DO-05, DO-06)', async ({ page }, info) => {
    await people(info)
    const m = await seed(info, 'Feedback', true)
    await login(page, 'grenadier', info)
    await page.goto('/portal')
    const banner = page.getByTestId('dash-feedback').filter({ hasText: m.title })
    // Ausfüllpflicht ist standardmäßig aus (Testphase): Einladung ohne Zurückhaltung
    await expect(banner).toContainText('Freiwillig, deine Zeit bekommst du so oder so')
    await banner.getByRole('link', { name: 'Feedback geben' }).click()
    await expect(page.getByTestId('feedback-status')).toContainText('Pflichtangaben')
    await expect(page.getByTestId('feedback-status')).not.toContainText('zurückgehalten')
    await expect(page.getByTestId('event-summary')).toContainText('Brücke gehalten')
    await expect(page.getByTestId('event-result')).toHaveText(/Teilweise erfüllt/i)
    // Keine zurückgehaltenen Stunden in der Besetzung (Späher hat noch kein Feedback)
    await expect(page.getByTestId(`tile-${name('scout', info)}`).getByLabel('Stunden zurückgehalten')).toHaveCount(0)

    await page.getByTestId('fb-submit').click()
    await expect(page.getByRole('alert')).toContainText('Bitte noch ausfüllen')
    await rateAll(page, 4)
    await pick(page, 'fb-best', name('scout', info))
    await page.getByTestId('fb-good').fill('E2E-Gutes Briefing')
    await page.getByTestId('fb-submit').click()
    await expect(page.getByTestId('feedback-done')).toContainText('Feedback abgegeben')
    const results = page.getByTestId('feedback-results')
    await expect(results).toContainText('1 ABGEGEBEN')
    await expect(results).toContainText('anonymisiert')
    // Auswertung eingeklappt; Kommentare erst ab 2 Abgaben (WUN-74)
    await expect(page.getByTestId('feedback-comments-hidden')).toHaveCount(0)
    await page.getByTestId('feedback-results-toggle').click()
    await expect(page.getByTestId('feedback-comments-hidden')).toContainText('sobald 2 Bögen')
    await expect(results).not.toContainText('E2E-Gutes Briefing')
    await expect(page.getByTestId('event-fb-count')).toHaveText('1')

    // Feedback an eine Person aus der Besetzung
    const scout = name('scout', info)
    await page.getByTestId(`pfb-${scout}`).click()
    await page.getByTestId('pfb-text').fill('E2E-Saubere Aufklärung')
    await page.getByTestId('pfb-send').click()
    await expect(page.getByTestId('person-feedback-form')).toHaveCount(0)
    // Dasselbe anonym (WUN-39): der Hinweis sagt, wer den Absender noch sieht
    await page.getByTestId(`pfb-${scout}`).click()
    await page.getByTestId('pfb-text').fill('E2E-Anonymer Hinweis')
    await page.getByTestId('pfb-anonymous').click()
    await expect(page.getByTestId('pfb-visibility')).toContainText('sieht nicht, von wem es kommt')
    await page.getByTestId('pfb-send').click()
    await expect(page.getByTestId('person-feedback-form')).toHaveCount(0)

    // Eigenes Dossier: Einsatz mit Stunden und AAR-Link
    await page.goto('/portal/profil')
    await page.getByTestId('tab-ops').click()
    const row = page.getByRole('row').filter({ hasText: m.title })
    await expect(row).toContainText('3 h')
    await expect(row.getByRole('link', { name: 'AAR', exact: true })).toHaveAttribute('href', `/portal/einsaetze/${m.operationId}`)

    // Späher sieht das Feedback in seinem Dossier
    await page.context().clearCookies()
    await login(page, 'scout', info)
    await page.goto('/portal/profil')
    await expect(page.getByTestId('dossier-held')).toHaveCount(0)
    await page.getByTestId('tab-fb').click()
    const named = page.getByTestId('dossier-fb-row').filter({ hasText: 'E2E-Saubere Aufklärung' })
    await expect(named).toContainText(name('grenadier', info))
    const anon = page.getByTestId('dossier-fb-row').filter({ hasText: 'E2E-Anonymer Hinweis' })
    await expect(anon.getByTestId('dossier-fb-anonymous')).toHaveText('Anonym')
    await expect(anon).not.toContainText(name('grenadier', info))
    // AAR Schritt 6: anonyme Bewertungen aus Feedbackbögen, hier die Wahl zum besten Spieler
    const track = page.getByTestId('dossier-aar-tracking')
    await expect(track.getByTestId('track-player')).toBeVisible()
    await expect(track.getByTestId('track-vote-best')).toContainText(/\d+×/)
    await expect(track).not.toContainText(name('grenadier', info))

    // 02.2 Statistik für alle: Missionsdauer und Verlauf der Missionsnote, ohne vertrauliche Führungsfragen
    await page.goto('/portal/statistik?art=main_event&zeitraum=all')
    const open = page.getByTestId('mission-stats')
    await expect(open.getByTestId('stats-duration-avg')).toContainText(/\d h/)
    await expect(open.getByTestId('stats-duration-chart').getByTestId('duration-bar').first()).toBeVisible()
    await expect(open.getByTestId('stats-q-mission')).toContainText('Mission insgesamt')
    await expect(open).toContainText('sieht nur, wer „Feedback mit Namen einsehen“ hat')

    // Führung (Feedback mit Namen einsehen) über die alte Adresse im Adminpanel: Weiterleitung, Filter bleiben
    await page.context().clearCookies()
    await login(page, 'marshal', info)
    await page.goto('/portal/admin/aar-statistik?art=main_event&zeitraum=all')
    await expect(page).toHaveURL(/\/portal\/statistik\?.*zeitraum=all/)
    const stats = page.getByTestId('mission-stats')
    await expect(stats.getByTestId('stats-type-main_event')).toHaveAttribute('aria-pressed', 'true')
    await expect(stats.getByTestId('stats-q-mission')).toContainText('Mission insgesamt')
    await expect(stats.getByTestId('stats-chart-mission').locator('circle').first()).toBeVisible()
    await expect(stats.getByTestId('stats-event-row').first()).toBeVisible()
    await expect(stats).not.toContainText('sieht nur, wer')
  })

  test('Fehlen „doch teilgenommen“ und Nachbearbeitung mit Änderungsprotokoll (AA-24, AA-28)', async ({ page }, info) => {
    await people(info)
    const m = await seed(info, 'Nachbearbeitung', true)
    await login(page, 'marshal', info)
    await page.goto(`/portal/einsaetze/${m.operationId}`)
    const med = name('medic', info)
    await expect(page.getByTestId(`absence-${med}`)).toContainText('Unentschuldigt')
    await page.getByTestId(`absence-edit-${med}`).click()
    await page.getByTestId(`absence-attended-${med}`).click()
    await expect(page.getByTestId('event-absences')).toContainText('Kein Fehlen erfasst.')
    await expect(page.getByTestId('event-edits')).toContainText('doch teilgenommen')

    await page.getByTestId('event-edit-open').click()
    await page.getByTestId('event-edit-factor').fill('2')
    await expect(page.getByTestId('event-edit-credit')).toHaveText('6 h')
    await page.getByTestId(`edit-remove-${name('scout', info)}`).click()
    await page.getByTestId(`edit-absent-${name('scout', info)}`).selectOption('unexcused')
    await page.getByTestId('event-edit-save').click()
    await expect(page.getByTestId('event-edit')).toHaveCount(0)
    await expect(page.getByTestId('event-edits')).toContainText('Gutschrift 3 h → 6 h pro Teilnehmer')
    await expect(page.getByTestId('event-edits')).toContainText(`− ${name('scout', info)} (fehlte: Unentschuldigt)`)
    await expect(page.getByTestId(`absence-${name('scout', info)}`)).toContainText('Unentschuldigt')
  })

  test('Nachbearbeitung: Nachslotten in einen Slot der Besetzung und neuer Slot in einer Gruppe', async ({ page }, info) => {
    await people(info)
    const m = await seed(info, 'Nachslotten', true)
    await login(page, 'marshal', info)
    await page.goto(`/portal/einsaetze/${m.operationId}`)
    const gren = name('grenadier', info)
    const med = name('medic', info)
    await page.getByTestId('event-edit-open').click()
    // Grenadier wechselt in einen neuen Slot der Gruppe Alpha, sein bisheriger Slot wird frei
    await page.getByTestId(`edit-slot-${gren}`).selectOption({ label: 'Alpha – + neuer Slot' })
    await page.getByLabel(`Rolle von ${gren}`).selectOption({ label: 'E2E-Schütze' })
    await page.getByTestId('edit-add-member').selectOption({ label: med })
    await expect(page.getByTestId('edit-add-slot').locator('option', { hasText: `statt ${med} (fehlte)` })).toHaveCount(1)
    await page.getByTestId('edit-add-slot').selectOption({ label: 'Alpha – E2E-Schütze · frei' })
    await expect(page.getByTestId('edit-add-role')).toHaveCount(0)
    await page.getByTestId('edit-add').click()
    await expect(page.getByTestId(`edit-slot-${med}`)).toHaveValue(/^s:/)
    await page.getByTestId('event-edit-save').click()
    await expect(page.getByTestId('event-edit')).toHaveCount(0)
    await expect(page.getByTestId('event-edits')).toContainText(`${gren} → Alpha – E2E-Schütze (neuer Slot)`)
    await expect(page.getByTestId('event-edits')).toContainText(`${med} → Alpha – E2E-Schütze`)
    await expect(page.getByTestId(`tile-${med}`).first()).toBeVisible()
  })

  test('Dossier: Stundennachweis je Bereich, besondere Gutschrift, Stichtag nur mit Recht (DO-08, DO-18, ZR-12, RE-23)', async ({ page }, info) => {
    await people(info)
    const m = await seed(info, 'Stunden', true)
    const id = await withDb(async db => (await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, name('grenadier', info))))[0]!.id)
    // Feedback abgeben, damit die Zeit zählt
    await login(page, 'grenadier', info)
    await page.goto(`/portal/einsaetze/${m.operationId}`)
    // Bogen ist standardmäßig eingeklappt
    await expect(page.getByTestId('fb-submit')).toHaveCount(0)
    await page.getByTestId('feedback-open').click()
    await rateAll(page, 5)
    await page.getByTestId('fb-submit').click()
    await expect(page.getByTestId('feedback-done')).toBeVisible()
    // Ohne „Stunden korrigieren & Stichtag setzen“ keine Buchung (RE-23)
    const denied = await page.request.post(`/api/members/${id}/hours`, { data: { op: 'promotionDate', day: '2026-03-01' } })
    expect(denied.status()).toBe(403)

    await page.context().clearCookies()
    await login(page, 'marshal', info)
    await page.goto(`/portal/mitglieder/${id}`)
    await page.getByTestId('tab-qual').click()
    const area = page.getByTestId('hours-by-area').getByTestId('area-E2E')
    await expect(page.getByTestId('area-E2E-op')).toHaveText('3 h')
    await area.click()
    await expect(page.getByTestId('hours-by-area')).toContainText('E2E-Schütze')

    await page.getByTestId('tab-adm').click()
    await pick(page, 'hours-area', 'E2E-Bereich')
    await page.getByTestId('hours-value').fill('+1,5')
    await page.getByTestId('hours-reason').fill('E2E-Nachtrag Zeus-Unterstützung')
    await page.getByTestId('hours-book').click()
    await expect(page.getByTestId('admin-hours')).toContainText('E2E-Nachtrag Zeus-Unterstützung')
    await page.getByTestId('tab-qual').click()
    await expect(page.getByTestId('area-E2E-op')).toHaveText('4,5 h')

    await page.getByTestId('tab-adm').click()
    await page.getByTestId('lp-date').fill('2026-03-01')
    await page.getByTestId('lp-set').click()
    await expect(page.getByTestId('admin-hours')).toContainText('aktuell 01.03.2026')
  })

  test('06.2 Bereiche & Stundenverteilung: Ausbilder-Faktor, Bereich anlegen und löschen (AD-11)', async ({ page }, info) => {
    await people(info)
    const code = `EP${variantOf(info.project.name)}`
    await withDb(db => db.delete(s.area).where(eq(s.area.code, code)))
    await login(page, 'marshal', info)
    await page.goto('/portal/admin/rollen?tab=bereiche')
    const ed = page.getByTestId('area-editor')
    await expect(ed).toContainText('AUSBILDUNGSZEIT FÜR AUSBILDER')
    await expect(page.getByTestId('trainer-factor')).toHaveValue(/\d/)
    await expect(page.getByTestId('area-ed-E2E')).toContainText('Rolle')
    await page.getByTestId('area-new-code').fill(code)
    await page.getByTestId('area-new-name').fill(`E2E-Pioniere ${code}`)
    await page.getByTestId('area-add').click()
    await page.getByTestId('areas-save').click()
    await expect(page.getByTestId(`area-ed-${code}`)).toContainText('ungenutzt')
    await page.getByTestId(`area-ed-${code}`).getByRole('button', { name: `${code} löschen` }).click()
    await page.getByTestId('areas-save').click()
    await expect(page.getByTestId(`area-ed-${code}`)).toHaveCount(0)
    await expect(page.getByTestId('area-ed-E2E')).toBeVisible()
  })

  test('Führungsbewertung: Führungsebene der Rolle, Karte je Führer, Gruppen-Tabelle (AAR Schritt 4)', async ({ page }, info) => {
    await people(info)
    const v = variantOf(info.project.name)
    const m = await seed(info, 'Fuehrung', true)
    const roleName = `E2E-Gruppenführer ${v}`
    // Späher führt im AAR die Gruppe Alpha; die Rolle hat zunächst keine Führungsebene
    const roleId = await withDb(async (db) => {
      const [area] = await db.select({ id: s.role.areaId }).from(s.role).where(eq(s.role.slug, 'e2e-schuetze'))
      await db.delete(s.role).where(eq(s.role.slug, `e2e-grpfhr-${v}`))
      const [r] = await db.insert(s.role).values({ name: roleName, slug: `e2e-grpfhr-${v}`, areaId: area!.id })
      const [aar] = await db.select({ id: s.aar.id }).from(s.aar).where(eq(s.aar.operationId, m.operationId!))
      await db.update(s.aarSlot).set({ roleId: r.insertId, roleName }).where(and(eq(s.aarSlot.aarId, aar!.id), eq(s.aarSlot.memberId, m.ids.scout!)))
      return r.insertId
    })
    try {
      await login(page, 'marshal', info)
      await page.goto('/portal/admin/rollen')
      await page.getByLabel(`Führungsebene ${roleName}`).selectOption('group')
      await expect.poll(() => withDb(async db => (await db.select({ l: s.role.leadLevel }).from(s.role).where(eq(s.role.id, roleId)))[0]?.l)).toBe('group')

      await page.context().clearCookies()
      await login(page, 'grenadier', info)
      await page.goto(`/portal/missionen/${m.id}?tab=aar&feedback=1`)
      const scout = m.ids.scout!
      const card = page.getByTestId('fb-people-lead').getByTestId(`fb-person-${scout}`)
      await expect(card).toContainText(`Dein Gruppenführer · ${roleName}`)
      await expect(page.getByTestId('fb-matrix-players').getByTestId(`fb-row-${scout}`)).toContainText(name('scout', info))
      await rateAll(page, 4)
      await page.getByTestId('fb-submit').click()
      await expect(page.getByTestId('feedback-form').getByRole('alert')).toContainText(`Führung · ${name('scout', info)}`)
      for (const b of await card.locator('[data-testid$="-5"]').all()) await b.click()
      await page.getByTestId('fb-lead_good').fill('E2E-Klare Ansagen')
      await page.getByTestId('fb-lead_bad').fill('E2E-Funk etwas hektisch')
      await page.getByTestId(`fb-conduct_note-${scout}`).fill('E2E-Vorbildlich')
      await page.getByTestId('fb-submit').click()
      await expect(page.getByTestId('feedback-done')).toContainText('Feedback abgegeben')
      // Vertraulich: ohne Recht keine Führungsnoten in der Auswertung
      await page.getByTestId('feedback-results-toggle').click()
      await expect(page.getByTestId('feedback-results')).toContainText('Ø Mission')
      await expect(page.getByTestId('feedback-results')).not.toContainText('Wusstest du jederzeit')
    }
    finally {
      await withDb(db => db.delete(s.role).where(eq(s.role.id, roleId)))
    }
  })
})

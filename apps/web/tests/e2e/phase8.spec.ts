import { expect, test } from '@playwright/test'
import { and, eq, inArray, like, schema as s, type Database } from '@eudef/db'
import { callsignOf, variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Phase 8: Dashboard-Aufgaben (DB-03, DB-04, DB-07 bis DB-09, DB-11, DB-13, DB-14, DB-16) und Datenschutz auf der
 * Kontoseite und in 06 Rechte (DS-03 bis DS-05, AD-03). Eigene Personen („Spieß“, „Rekrut“, „Bewerber“, „Datenwart“,
 * „Abgänger“). Missionen heißen „E2E-P8-… {variant}“.
 */

const url = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!

async function withDb<T>(fn: (db: Database) => Promise<T>): Promise<T> {
  const { db, pool } = openDb(url())
  try {
    return await fn(db)
  }
  finally {
    await pool.end()
  }
}
const insertId = async (q: Promise<[{ insertId: number }, unknown]>) => (await q)[0].insertId

test.describe('Phase 8: Dashboard und Datenschutz', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Dashboard: Genehmigungen, eigene Missionen, Manöver-Abmeldungen, Anwärter, Statistik, letzter Einsatz (DB-03, DB-04, DB-07 bis DB-09, DB-11, DB-14, DB-16)', async ({ page }, info) => {
    const v = variantOf(info.project.name)
    const duty = await reset('duty', info)
    const cadet = await reset('cadet', info)
    const recruit = await reset('recruit', info)
    const t = (x: string) => `E2E-P8-${x} ${v}`
    const ids = await withDb(async (db) => {
      await db.delete(s.mission).where(like(s.mission.title, `E2E-P8-% ${v}`))
      await db.delete(s.operation).where(like(s.operation.title, `E2E-P8-% ${v}`))
      const at = (d: number) => new Date(Date.now() + d * 864e5)
      const pending = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'pending_approval', title: t('Wartet'), startsAt: at(60), endsAt: at(60.1), createdById: cadet.memberId, changedById: cadet.memberId }))
      const rejected = await insertId(db.insert(s.mission).values({ type: 'main_event', status: 'rejected', title: t('Zurück'), startsAt: at(61), endsAt: at(61.1), createdById: cadet.memberId }))
      await db.insert(s.missionRejection).values({ missionId: rejected, reason: 'Zu wenig Sanitäter', rejectedById: duty.memberId })
      // Manöver von gestern: die Abmeldungen lassen sich auch nach dem Manöver noch entscheiden
      const drill = await insertId(db.insert(s.mission).values({ type: 'drill', status: 'published', title: t('Manöver'), startsAt: at(-1), endsAt: at(-0.9), closedAt: at(-0.9), createdById: duty.memberId, publishedAt: at(-3) }))
      await db.insert(s.signup).values([{ missionId: drill, memberId: cadet.memberId!, status: 'no', comment: 'Schicht' }, { missionId: drill, memberId: recruit.memberId!, status: 'no', comment: 'Keine Lust' }])
      await db.insert(s.drillAbsenceRequest).values([
        { missionId: drill, memberId: cadet.memberId!, reason: 'Schicht', requestedById: cadet.memberId },
        { missionId: drill, memberId: recruit.memberId!, reason: 'Keine Lust', requestedById: recruit.memberId },
      ])
      // Bewerber ist Anwärter (DB-11)
      const [cand] = await db.select({ id: s.career.id }).from(s.career).where(eq(s.career.name, 'Anwärter'))
      const career = cand?.id ?? await insertId(db.insert(s.career).values({ name: 'Anwärter', sort: 0 }))
      await db.update(s.member).set({ careerId: career, joinedOn: '2026-11-01' }).where(eq(s.member.id, recruit.memberId!))
      await db.insert(s.operation).values({ type: 'main_event', title: t('Einsatz'), date: new Date().toISOString().slice(0, 10), mapName: 'E2E-Insel', creditHours: 2 })
      return { pending, rejected, drill }
    })

    await login(page, 'duty', info)
    await page.goto('/portal')
    const appr = page.getByTestId('dash-approvals')
    await expect(appr).toContainText(t('Wartet'))
    await expect(appr.locator('li', { hasText: t('Wartet') })).toContainText(`von ${cadet.callsign} erstellt`)
    await expect(appr).not.toContainText(t('Zurück'))
    // Anwärter-Liste ist standardmäßig eingeklappt und lässt sich aufklappen
    const candToggle = page.getByTestId('dash-candidates-toggle')
    await expect(candToggle).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByTestId('dash-candidates').getByRole('link', { name: recruit.callsign })).toBeHidden()
    await candToggle.click()
    await expect(candToggle).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByTestId('dash-candidates').getByRole('link', { name: recruit.callsign })).toBeVisible()
    // Rückblick ist standardmäßig eingeklappt; Klick erst nach dem Hydrieren wirksam
    await expect(async () => {
      if (await page.getByTestId('dash-recap-toggle').getAttribute('aria-expanded') !== 'true') await page.getByTestId('dash-recap-toggle').click()
      await expect(page.getByTestId('dash-recap-toggle')).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 })
    }).toPass()
    await expect(page.getByTestId('dash-stats')).toContainText(/\d+ inaktiv/)
    await expect(page.getByTestId('dash-last-aar')).toContainText('LETZTER EINSATZ · AFTER ACTION REPORT')
    await expect(page.getByTestId('dash-last-aar').getByRole('link', { name: 'AAR öffnen' })).toHaveAttribute('href', /\/portal\/einsaetze\/\d+$/)

    // Manöver-Abmeldungen: bestätigen und mit Pflicht-Begründung ablehnen (DB-16)
    const off = page.getByTestId('dash-drill-absences')
    const cadetRow = off.locator('li', { hasText: cadet.callsign })
    await expect(cadetRow).toContainText('„Schicht“')
    await expect(cadetRow).toContainText(t('Manöver'))
    await expect(cadetRow).toContainText('selbst abgemeldet am')
    await cadetRow.getByTestId('drill-confirm').click()
    await expect(off.locator('li', { hasText: cadet.callsign })).toHaveCount(0)
    const recRow = off.locator('li', { hasText: recruit.callsign })
    await recRow.getByTestId('drill-reject').click()
    await recRow.getByTestId('drill-reject-go').click()
    await expect(recRow.getByRole('alert')).toHaveText('Bitte eine Begründung angeben.')
    await recRow.getByTestId('drill-reject-reason').fill('Keine Begründung im Sinne der Dienstordnung')
    await recRow.getByTestId('drill-reject-go').click()
    // Andere Tests können eigene offene Abmeldungen haben: nur die beiden eigenen müssen weg sein
    await expect(page.getByTestId('dash-drill-absences').locator('li', { hasText: recruit.callsign })).toHaveCount(0)
    const decided = await withDb(db => db.select({ memberId: s.drillAbsenceRequest.memberId, status: s.drillAbsenceRequest.status, why: s.drillAbsenceRequest.decisionReason })
      .from(s.drillAbsenceRequest).where(eq(s.drillAbsenceRequest.missionId, ids.drill)))
    expect(decided.find(d => d.memberId === cadet.memberId)?.status).toBe('approved')
    expect(decided.find(d => d.memberId === recruit.memberId)).toMatchObject({ status: 'rejected', why: 'Keine Begründung im Sinne der Dienstordnung' })
    const signup = await withDb(db => db.select({ status: s.signup.status }).from(s.signup).where(and(eq(s.signup.missionId, ids.drill), eq(s.signup.memberId, recruit.memberId!))))
    expect(signup[0]?.status).toBe('no')

    await appr.getByRole('link', { name: 'Prüfen' }).first().click()
    await expect(page).toHaveURL(/\/portal\/missionen\/\d+/)

    // Ersteller: wartende und zurückgegebene Missionen, keine Verwaltungs-Karten (DB-07, DB-14)
    await page.context().clearCookies()
    await login(page, 'cadet', info)
    await page.goto('/portal')
    await expect(page.getByTestId('dash-waiting')).toContainText(t('Wartet'))
    const ret = page.getByTestId('dash-returned')
    await expect(ret).toContainText(t('Zurück'))
    await expect(ret).toContainText(`„Zu wenig Sanitäter“ – ${duty.callsign}`)
    await expect(ret.getByRole('link', { name: 'Überarbeiten' })).toHaveAttribute('href', `/portal/missionen/neu?von=${ids.rejected}`)
    for (const id of ['dash-approvals', 'dash-drill-absences', 'dash-deletions', 'dash-candidates']) await expect(page.getByTestId(id)).toHaveCount(0)

    await withDb(async (db) => {
      await db.delete(s.mission).where(inArray(s.mission.id, [ids.pending, ids.rejected, ids.drill]))
      await db.delete(s.operation).where(like(s.operation.title, `E2E-P8-% ${v}`))
    })
  })

  test('Datenschutz: Bericht, Löschauftrag, Löschung durch Superuser mit Fundstellen und Protokoll (DS-03 bis DS-05, AD-03, DB-13)', async ({ page }, info) => {
    const v = variantOf(info.project.name)
    const warden = await reset('warden', info)
    const leaver = await reset('leaver', info)
    await withDb(db => db.insert(s.note).values({ memberId: warden.memberId!, byId: warden.memberId, text: `Vertretung durch ${leaver.callsign} im Januar.` }))

    await login(page, 'leaver', info)
    await page.goto('/portal/konto')
    await page.getByTestId('report-make').click()
    const report = page.getByTestId('privacy-report')
    await expect(report).toContainText('Konto & Anmeldung')
    await expect(report).toContainText('Datenschutz-Aufträge')
    await expect(report).toContainText(leaver.callsign)
    const dl = page.waitForEvent('download')
    await page.getByTestId('report-download').click()
    // Umlaute im Dateinamen umschrieben (Chromium verwirft sonst den Namen)
    expect((await dl).suggestedFilename()).toBe(`DSGVO-Auskunft_E2E-Abgaenger-${v}.json`)

    // Beauftragen mit Rückfrage, zurückziehen, erneut beauftragen (DS-04)
    await page.getByTestId('deletion-ask').click()
    await page.getByTestId('deletion-confirm').click()
    await expect(page.getByTestId('deletion-open')).toContainText(/Löschung beauftragt am .* gesetzliche Frist bis \d{2}\.\d{2}\.\d{4}/)
    await page.getByTestId('deletion-withdraw').click()
    await expect(page.getByTestId('deletion-ask')).toBeVisible()
    await page.getByTestId('deletion-ask').click()
    await page.getByTestId('deletion-confirm').click()
    await expect(page.getByTestId('deletion-open')).toBeVisible()

    // Superuser: Dashboard-Karte, 06 Rechte mit Bericht, Fundstellen und Löschung (DB-13, AD-03, DS-05)
    await page.context().clearCookies()
    await login(page, 'warden', info)
    await page.goto('/portal')
    await expect(page.getByTestId('dash-deletions')).toContainText('offen – bitte innerhalb eines Monats prüfen und durchführen.')
    await page.getByTestId('dash-deletions').getByRole('link', { name: 'Zum Adminpanel' }).click()
    await expect(page).toHaveURL(/\/portal\/admin\/rechte/)
    const box = page.getByTestId('dsgvo-requests')
    const row = box.locator('[data-testid^="dsgvo-request-"]', { hasText: leaver.callsign })
    await expect(row).toContainText(/Frist bis \d{2}\.\d{2}\.\d{4}/)
    await row.getByRole('button', { name: 'Bericht ansehen' }).click()
    await expect(row.getByTestId('privacy-report')).toContainText('Stammdaten')
    await row.getByRole('button', { name: 'Bericht schließen' }).click()
    await row.getByTestId('dsgvo-execute').click()
    await expect(row.getByTestId('dsgvo-mentions')).toContainText('Interne Notizen')
    await expect(row.getByTestId('dsgvo-mentions')).toContainText(`Vertretung durch ${leaver.callsign}`)
    await row.getByTestId('dsgvo-confirm').click()
    await expect(box.locator('[data-testid^="dsgvo-request-"]', { hasText: leaver.callsign })).toHaveCount(0)
    await expect(page.getByTestId('dsgvo-log')).toContainText(/Gelöschtes Mitglied #\d+ \(beauftragt \d{2}\.\d{2}\.\d{4}\) · durch E2E-Datenwart-\d · 1 Freitext-Stelle ersetzt/)
    await expect(page.getByTestId('dsgvo-log')).not.toContainText(leaver.callsign)

    const after = await withDb(async db => ({
      member: await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, callsignOf('leaver', v))),
      note: await db.select({ text: s.note.text }).from(s.note).where(eq(s.note.memberId, warden.memberId!)),
    }))
    expect(after.member).toEqual([])
    expect(after.note[0]?.text).toMatch(/^Vertretung durch Gelöschtes Mitglied #\d+ im Januar\.$/)
  })

  // Beide Briefing-Tests nutzen dieselben Personen: nacheinander, damit sich das Zurücksetzen nicht überschneidet
  test.describe('Briefing', () => {
    test.describe.configure({ mode: 'serial' })

    test('Briefing-Anlage: Lagekarte hochladen, alle sehen sie, nur die Missionsleitung ändert (ME-33)', async ({ page }, info) => {
      const v = variantOf(info.project.name)
      const duty = await reset('duty', info)
      await reset('cadet', info)
      const title = `E2E-P8-Briefing ${v}`
      const id = await withDb(async (db) => {
        await db.delete(s.mission).where(eq(s.mission.title, title))
        const at = (d: number) => new Date(Date.now() + d * 864e5)
        return insertId(db.insert(s.mission).values({ type: 'main_event', status: 'published', title, startsAt: at(90), endsAt: at(90.1), createdById: duty.memberId, builderId: duty.memberId, publishedAt: new Date() }))
      })
      const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

      await login(page, 'duty', info)
      await page.goto(`/portal/missionen/${id}?tab=brief`)
      const box = page.getByTestId('briefing-attachments')
      await box.getByRole('textbox', { name: 'Titel der Anlage' }).fill('Lagekarte Nord')
      await box.getByTestId('attachment-file').setInputFiles({ name: 'karte.png', mimeType: 'image/png', buffer: PNG })
      const fig = box.getByTestId('briefing-attachment')
      await expect(fig).toContainText('Lagekarte Nord')
      await expect(fig.getByRole('img', { name: 'Lagekarte Nord' })).toHaveJSProperty('naturalWidth', 1)

      await page.context().clearCookies()
      await login(page, 'cadet', info)
      await page.goto(`/portal/missionen/${id}?tab=brief`)
      await expect(page.getByTestId('briefing-attachment').getByRole('img', { name: 'Lagekarte Nord' })).toBeVisible()
      await expect(page.getByTestId('briefing-attachments').getByRole('button', { name: /(Bild|Datei) hochladen|Entfernen/ })).toHaveCount(0)

      await withDb(db => db.delete(s.mission).where(eq(s.mission.id, id)))
    })

    test('Further Reading: Links nur auf erlaubte Seiten, PDF als Anlage (WUN-60)', async ({ page }, info) => {
      const v = variantOf(info.project.name)
      const duty = await reset('duty', info)
      await reset('cadet', info)
      const title = `E2E-P8-Reading ${v}`
      const id = await withDb(async (db) => {
        await db.delete(s.mission).where(eq(s.mission.title, title))
        // Schalter briefing.reading für alle (bleibt stehen: der Handy-Lauf läuft parallel)
        await db.insert(s.featureFlag).values({ key: 'briefing.reading', stage: 'all', changedAt: new Date() }).onDuplicateKeyUpdate({ set: { stage: 'all' } })
        const at = (d: number) => new Date(Date.now() + d * 864e5)
        return insertId(db.insert(s.mission).values({ type: 'main_event', status: 'published', title, startsAt: at(91), endsAt: at(91.1), createdById: duty.memberId, builderId: duty.memberId, publishedAt: new Date() }))
      })
      // der Server merkt sich die Schalter 5 s
      await page.waitForTimeout(5_500)

      await login(page, 'duty', info)
      await page.goto(`/portal/missionen/${id}?tab=brief`)
      await page.getByTestId('briefing-edit').click()
      const reading = page.getByTestId('briefing-reading')
      await reading.getByTestId('reading-add').click()
      await reading.getByTestId('reading-title').fill('Hintergrund')
      await reading.getByTestId('reading-url').fill('https://example.org/datei.pdf')
      await expect(reading.getByRole('alert')).toContainText('cloud.eudef.eu')
      await page.getByTestId('briefing-save').click()
      await expect(page.getByText(/^Further Reading, Link 1: /)).toBeVisible()
      await reading.getByTestId('reading-url').fill('https://docs.google.com/document/d/probe')
      await expect(reading.getByRole('alert')).toHaveCount(0)
      await page.getByTestId('briefing-save').click()
      const link = page.getByTestId('reading-link')
      await expect(link).toHaveText(/Hintergrund/)
      await expect(link).toHaveAttribute('href', 'https://docs.google.com/document/d/probe')
      await expect(link).toHaveAttribute('target', '_blank')

      // PDF als Anlage: Zeile mit Typ, kein Bild
      const box = page.getByTestId('briefing-attachments')
      await box.getByTestId('attachment-file').setInputFiles({ name: 'Lage Süd.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% Probe\n') })
      const doc = box.getByTestId('briefing-doc')
      await expect(doc).toContainText('Lage Süd')
      await expect(doc).toContainText('PDF')
      const res = await page.request.get((await doc.getByRole('link').getAttribute('href'))!)
      expect(res.headers()['content-type']).toBe('application/pdf')
      expect(res.headers()['content-disposition']).toContain('Lage%20S%C3%BCd.pdf')

      // Mitglied sieht Link und Datei
      await page.context().clearCookies()
      await login(page, 'cadet', info)
      await page.goto(`/portal/missionen/${id}?tab=brief`)
      await expect(page.getByTestId('reading-link')).toHaveText(/Hintergrund/)
      await expect(page.getByTestId('briefing-doc')).toContainText('Lage Süd')

      await withDb(db => db.delete(s.mission).where(eq(s.mission.id, id)))
    })
  })
})

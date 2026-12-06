import { expect, test } from '@playwright/test'
import { eq, schema as s } from '@eudef/db'
import { WEEKDAYS } from '@eudef/domain'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Gesprächstermine für Anwärter: Prüfer trägt Anwesenheit im Profil ein, ein nicht freigeschalteter Nutzer fragt
 * Wunschtermine an, der Prüfer bestätigt einen, der Anwärter sagt ab. Eigene Personen „Prüfer“ und „Prüfling“.
 */

const url = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!

/** Wochentag (Berlin) in drei Tagen: liegt sicher hinter dem Vorlauf von 12 Stunden */
function weekdayIn(days: number): string {
  const name = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'long' }).format(new Date(Date.now() + days * 864e5))
  return WEEKDAYS.find(w => w.name === name)!.name
}

test.describe('Gesprächstermine für Anwärter', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Anwesenheit eintragen, Wunschtermine anfragen, bestätigen und absagen', async ({ browser }, info) => {
    const examiner = await reset('examiner', info)
    const applicant = await reset('applicant', info)
    const day = weekdayIn(3)

    // Prüfer: Anwesenheit im eigenen Profil
    const ex = await browser.newPage()
    await login(ex, 'examiner', info)
    await ex.goto('/portal/profil?tab=anw')
    const tab = ex.getByTestId('interviews')
    await expect(tab).toContainText('Keine offenen Anfragen')
    await tab.getByRole('button', { name: '+ Zeitfenster' }).click()
    const row = tab.getByTestId('availability-row').first()
    await row.getByLabel('Tag').selectOption({ label: day })
    await row.getByLabel('Von').fill('10:00')
    await row.getByLabel('Bis').fill('11:00')
    await tab.getByRole('button', { name: 'Anwesenheit speichern' }).click()
    await expect(ex.getByText('Anwesenheit gespeichert.').first()).toBeVisible()

    // Anwärter: neu, Profil anlegen, zwei Wunschtermine
    const ap = await browser.newPage()
    await login(ap, 'applicant', info)
    await ap.getByRole('button', { name: /Ich bin neu – Profil anlegen/ }).click()
    await expect(ap).toHaveURL(/\/portal\/freischaltung$/)
    const card = ap.getByTestId('interview-card')
    await expect(card).toContainText('KENNENLERNEN & TECHCHECK')
    const group = card.getByRole('group', { name: new RegExp(day) }).first()
    await group.getByRole('button', { name: '10:00' }).click()
    await group.getByRole('button', { name: '10:30' }).click()
    await card.getByRole('textbox').fill('Headset vorhanden')
    await card.getByRole('button', { name: '2 Wunschtermine anfragen' }).click()
    await expect(card).toContainText('Deine Anfrage ist bei uns')
    await expect(card.getByText('Angefragt')).toBeVisible()
    await expect(ap.getByText('Wunschtermine angefragt, ein Prüfer meldet sich.')).toBeVisible()

    const { db, pool } = openDb(url())
    let requestId: number
    try {
      const [r] = await db.select({ id: s.interviewRequest.id }).from(s.interviewRequest).where(eq(s.interviewRequest.discordId, applicant.discordId))
      requestId = r!.id
    }
    finally {
      await pool.end()
    }

    // Prüfer: Dashboard-Hinweis, dann 10:30 bestätigen
    await ex.goto('/portal')
    await expect(ex.getByTestId('dash-interviews')).toContainText(/Terminanfrage/)
    await ex.getByTestId('dash-interviews').getByRole('link', { name: 'Zur Anwesenheit' }).click()
    const req = ex.getByTestId(`interview-open-${requestId}`)
    await expect(req).toContainText('„Headset vorhanden“')
    await req.getByRole('button', { name: /10:30 Uhr/ }).click()
    await req.getByRole('button', { name: 'Termin bestätigen' }).click()
    await expect(ex.getByTestId(`interview-scheduled-${requestId}`)).toContainText('Prüfer: du')

    // Anwärter sieht den Termin und sagt ab
    await ap.reload()
    await expect(card).toContainText('Dein Termin:')
    await expect(card).toContainText(examiner.callsign)
    await expect(card).toContainText('10:30 Uhr')
    await card.getByRole('button', { name: 'Termin absagen …' }).click()
    await card.getByTestId('interview-cancel').click()
    await expect(card.getByRole('button', { name: '10:00' }).first()).toBeVisible()

    await ex.reload()
    await expect(ex.getByTestId(`interview-scheduled-${requestId}`)).toHaveCount(0)
    await expect(ex.getByTestId('interviews')).toContainText('abgesagt von Anwärter')
  })
})

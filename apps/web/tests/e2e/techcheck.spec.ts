import { expect, test } from '@playwright/test'
import { eq, like, schema as s } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb, removeMembers } from './support/seed.ts'

/**
 * Techcheck: vom bestätigten Gesprächstermin eine Akte anlegen, Techcheck erfassen, als interne Notiz speichern,
 * Aufnahme-Punkt „Techcheck“ wird abgehakt. Erfundener Anwärter „Syn-Tech-…“.
 */

const url = () => (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!

test.describe('Techcheck', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('vom Termin zur Akte, Techcheck als interne Notiz', async ({ page }, info) => {
    const chief = await reset('chief', info)
    const name = `Syn-Tech-${variantOf(info.project.name)}`
    const discordId = String(7000000000000000000n + BigInt(Date.now()))
    const { db, pool } = openDb(url())
    let stepId: number | null = null
    try {
      await removeMembers(db, [name])
      await db.delete(s.interviewRequest).where(eq(s.interviewRequest.discordName, name))
      const steps = await db.select({ id: s.onboardingStep.id }).from(s.onboardingStep).where(like(s.onboardingStep.text, '%Techcheck%'))
      if (!steps.length) stepId = (await db.insert(s.onboardingStep).values({ text: 'E2E Techcheck' }))[0].insertId
      const [req] = await db.insert(s.interviewRequest).values({
        discordId, discordName: name, status: 'scheduled', scheduledAt: new Date(Date.now() + 2 * 3600e3), interviewerId: chief.memberId,
      })

      await login(page, 'chief', info)
      await page.goto('/portal/profil?tab=anw')
      await page.getByTestId(`interview-techcheck-${req.insertId}`).click()
      await expect(page).toHaveURL(/\/portal\/mitglieder\?/)
      await page.getByRole('button', { name: 'Anlegen', exact: true }).click()
      await expect(page.getByTestId('dossier-callsign')).toHaveText(name)

      const form = page.getByTestId('techcheck-form')
      await expect(form).toBeVisible()
      await form.getByLabel('Geburtsjahr').fill('2004')
      await form.getByRole('textbox', { name: /^Gefunden über/ }).fill('Muster')
      await form.getByRole('group', { name: 'Arma-3-Erfahrung' }).getByRole('button', { name: 'Wenig' }).click()
      for (const m of ['ACE', 'KAT']) await form.getByRole('group', { name: m, exact: true }).getByRole('button', { name: 'nein' }).click()
      await form.getByRole('group', { name: 'ACRE', exact: true }).getByRole('button', { name: 'ja' }).click()
      await form.getByRole('group', { name: 'TeamSpeak', exact: true }).getByRole('button', { name: 'ok' }).click()
      await form.getByRole('group', { name: 'Mikrofon', exact: true }).getByRole('button', { name: 'ok' }).click()
      await form.getByRole('group', { name: 'Ergebnis' }).getByRole('button', { name: 'bestanden', exact: true }).click()
      await form.getByLabel('Bemerkung').fill('Callsign-Wunsch noch offen')
      if (process.env.TECHCHECK_SHOTS) await page.screenshot({ path: `${process.env.TECHCHECK_SHOTS}/formular.png`, fullPage: true })
      await form.getByRole('button', { name: 'Techcheck speichern' }).click()

      const saved = page.getByTestId('techcheck-saved')
      await expect(saved).toContainText(`Techcheck: ${name}`)
      await expect(saved).toContainText('GB: 2004')
      await expect(saved).toContainText('ACRE: ja')
      await expect(page.getByTestId('notes')).toContainText('Ergebnis: bestanden')
      if (process.env.TECHCHECK_SHOTS) await page.screenshot({ path: `${process.env.TECHCHECK_SHOTS}/gespeichert.png`, fullPage: true })

      const [member] = await db.select({ id: s.member.id }).from(s.member).where(eq(s.member.callsign, name))
      const done = await db.select().from(s.onboardingProgress).where(eq(s.onboardingProgress.memberId, member!.id))
      expect(done).toHaveLength(1)
      const [ob] = await db.select().from(s.onboarding).where(eq(s.onboarding.memberId, member!.id))
      expect(ob!.recruitedBy).toBe('')
    }
    finally {
      await removeMembers(db, [name])
      await db.delete(s.interviewRequest).where(eq(s.interviewRequest.discordName, name))
      if (stepId) await db.delete(s.onboardingStep).where(eq(s.onboardingStep.id, stepId))
      await pool.end()
    }
  })
})

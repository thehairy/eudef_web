import { expect, test } from '@playwright/test'
import { eq, inArray, like, schema as s } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset, who } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Ausbildungscenter (Rollen & Bereiche): Meilenstein anlegen, Regel „Spielzeit in Rolle UND Meilenstein“ für eine Rolle,
 * im Profil des Auszubildenden abhaken → Freigabe kommt sofort und steht im Reiter „Ausbildungen“ als vergeben.
 * Mit SHOT_DIR entstehen dabei Screenshots.
 */
const shot = async (page: import('@playwright/test').Page, name: string) => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` })
}

test.describe('Ausbildungscenter', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Meilenstein + Spielzeit → Freigabe wird einmalig vergeben', async ({ browser }, info) => {
    // Die Regelliste ist global und wird mit Versionsstand gespeichert: zwei Varianten gleichzeitig ergäben einen Konflikt
    test.skip(info.project.name === 'mobile', 'nur Desktop (globale Regelliste)')
    const v = variantOf(info.project.name)
    const ms = `E2E-Stufe II ${v}`
    const target = `E2E-Grenadier ${v}`
    const follow = `E2E-Funker ${v}`
    await reset('instructor', info)
    const { memberId: trainee } = await reset('trainee', info)
    const url = (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!
    const { db, pool } = openDb(url)
    try {
      // Vorheriger Lauf: Regeln mit diesen Meilensteinen zuerst (kein Cascade, sonst würden Regeln still lockerer)
      const old = await db.select({ id: s.milestone.id }).from(s.milestone).where(like(s.milestone.name, `E2E-Stufe % ${v}`))
      if (old.length) {
        const rules = await db.select({ id: s.unlockRuleCondition.ruleId }).from(s.unlockRuleCondition).where(inArray(s.unlockRuleCondition.milestoneId, old.map(m => m.id)))
        if (rules.length) await db.delete(s.unlockRule).where(inArray(s.unlockRule.id, rules.map(r => r.id)))
        await db.delete(s.milestone).where(inArray(s.milestone.id, old.map(m => m.id)))
      }
      // Regeln, deren Bedingungen die Rollen des vorigen Laufs nennen (BUG-27: „Rolle hat Freigabe“)
      const oldRoles = await db.select({ id: s.role.id }).from(s.role).where(inArray(s.role.name, [target, follow]))
      if (oldRoles.length) {
        const rules = await db.select({ id: s.unlockRuleCondition.ruleId }).from(s.unlockRuleCondition).where(inArray(s.unlockRuleCondition.roleId, oldRoles.map(r => r.id)))
        if (rules.length) await db.delete(s.unlockRule).where(inArray(s.unlockRule.id, rules.map(r => r.id)))
      }
      await db.delete(s.role).where(inArray(s.role.name, [target, follow]))
      await db.delete(s.operation).where(eq(s.operation.title, `E2E-Ausbildungseinsatz ${v}`))
      const [area] = await db.select({ id: s.area.id }).from(s.area).where(eq(s.area.code, 'E2E'))
      const [schuetze] = await db.select({ id: s.role.id }).from(s.role).where(eq(s.role.slug, 'e2e-schuetze'))
      await db.insert(s.role).values({ name: target, slug: `e2e-grenadier-${v}`, areaId: area!.id })
      await db.insert(s.role).values({ name: follow, slug: `e2e-funker-${v}`, areaId: area!.id })
      const [op] = await db.insert(s.operation).values({ type: 'main_event', title: `E2E-Ausbildungseinsatz ${v}`, date: '2025-03-01', creditHours: 12 })
      await db.insert(s.participation).values({ operationId: op.insertId, memberId: trainee!, roleId: schuetze!.id, roleName: 'E2E-Schütze', areaId: area!.id })
    }
    finally {
      await pool.end()
    }

    const admin = await browser.newPage()
    await login(admin, 'instructor', info)
    await admin.goto('/portal/admin/rollen?tab=ausbildung')
    const area = admin.getByTestId('tc-area').filter({ hasText: 'E2E-Bereich' })
    await area.getByTestId('tc-area-toggle').click()
    await area.getByTestId('tc-milestone-new').fill(ms)
    await area.getByTestId('tc-milestone-add').click()
    await expect(area.getByTestId('tc-milestone').getByRole('textbox', { name: `Name von ${ms}` })).toBeVisible()

    const role = area.getByTestId('tc-role').filter({ hasText: target })
    await role.getByRole('button', { name: new RegExp(target) }).click()
    await role.getByTestId('tc-rule-add').click()
    const rule = role.getByTestId('tc-rule')
    // Neue Regeln gelten „als Regel“ (live); diese soll fest vergeben werden
    await expect(rule.getByTestId('tc-rule-mode')).toHaveValue('live')
    await rule.getByTestId('tc-rule-mode').selectOption('fixed')
    const first = rule.getByTestId('tc-condition').first()
    await first.getByRole('combobox', { name: 'Art der Bedingung' }).selectOption('roleHours')
    await first.getByRole('textbox', { name: 'Stunden' }).fill('10')
    await first.getByRole('textbox', { name: 'Stunden' }).blur()
    await first.getByRole('combobox', { name: 'Rolle' }).selectOption({ label: 'E2E-Schütze' })
    await rule.getByTestId('tc-condition-add').click()
    const second = rule.getByTestId('tc-condition').nth(1)
    await second.getByRole('combobox', { name: 'Art der Bedingung' }).selectOption('milestone')
    await second.getByRole('combobox', { name: 'Meilenstein' }).selectOption({ label: ms })
    await expect(rule).toContainText(`Wenn mind. 10 h als E2E-Schütze und Meilenstein „${ms}“`)
    // dritte Bedingung per ODER: (A und B) oder 500 h Einsatzzeit
    await rule.getByTestId('tc-condition-add').click()
    const third = rule.getByTestId('tc-condition').nth(2)
    await third.getByRole('textbox', { name: 'Stunden' }).fill('500')
    await third.getByRole('textbox', { name: 'Stunden' }).blur()
    await third.getByTestId('tc-condition-join').click()
    await expect(rule).toContainText(`Wenn (mind. 10 h als E2E-Schütze und Meilenstein „${ms}“) oder mind. 500 h Einsatzzeit in E2E-Bereich`)
    // Reihenfolge ändern (WUN-53): Bedingungen wandern, UND/ODER bleibt an seiner Position
    await second.getByTestId('tc-condition-down').click()
    await expect(rule).toContainText(`Wenn (mind. 10 h als E2E-Schütze und mind. 500 h Einsatzzeit in E2E-Bereich) oder Meilenstein „${ms}“`)
    await expect(rule.getByTestId('tc-condition').first().getByTestId('tc-condition-up')).toBeDisabled()
    await third.getByTestId('tc-condition-up').click()
    await expect(rule).toContainText(`Wenn (mind. 10 h als E2E-Schütze und Meilenstein „${ms}“) oder mind. 500 h Einsatzzeit in E2E-Bereich`)
    // vierte Bedingung: Einsätze im Bereich (Anzahl)
    await rule.getByTestId('tc-condition-add').click()
    const fourth = rule.getByTestId('tc-condition').nth(3)
    await fourth.getByRole('combobox', { name: 'Art der Bedingung' }).selectOption('areaEvents')
    await fourth.getByRole('textbox', { name: 'Anzahl Einsätze' }).fill('50')
    await fourth.getByRole('textbox', { name: 'Anzahl Einsätze' }).blur()
    await fourth.getByTestId('tc-condition-join').click()
    await expect(rule).toContainText(`Wenn (mind. 10 h als E2E-Schütze und Meilenstein „${ms}“) oder mind. 500 h Einsatzzeit in E2E-Bereich oder mind. 50 Einsätze in E2E-Bereich`)
    await shot(admin, 'ausbildungscenter')

    // BUG-27: Folgerolle als Regel (live), wenn der Grenadier frei ist
    // Grenadier zuklappen: seine Auswahllisten nennen sonst auch die Folgerolle
    await role.getByRole('button', { name: new RegExp(target) }).click()
    const followRole = area.getByTestId('tc-role').filter({ hasText: follow })
    await followRole.getByRole('button', { name: new RegExp(follow) }).click()
    await followRole.getByTestId('tc-rule-add').click()
    const followRule = followRole.getByTestId('tc-rule')
    const cond = followRule.getByTestId('tc-condition').first()
    await cond.getByRole('combobox', { name: 'Art der Bedingung' }).selectOption('roleUnlock')
    await cond.getByRole('combobox', { name: 'Rolle' }).selectOption({ label: target })
    await cond.getByRole('button', { name: '1st UP' }).click()
    await expect(followRule).toContainText(`Wenn ${target} hat Freigabe Frei oder 1st UP`)
    await shot(admin, 'ausbildungscenter-rolle-hat-freigabe')
    await admin.getByTestId('tc-save').click()
    await expect(admin.getByTestId('tc-save')).toHaveCount(0)

    // Profil des Auszubildenden: Meilenstein abhaken
    await admin.goto(`/portal/mitglieder/${trainee}`)
    await admin.getByTestId('tab-ausb').click()
    const goal = admin.getByTestId('training-goal').filter({ hasText: new RegExp(`^${target}`) })
    await expect(goal).toContainText('OFFEN')
    await shot(admin, 'profil-ausbildungen-offen')
    const row = admin.getByTestId('training-milestone').filter({ hasText: ms })
    await row.getByRole('checkbox').click()
    await row.getByTestId('training-milestone-confirm').click()
    await expect(goal).toContainText('VERGEBEN')
    // Kette: Grenadier frei → Funker als Regel erfüllt (live, keine eigene Freigabe)
    await expect(admin.getByTestId('training-goal').filter({ hasText: new RegExp(`^${follow}`) })).toContainText('REGEL ERFÜLLT')
    await shot(admin, 'profil-ausbildungen-regel')

    // Auszubildender sieht es selbst, kann aber nicht abhaken
    const self = await browser.newPage()
    await login(self, 'trainee', info)
    await self.goto('/portal/profil?tab=ausb')
    await expect(self.getByTestId('training-goal').filter({ hasText: new RegExp(`^${target}`) })).toContainText('VERGEBEN')
    await expect(self.getByTestId('training-milestone').filter({ hasText: ms }).getByRole('checkbox')).toBeDisabled()
    await shot(self, 'profil-ausbildungen-selbst')
    expect(who('trainee', info).callsign).toContain('Azubi')
  })
})

import { mkdirSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { eq, like, schema as s } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Wunschwand (WUN-51): ein Mitglied schreibt über den Kopf-Knopf „Wunsch“ einen anonymen Wunsch, die Verwaltung
 * (Recht „Wunschwand verwalten“, kein Superuser) sieht den Namen, gibt +1, kommentiert und setzt Stand + Antwort.
 * Das Mitglied sieht Antwort und Glocke, auf dem Dashboard die Karte „Wunsch droppen“. Die Einstellungen sind global,
 * deshalb prüft nur der Desktop-Lauf das Adminpanel. Mit SHOTS=<Ordner> entstehen Bildschirmfotos.
 */
const SHOTS = process.env.SHOTS
test.describe.configure({ mode: 'serial' })

async function shot(page: Page, name: string, v: number) {
  if (!SHOTS) return
  mkdirSync(SHOTS, { recursive: true })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${SHOTS}/${name}-${v === 1 ? 'desktop' : 'handy'}.png`, fullPage: true })
}

test.describe('Wunschwand', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('wünschen, unterstützen, beantworten', async ({ page, browser }, info) => {
    const v = variantOf(info.project.name)
    const text = `E2E-Wunsch-${v}-${Date.now().toString(36)}: Öfter Nachtmissionen mit Nachtsicht`
    const url = (process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!
    const { db, pool } = openDb(url)
    try {
      await db.delete(s.clanWish).where(like(s.clanWish.text, `E2E-Wunsch-${v}-%`))
      await db.delete(s.setting).where(eq(s.setting.key, 'clanWishes'))
    }
    finally {
      await pool.end()
    }
    const fan = await reset('wallfan', info)
    await reset('wallboss', info)

    // Mitglied: Kopf-Knopf → Wunschwand mit Fokus in der Eingabe
    await login(page, 'wallfan', info)
    await page.goto('/portal/missionen')
    if (v === 1) await page.getByTestId('clanwish-button').click()
    else {
      // Handy: Knopf ausgeblendet (volle Kopfleiste), Einstieg über Menü/Dashboard
      await expect(page.getByTestId('clanwish-button')).toBeHidden()
      await page.goto('/portal/wunschwand?neu')
    }
    await expect(page).toHaveURL(/\/portal\/wunschwand\?neu/)
    await expect(page.getByTestId('clanwish-compose').getByTestId('clanwish-text')).toBeFocused()
    await page.getByTestId('clanwish-text').fill(text)
    await page.getByTestId('clanwish-topic-missionen').click()
    await page.getByTestId('clanwish-anon').click()
    await page.getByTestId('clanwish-send').click()
    const mine = page.locator('[id^="wunsch-"]').filter({ hasText: text })
    await expect(mine).toBeVisible()
    await expect(mine.getByTestId('clanwish-author')).toHaveText(fan.callsign)
    await expect(mine.getByTestId('clanwish-vote')).toBeDisabled()
    await shot(page, '1-wand-mitglied', v)

    // Verwaltung in eigenem Browser: sieht den Namen trotz „Anonym“, +1, Kommentar, Stand + Antwort
    const ctx = await browser.newContext({ ...info.project.use, baseURL: info.project.use.baseURL })
    const boss = await ctx.newPage()
    try {
      await login(boss, 'wallboss', info)
      await boss.goto('/portal/wunschwand')
      const card = boss.locator('[id^="wunsch-"]').filter({ hasText: text })
      await expect(card.getByTestId('clanwish-author')).toHaveText(fan.callsign)
      await card.getByTestId('clanwish-vote').click()
      await expect(card.getByTestId('clanwish-votes')).toHaveText('1')
      await card.getByTestId('clanwish-comments-toggle').click()
      await card.getByTestId('clanwish-comment-input').fill('Gute Idee, nehmen wir mit')
      await card.getByTestId('clanwish-comment-send').click()
      await expect(card.getByTestId('clanwish-comments')).toContainText('Gute Idee, nehmen wir mit')
      await card.getByTestId('clanwish-manage').click()
      const dlg = boss.getByTestId('clanwish-manage-dialog')
      await dlg.getByTestId('clanwish-manage-status').selectOption('plan')
      await dlg.getByTestId('clanwish-manage-answer').fill('Ab Januar einmal im Monat.')
      await expect(dlg.getByTestId('clanwish-manage-preview')).toContainText('genau eine Glocken-Nachricht')
      await shot(boss, '2-verwalten', v)
      await dlg.getByTestId('clanwish-manage-save').click()
      await expect(dlg).toBeHidden()
      // „Geplant“ steht im eigenen Reiter
      await boss.getByTestId('clanwish-tab-plan').click()
      await expect(card.getByTestId('clanwish-status')).toHaveText(/Geplant/i)

      if (v === 1) {
        // Adminpanel › Personal › Wunschwand: Eingang + Einstellungen (nur das harmlose Tageslimit, der Handy-Lauf
        // läuft parallel; „Kommentare aus“ prüft der Server-Test)
        await boss.goto('/portal/admin/wunschwand')
        await boss.getByTestId('clanwish-admin-tab-plan').click()
        await expect(boss.getByTestId('clanwish-admin-inbox')).toContainText(text)
        await shot(boss, '4-adminpanel', v)
        await boss.getByTestId('clanwish-set-perday').fill('7')
        await boss.getByTestId('clanwish-set-save').click()
        await expect(boss.getByText('Wunschwand gespeichert', { exact: true })).toBeVisible()
        await boss.reload()
        await expect(boss.getByTestId('clanwish-set-perday')).toHaveValue('7')
      }
    }
    finally {
      await ctx.close()
    }

    // Mitglied: Antwort an der Wand, Stand „Geplant“, Dashboard-Karte
    await page.reload()
    await page.getByTestId('clanwish-tab-plan').click()
    await expect(mine.getByTestId('clanwish-answer')).toContainText('Ab Januar einmal im Monat.')
    await page.goto('/portal')
    const dash = page.getByTestId('dash-clanwish')
    await expect(dash).toBeVisible()
    await expect(dash.getByTestId('dash-clanwish-item').filter({ hasText: text })).toBeVisible()
    await shot(page, '3-dashboard', v)

    if (v === 1) {
      const { db: db2, pool: pool2 } = openDb(url)
      try {
        await db2.delete(s.setting).where(eq(s.setting.key, 'clanWishes'))
      }
      finally {
        await pool2.end()
      }
    }
  })
})

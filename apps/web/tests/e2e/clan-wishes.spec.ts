import { mkdirSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { eq, like, schema as s } from '@eudef/db'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/**
 * Wunschwand (WUN-51, Feature-Schalter portal.wunschwand, hier auf „Alle“): ein Mitglied schreibt über den Kopf-Knopf
 * „Wunsch“ einen anonymen Wunsch, die Verwaltung (Recht „Wunschwand verwalten“, kein Superuser) sieht den Namen, gibt +1,
 * kommentiert und setzt Stand + Antwort. Das Mitglied sieht die Antwort, die Pinnwand und auf dem Dashboard die Karte
 * „Gerade gewünscht“. Die Einstellungen sind global,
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
      // Feature-Schalter portal.wunschwand für alle (bleibt stehen: der Handy-Lauf läuft parallel)
      await db.insert(s.featureFlag).values({ key: 'portal.wunschwand', stage: 'all', changedAt: new Date() }).onDuplicateKeyUpdate({ set: { stage: 'all' } })
    }
    finally {
      await pool.end()
    }
    // der Server merkt sich die Schalter 5 s
    await page.waitForTimeout(5_500)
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
    // ?neu öffnet den Dialog „Neuer Wunsch“ mit Fokus in der Eingabe
    const compose = page.getByTestId('clanwish-compose-dialog')
    await expect(compose.getByTestId('clanwish-text')).toBeFocused()
    await compose.getByTestId('clanwish-text').fill(text)
    await compose.getByTestId('clanwish-topic-missionen').click()
    await compose.getByTestId('clanwish-anon').click()
    await compose.getByTestId('clanwish-send').click()
    // danach öffnet sich der neue Wunsch rechts in der Schublade
    const detail = page.getByTestId('clanwish-detail')
    await expect(detail.getByTestId('clanwish-text-view')).toHaveText(text)
    await expect(detail.getByTestId('clanwish-author')).toHaveText(fan.callsign)
    await expect(detail.getByTestId('clanwish-vote')).toBeDisabled()
    await expect(page).toHaveURL(/#wunsch-\d+$/)
    await detail.getByTestId('clanwish-detail-close').click()
    await expect(detail).toBeHidden()
    const row = page.getByTestId('clanwish-item').filter({ hasText: text })
    await expect(row).toBeVisible()
    await shot(page, '1-liste', v)

    // Verwaltung in eigenem Browser: sieht den Namen trotz „Anonym“, +1 aus der Liste, Kommentar, Stand + Antwort
    const ctx = await browser.newContext({ ...info.project.use, baseURL: info.project.use.baseURL })
    const boss = await ctx.newPage()
    try {
      await login(boss, 'wallboss', info)
      await boss.goto('/portal/wunschwand')
      const item = boss.getByTestId('clanwish-item').filter({ hasText: text })
      await item.getByTestId('clanwish-vote').click()
      await expect(item.getByTestId('clanwish-votes')).toHaveText('1')
      await item.getByTestId('clanwish-open').click()
      const card = boss.getByTestId('clanwish-detail')
      await expect(card.getByTestId('clanwish-author')).toHaveText(fan.callsign)
      await expect(card.getByTestId('clanwish-vote')).toHaveAttribute('aria-pressed', 'true')
      await card.getByTestId('clanwish-comment-input').fill('Gute Idee, nehmen wir mit')
      await card.getByTestId('clanwish-comment-send').click()
      await expect(card.getByTestId('clanwish-comments')).toContainText('Gute Idee, nehmen wir mit')
      await shot(boss, '2-detail', v)
      await card.getByTestId('clanwish-manage').click()
      const dlg = boss.getByTestId('clanwish-manage-dialog')
      await dlg.getByTestId('clanwish-manage-status').selectOption('plan')
      await dlg.getByTestId('clanwish-manage-answer').fill('Ab Januar einmal im Monat.')
      await expect(dlg.getByTestId('clanwish-manage-preview')).toContainText('genau eine Glocken-Nachricht')
      await dlg.getByTestId('clanwish-manage-save').click()
      await expect(dlg).toBeHidden()
      await expect(card.getByTestId('clanwish-status')).toHaveText(/Geplant/i)
      await expect(card.getByTestId('clanwish-steps').locator('[aria-current=step]')).toHaveText(/Geplant/i)

      if (v === 1) {
        // Adminpanel › Personal › Wunschwand: Eingang + Einstellungen (nur das harmlose Tageslimit, der Handy-Lauf
        // läuft parallel; „Kommentare aus“ prüft der Server-Test)
        await boss.goto('/portal/admin/wunschwand')
        await boss.getByTestId('clanwish-admin-tab-plan').click()
        await expect(boss.getByTestId('clanwish-admin-inbox')).toContainText(text)
        await shot(boss, '5-adminpanel', v)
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

    // Mitglied: Antwort im Reiter „Geplant“; Pinnwand mit Top-Wünschen, Ansicht bleibt nach Neuladen
    await page.reload()
    await page.getByTestId('clanwish-tab-plan').click()
    await expect(row).toContainText('Ab Januar einmal im Monat.')
    await page.getByTestId('clanwish-view-board').click()
    await expect(page.getByTestId('clanwish-top').filter({ hasText: text })).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('clanwish-view-board')).toHaveAttribute('aria-pressed', 'true')
    await shot(page, '3-pinnwand', v)
    await page.getByTestId('clanwish-view-list').click()

    // Dashboard-Karte: Top-Liste, Hinweis auf die Antwort, „+ Wunsch“ öffnet den Dialog
    await page.goto('/portal')
    const dash = page.getByTestId('dash-clanwish')
    await expect(dash.getByTestId('dash-clanwish-item').filter({ hasText: text })).toBeVisible()
    await expect(dash.getByTestId('dash-clanwish-answered')).toBeVisible()
    await shot(page, '4-dashboard', v)
    await dash.getByTestId('dash-clanwish-new').click()
    await expect(page.getByTestId('clanwish-compose-dialog')).toBeVisible()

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

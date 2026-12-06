import { expect, test } from '@playwright/test'
import { hasDb, login, openNav, reset, who } from './support/login.ts'

/**
 * Feedback & Wünsche: Jedes Mitglied reicht über den Knopf „Feedback“ im Seitenkopf ein und sieht den Stand;
 * nur Superuser sehen alle Einreichungen unter 06.9 Wünsche, setzen Stand und Antwort.
 */
test.describe('Feedback & Wünsche', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Mitglied reicht ein, Superuser antwortet, Mitglied sieht die Antwort', async ({ browser }, info) => {
    const title = `Kalenderansicht ${who('wisher', info).callsign}`
    await reset('wisher', info)
    await reset('keeper', info)

    const member = await browser.newPage()
    await login(member, 'wisher', info)
    await member.goto('/portal/missionen')
    await member.getByTestId('feedback-button').click()
    await expect(member).toHaveURL(/\/portal\/feedback\?von=/)
    // Kein Menüpunkt 06.9 für normale Mitglieder, keine Liste aller Einträge
    await expect(member.getByRole('navigation', { name: 'Portal-Navigation' }).getByRole('link', { name: /Wünsche/ })).toHaveCount(0)
    expect((await member.request.get('/api/admin/wishes')).status()).toBe(403)

    await member.getByTestId('wish-kind-wish').click()
    await member.getByTestId('wish-title').fill(title)
    await member.getByTestId('wish-body').fill('Missionen als Monatskalender anzeigen.')
    await expect(member.getByText('/portal/missionen')).toBeVisible()
    await member.getByTestId('wish-submit').click()
    const mine = member.getByTestId('my-wish').filter({ hasText: title })
    await expect(mine).toHaveCount(1)
    await expect(mine.getByTestId('my-wish-status')).toHaveText('Neu')

    const admin = await browser.newPage()
    await login(admin, 'keeper', info)
    await admin.goto('/portal/admin/wuensche')
    await expect(admin.getByRole('heading', { name: 'Wünsche', level: 1 })).toBeVisible()
    // Zähler neuer Wünsche am Bereich „Portal & Rechte“ (Navigation) und am Reiter „Wünsche“
    await openNav(admin)
    await expect(admin.getByRole('navigation', { name: 'Portal-Navigation' }).getByRole('link', { name: /Portal & Rechte/ }).getByTestId('nav-count')).toBeVisible()
    await expect(admin.getByTestId('admin-tab-wuensche').getByTestId('admin-tab-count')).toBeVisible()
    await admin.keyboard.press('Escape') // Handy: Menü wieder schließen
    await admin.getByRole('searchbox', { name: 'Suchen' }).fill(title)
    const card = admin.getByTestId('admin-wish').filter({ hasText: title })
    await expect(card).toContainText(who('wisher', info).callsign)
    await expect(card.getByRole('link', { name: '/portal/missionen' })).toBeVisible()
    await card.getByTestId('wish-reply').fill('Kommt mit dem nächsten Update.')
    await card.getByTestId('wish-note').fill('Intern: nach Phase 9')
    await card.getByTestId('wish-save').click()
    await expect(card.getByTestId('wish-save')).toBeDisabled()
    await card.getByTestId('wish-status-planned').click()
    // Eingeplant ist nicht mehr „Neu“, bleibt aber unter „Offen“
    await expect(card.getByTestId('wish-status-planned')).toHaveAttribute('aria-pressed', 'true')

    await member.reload()
    await expect(mine.getByTestId('my-wish-status')).toHaveText('Eingeplant')
    await expect(mine.getByTestId('my-wish-reply')).toContainText('Kommt mit dem nächsten Update.')
    await expect(mine).not.toContainText('Intern')

    // Löschen in zwei Schritten
    await card.getByRole('button', { name: `${title} löschen` }).click()
    await card.getByTestId('wish-delete-confirm').click()
    await expect(card).toHaveCount(0)
    await member.reload()
    await expect(mine).toHaveCount(0)
  })
})

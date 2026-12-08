import { expect, test } from '@playwright/test'
import { hasDb, login, openNav, reset, who } from './support/login.ts'

/**
 * Feedback & Wünsche als Tickets: Jedes Mitglied reicht über den Knopf „Feedback“ im Seitenkopf ein (Nummer je Art,
 * z. B. WUN-12) und sieht Stand und öffentlichen Verlauf; nur Superuser sehen das Board unter Entwicklerportal › 09 Tickets. Die Seite der Mitglieder heißt weiter „Feedback & Wünsche“.
 * Änderungen im Ticket werden gesammelt und mit EINEM Speichern übernommen: höchstens eine Benachrichtigung.
 */
test.describe('Feedback & Wünsche', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')

  test('Mitglied reicht ein, Superuser bearbeitet im Board, Mitglied sieht Stand und Antwort', async ({ browser }, info) => {
    const title = `Kalenderansicht ${who('wisher', info).callsign}`
    await reset('wisher', info)
    await reset('keeper', info)

    const member = await browser.newPage()
    await login(member, 'wisher', info)
    await member.goto('/portal/missionen')
    await member.getByTestId('feedback-button').click()
    await expect(member).toHaveURL(/\/portal\/feedback\?von=/)
    // Kein Menüpunkt Wünsche für normale Mitglieder, keine Liste aller Einträge
    await expect(member.getByRole('navigation', { name: 'Portal-Navigation' }).getByRole('link', { name: /Wünsche/ })).toHaveCount(0)
    expect((await member.request.get('/api/admin/wishes')).status()).toBe(403)

    await member.getByTestId('wish-kind-wish').click()
    await expect(member.getByTestId('wish-next-key')).toContainText(/WUN-\d+/)
    await member.getByTestId('wish-title').fill(title)
    await member.getByTestId('wish-body').fill('Missionen als Monatskalender anzeigen.')
    await expect(member.getByText('/portal/missionen')).toBeVisible()
    await member.getByTestId('wish-submit').click()
    const mine = member.getByTestId('my-wish').filter({ hasText: title })
    await expect(mine).toHaveCount(1)
    await expect(mine.getByTestId('my-wish-status')).toHaveText('Neu')
    const key = (await mine.getByTestId('my-wish-key').textContent())!.trim()
    expect(key).toMatch(/^WUN-\d+$/)

    const admin = await browser.newPage()
    await login(admin, 'keeper', info)
    // Zahl neuer Tickets am Knopf „Entwickler“ im Einsatzportal
    await admin.goto('/portal')
    await expect(admin.getByTestId('dev-button-count').first()).toBeVisible()
    // Frühere Adresse leitet ins Entwicklerportal weiter (mit ?t=)
    await admin.goto(`/portal/admin/wuensche?t=${key}`)
    await expect(admin).toHaveURL(new RegExp(`/entwickler/tickets\\?t=${key}`))
    await admin.goto('/entwickler/tickets')
    await expect(admin.getByRole('heading', { name: 'Tickets', level: 1 })).toBeVisible()
    // Zähler neuer Tickets an 09 Tickets in der Seitenleiste des Entwicklerportals
    await openNav(admin)
    await expect(admin.getByRole('navigation', { name: 'Entwicklerportal-Navigation' }).getByRole('link', { name: /Tickets/ }).getByTestId('nav-count')).toBeVisible()
    await admin.keyboard.press('Escape') // Handy: Menü wieder schließen
    await admin.getByRole('searchbox', { name: 'Suchen', exact: true }).fill(key)
    const card = admin.getByTestId('wish-col-new').getByTestId('wish-card').filter({ hasText: title })
    await expect(card).toContainText(key)

    const inboxOf = async () => ((await (await member.request.get('/api/notifications')).json()) as { items: { title: string }[] }).items.filter(i => i.title.startsWith(`${key} `)).length
    const before = await inboxOf()

    // Ticket öffnen: Stand + Antwort + interne Notiz werden gesammelt, die Karte bleibt bis zum Speichern stehen
    await card.click()
    const drawer = admin.getByTestId('wish-drawer')
    await expect(drawer.getByTestId('wish-drawer-key')).toHaveText(key)
    await expect(drawer).toContainText(who('wisher', info).callsign)
    await drawer.getByTestId('wish-status').selectOption('planned')
    await drawer.getByTestId('wish-comment').fill('Kommt mit dem nächsten Update.')
    await expect(drawer.getByTestId('wish-notify-line')).toContainText('1')
    await expect(card).toBeVisible()
    await drawer.getByTestId('wish-save').click()
    await expect(admin.getByTestId('wish-col-planned').getByTestId('wish-card').filter({ hasText: title })).toBeVisible()

    // Interne Notiz: kein Verlauf für die Person
    await drawer.getByTestId('wish-comment-internal').click()
    await drawer.getByTestId('wish-comment').fill('Intern: nach Phase 9')
    await drawer.getByTestId('wish-save').click()
    await expect(drawer.getByTestId('wish-entry').filter({ hasText: 'Intern: nach Phase 9' })).toBeVisible()

    await member.goto(`/portal/feedback#${key}`)
    await expect(mine.getByTestId('my-wish-status')).toHaveText('Eingeplant')
    await expect(mine.getByTestId('my-wish-entry').filter({ hasText: 'Kommt mit dem nächsten Update.' })).toBeVisible()
    await expect(mine).not.toContainText('Intern')
    // Genau eine Benachrichtigung für Stand + Antwort
    expect(await inboxOf()).toBe(before + 1)

    // Nachfragen
    await mine.getByTestId('my-wish-reply-body').fill('Gilt auch für die Liste.')
    await mine.getByTestId('my-wish-reply-send').click()
    await expect(mine.getByTestId('my-wish-entry').filter({ hasText: 'Gilt auch für die Liste.' })).toBeVisible()

    // Ziehen in „In Arbeit“: Dialog, ohne Benachrichtigung (HTML-Ziehen gibt es auf Touch nicht; dort Stand im Ticket)
    await admin.goto('/entwickler/tickets')
    await admin.getByRole('searchbox', { name: 'Suchen', exact: true }).fill(key)
    if (info.project.name !== 'mobile') {
      await admin.getByTestId('wish-col-planned').getByTestId('wish-card').filter({ hasText: title }).dragTo(admin.getByTestId('wish-col-progress'))
      const dialog = admin.getByTestId('wish-move-dialog')
      await expect(dialog).toContainText('In Arbeit')
      await dialog.getByTestId('wish-move-notify').uncheck()
      await dialog.getByTestId('wish-move-confirm').click()
      await expect(admin.getByTestId('wish-col-progress').getByTestId('wish-card').filter({ hasText: title })).toBeVisible()
      expect(await inboxOf()).toBe(before + 1)
    }

    // Löschen in zwei Schritten
    await admin.getByTestId('wish-card').filter({ hasText: title }).click()
    await expect(drawer.getByTestId('wish-entry').filter({ hasText: 'Gilt auch für die Liste.' })).toBeVisible()
    await drawer.getByRole('button', { name: 'Ticket löschen' }).click()
    await drawer.getByTestId('wish-delete-confirm').click()
    await expect(admin.getByTestId('wish-card').filter({ hasText: title })).toHaveCount(0)
    await member.reload()
    await expect(mine).toHaveCount(0)
  })
})

import { expect, test } from '@playwright/test'
import { hasDb, login, openNav, reset, who } from './support/login.ts'

/**
 * Feedback & Wünsche als Tickets: Jedes Mitglied reicht über den Knopf „Feedback“ im Seitenkopf ein (Nummer je Art,
 * z. B. WUN-12) und sieht Stand und öffentlichen Verlauf; nur Superuser sehen das Board unter Entwicklerportal › 09 Tickets. Die Seite der Mitglieder heißt weiter „Feedback & Wünsche“.
 * Änderungen im Ticket werden gesammelt und mit EINEM Speichern übernommen: höchstens eine Benachrichtigung.
 */
test.describe('Feedback & Wünsche', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  // Dieselben Personen in beiden Tests: nacheinander, sonst meldet reset() die anderen ab
  test.describe.configure({ mode: 'serial' })

  test('Mitglied reicht ein, Superuser bearbeitet im Board, Mitglied sieht Stand und Antwort', async ({ browser }, info) => {
    const title = `Kalenderansicht ${who('wisher', info).callsign}`
    await reset('wisher', info)
    await reset('keeper', info)

    const member = await browser.newPage()
    await login(member, 'wisher', info)
    await member.goto('/portal/missionen')
    // Handy: Feedback steht im Schnellzugriff oben in der Navigation
    await openNav(member)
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
    await openNav(admin)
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

    // Eigene Antwort nachträglich ändern: sofort gespeichert, „bearbeitet“, keine Benachrichtigung
    const answer = drawer.getByTestId('wish-entry').filter({ hasText: 'Kommt mit dem nächsten Update.' })
    await answer.getByTestId('wish-entry-edit-open').click()
    await drawer.getByTestId('wish-entry-edit-body').fill('Kommt mit dem übernächsten Update.')
    await drawer.getByTestId('wish-entry-edit-save').click()
    const edited = drawer.getByTestId('wish-entry').filter({ hasText: 'Kommt mit dem übernächsten Update.' })
    await expect(edited.getByTestId('wish-entry-edited')).toBeVisible()

    await member.goto(`/portal/feedback#${key}`)
    await expect(mine.getByTestId('my-wish-status')).toHaveText('Eingeplant')
    await expect(mine.getByTestId('my-wish-entry').filter({ hasText: 'Kommt mit dem übernächsten Update.' })).toContainText('bearbeitet')
    await expect(mine).not.toContainText('Intern')
    // Genau eine Benachrichtigung für Stand + Antwort
    expect(await inboxOf()).toBe(before + 1)

    // Nachfragen
    await mine.getByTestId('my-wish-reply-body').fill('Gilt auch für die Liste.')
    await mine.getByTestId('my-wish-reply-send').click()
    await expect(mine.getByTestId('my-wish-entry').filter({ hasText: 'Gilt auch für die Liste.' })).toBeVisible()
    // eigene Nachfrage korrigieren; die Antwort des Teams hat keinen Bearbeiten-Knopf
    const ask = mine.getByTestId('my-wish-entry').filter({ hasText: 'Gilt auch für die Liste.' })
    await ask.getByTestId('my-wish-edit-open').click()
    await mine.getByTestId('wish-entry-edit-body').fill('Gilt auch für die Liste und den Kalender.')
    await mine.getByTestId('wish-entry-edit-save').click()
    await expect(mine.getByTestId('my-wish-entry').filter({ hasText: 'Gilt auch für die Liste und den Kalender.' })).toContainText('bearbeitet')
    await expect(mine.getByTestId('my-wish-entry').filter({ hasText: 'übernächsten' }).getByTestId('my-wish-edit-open')).toHaveCount(0)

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

    // Umgesetzt: bei der Person standardmäßig ausgeblendet, unter „Erledigt“ und „Umgesetzt“ weiter da (WUN-81)
    await admin.getByTestId('wish-card').filter({ hasText: title }).click()
    await drawer.getByTestId('wish-status').selectOption('done')
    await drawer.getByTestId('wish-save').click()
    await expect(admin.getByTestId('wish-col-done').getByTestId('wish-card').filter({ hasText: title })).toBeVisible()
    await member.goto('/portal/feedback')
    await expect(member.getByTestId('my-wish-filter-open')).toHaveAttribute('aria-pressed', 'true')
    await expect(mine).toHaveCount(0)
    await member.getByTestId('my-wish-filter-closed').click()
    await expect(mine).toHaveCount(1)
    await member.getByTestId('my-wish-filter-done').click()
    await expect(mine.getByTestId('my-wish-status')).toHaveText('Umgesetzt')
    await member.reload()
    await expect(mine).toHaveCount(0)
    // Sprung aus der Glocke auf ein geschlossenes Ticket zeigt es trotzdem
    await member.goto(`/portal/feedback#${key}`)
    await expect(mine).toHaveCount(1)
    await expect(member.getByTestId('my-wish-filter-all')).toHaveAttribute('aria-pressed', 'true')

    // Suche in „Meine Tickets“
    await member.getByTestId('my-wish-search').fill('gibt es nicht')
    await expect(mine).toHaveCount(0)
    await member.getByTestId('my-wish-search').fill(key)
    await expect(mine).toHaveCount(1)

    // Spalte ausblenden: bleibt nach dem Neuladen weg, Chip holt sie zurück
    await admin.keyboard.press('Escape') // Ticket-Schublade schließen
    await expect(drawer).toHaveCount(0)
    await admin.getByTestId('ticket-col-hide-done').click()
    await expect(admin.getByTestId('wish-col-done')).toHaveCount(0)
    await admin.reload()
    await expect(admin.getByTestId('ticket-hidden-cols')).toContainText('Umgesetzt')
    await expect(admin.getByTestId('wish-col-done')).toHaveCount(0)
    await admin.getByTestId('ticket-col-show-done').click()
    await expect(admin.getByTestId('wish-col-done')).toHaveCount(1)
    await admin.getByRole('searchbox', { name: 'Suchen', exact: true }).fill(key)

    // Löschen in zwei Schritten
    await admin.getByTestId('wish-card').filter({ hasText: title }).click()
    await expect(drawer.getByTestId('wish-entry').filter({ hasText: 'Gilt auch für die Liste und den Kalender.' })).toBeVisible()
    await drawer.getByRole('button', { name: 'Ticket löschen' }).click()
    await drawer.getByTestId('wish-delete-confirm').click()
    await expect(admin.getByTestId('wish-card').filter({ hasText: title })).toHaveCount(0)
    await member.reload()
    await expect(mine).toHaveCount(0)
  })
  test('Fehler bringen Browser und Bildschirm mit; Superuser legen Tickets direkt im Board an', async ({ browser }, info) => {
    const me = who('wisher', info).callsign
    const bugTitle = `Knopf reagiert nicht ${me}`
    const ownTitle = `Selbst angelegt ${me}`
    await reset('wisher', info)
    await reset('keeper', info)

    const member = await browser.newPage()
    await login(member, 'wisher', info)
    await member.goto('/portal/feedback')
    await expect(member.getByTestId('wish-client-hint')).toHaveCount(0)
    await member.getByTestId('wish-kind-bug').click()
    await expect(member.getByTestId('wish-client-hint')).toContainText('Browser, Betriebssystem und Bildschirmgröße')
    await member.getByTestId('wish-title').fill(bugTitle)
    await member.getByTestId('wish-body').fill('Klick auf Speichern tut nichts.')
    await member.getByTestId('wish-submit').click()
    await expect(member.getByTestId('my-wish').filter({ hasText: bugTitle })).toHaveCount(1)
    const vp = member.viewportSize()!

    const admin = await browser.newPage()
    await login(admin, 'keeper', info)
    await admin.goto('/entwickler/tickets')
    await admin.getByRole('searchbox', { name: 'Suchen', exact: true }).fill(bugTitle)
    await admin.getByTestId('wish-card').filter({ hasText: bugTitle }).click()
    const drawer = admin.getByTestId('wish-drawer')
    await expect(drawer.getByTestId('wish-description')).toContainText('Klick auf Speichern tut nichts.')
    await expect(drawer.getByTestId('wish-client')).toContainText(`Fenster ${vp.width} × ${vp.height}`)
    await expect(drawer.getByTestId('wish-client')).not.toContainText('Browser unbekannt')
    await drawer.getByRole('button', { name: 'Ticket löschen' }).click()
    await drawer.getByTestId('wish-delete-confirm').click()
    await expect(admin.getByTestId('wish-card').filter({ hasText: bugTitle })).toHaveCount(0)

    // Neues Ticket direkt im Board: Stand, Priorität, Zuständig; öffnet danach das Ticket
    await admin.getByRole('searchbox', { name: 'Suchen', exact: true }).fill('')
    await admin.getByTestId('wish-create').click()
    const dialog = admin.getByTestId('wish-create-dialog')
    await dialog.getByTestId('wish-create-kind-bug').click()
    await dialog.getByTestId('wish-create-title').fill(ownTitle)
    await dialog.getByTestId('wish-create-body').fill('Beim Testen gefunden.')
    await dialog.getByTestId('wish-create-status').selectOption('planned')
    await dialog.getByTestId('wish-create-priority').selectOption('high')
    await expect(dialog.getByTestId('wish-create-assignee')).toContainText('(ich)')
    await dialog.getByTestId('wish-create-submit').click()
    await expect(dialog).toHaveCount(0)
    await expect(drawer.getByTestId('wish-drawer-key')).toHaveText(/^BUG-\d+$/)
    await expect(drawer.getByTestId('wish-description')).toContainText('Beim Testen gefunden.')
    await expect(drawer.getByTestId('wish-client')).toHaveCount(0)
    await expect(drawer.getByTestId('wish-status')).toHaveValue('planned')
    await expect(admin.getByTestId('wish-col-planned').getByTestId('wish-card').filter({ hasText: ownTitle })).toBeVisible()

    // Mehrere Zuständige (nur Superuser): sich austragen, „Mir zuweisen“, weitere Person dazu; die bekommt eine Nachricht
    const chips = drawer.getByTestId('wish-assignees').getByTestId('wish-assignee-chip')
    await expect(chips).toHaveCount(1)
    await expect(chips.first()).toContainText('(ich)')
    await chips.first().getByRole('button').click()
    await expect(chips).toHaveCount(0)
    await drawer.getByTestId('wish-assign-me').click()
    await expect(drawer.getByTestId('wish-assign-me')).toHaveCount(0)
    await drawer.getByTestId('wish-assignee-add').selectOption({ index: 1 })
    await expect(chips).toHaveCount(2)
    await expect(drawer.getByTestId('wish-changes')).toContainText('bekommt Nachricht')
    await drawer.getByTestId('wish-save').click()
    await expect(drawer.getByTestId('wish-entry').filter({ hasText: 'Zuständig: +' })).toBeVisible()
    await expect(admin.getByTestId('wish-card').filter({ hasText: ownTitle }).getByTestId('wish-card-assignees').locator('> span')).toHaveCount(2)
    await expect(chips).toHaveCount(2)
    await drawer.getByRole('button', { name: 'Ticket löschen' }).click()
    await drawer.getByTestId('wish-delete-confirm').click()
    await expect(admin.getByTestId('wish-card').filter({ hasText: ownTitle })).toHaveCount(0)
  })

  test('Rückfrage: Team fragt über das Ticket, Antwort der Person landet wieder beim Team', async ({ browser }, info) => {
    const title = `Knopf reagiert nicht ${who('wisher', info).callsign}`
    await reset('wisher', info)
    await reset('keeper', info)
    const member = await browser.newPage()
    await login(member, 'wisher', info)
    const sub = await member.request.post('/api/wishes', { data: { kind: 'bug', title, body: 'Speichern tut nichts.' } })
    expect(sub.ok()).toBeTruthy()
    const { key, id } = (await sub.json()) as { key: string, id: number }

    const admin = await browser.newPage()
    await login(admin, 'keeper', info)
    await admin.goto(`/entwickler/tickets?t=${key}`)
    const drawer = admin.getByTestId('wish-drawer')
    await expect(drawer.getByTestId('wish-drawer-key')).toHaveText(key)
    // Übergang „Rückfrage stellen“: ohne Nachricht an die Person kein Speichern
    await drawer.getByTestId('ticket-transition-ask').click()
    await expect(drawer.getByTestId('ticket-move-error')).toContainText('braucht eine Nachricht')
    await expect(drawer.getByTestId('wish-save')).toBeDisabled()
    await drawer.getByTestId('wish-comment').fill('Welcher Knopf genau, auf welcher Seite?')
    await expect(drawer.getByTestId('wish-notify-line')).toContainText('Rückfrage an dich')
    await drawer.getByTestId('wish-save').click()
    await admin.getByRole('searchbox', { name: 'Suchen', exact: true }).fill(key)
    await expect(admin.getByTestId('wish-col-waiting').getByTestId('wish-card').filter({ hasText: key })).toContainText('WARTET')

    // Person: Dashboard und Ticket zeigen die Rückfrage
    await member.goto('/portal')
    await expect(member.getByTestId('dash-ticket-question').filter({ hasText: key })).toBeVisible()
    await member.goto(`/portal/feedback#${key}`)
    const mine = member.getByTestId('my-wish').filter({ hasText: title })
    await expect(mine.getByTestId('my-wish-waiting')).toBeVisible()
    await expect(mine.getByTestId('my-wish-question')).toBeVisible()
    await mine.getByTestId('my-wish-reply-body').fill('Der Speichern-Knopf in der Akte.')
    await mine.getByTestId('my-wish-reply-send').click()
    await expect(mine.getByTestId('my-wish-status')).toHaveText('In Arbeit')

    // Team: Ticket steht in „Antwort erhalten“, die Glocke ging an den, der gefragt hat
    await admin.reload()
    await admin.getByRole('searchbox', { name: 'Suchen', exact: true }).fill(key)
    await expect(admin.getByTestId('wish-col-replied').getByTestId('wish-card').filter({ hasText: key })).toContainText('ANTWORT')
    const inbox = (await (await admin.request.get('/api/notifications')).json()) as { items: { title: string }[] }
    expect(inbox.items.some(i => i.title.startsWith(`${key} `) && i.title.includes('Antwort von'))).toBe(true)
    expect((await admin.request.delete(`/api/admin/wishes/${id}`)).ok()).toBeTruthy()
  })
})

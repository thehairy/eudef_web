import { expect, test } from '@playwright/test'
import { hasDb, login, openNav, reset, who, actAs } from './support/login.ts'

test.describe('Zugang & Konto', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  // Nacheinander je Projekt: mehrere Tests nutzen dieselbe Testperson und setzen sie zurück
  test.describe.configure({ mode: 'default' })

  test('ohne Anmeldung führt jeder Portal-Link zum Login (ZK-14, ZK-01, ZK-08)', async ({ page }) => {
    await page.goto('/portal/konto')
    await expect(page).toHaveURL(/\/login\?redirect=(%2F|\/)portal(%2F|\/)konto$/)
    await expect(page.getByRole('heading', { name: 'Mit Discord anmelden' })).toBeVisible()
    // Nur Discord, kein Feld für E-Mail oder Passwort
    await expect(page.locator('input[type=email], input[type=password]')).toHaveCount(0)
    const remember = page.getByRole('checkbox', { name: 'Angemeldet bleiben' })
    await expect(remember).toBeChecked()
    await remember.click()
    await expect(remember).not.toBeChecked()
    await expect(page.getByRole('link', { name: 'Mit Discord anmelden' })).not.toHaveAttribute('href', /bleiben=1/)
  })

  test('Akte gefunden: „Bist du das?“ und „Ja“ verbindet fest (ZK-02)', async ({ page }, info) => {
    await reset('found', info)
    const { callsign } = who('found', info)
    await login(page, 'found', info)
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'Bist du das?' })).toBeVisible()
    const card = page.getByTestId('found-member')
    await expect(card).toContainText(callsign)
    await expect(card).toContainText('E2E-Gefreiter · Laufbahn E2E-Mannschaft · E2E-V-Soldat')
    await page.getByRole('button', { name: 'Ja, weiter zum Portal' }).click()
    await expect(page).toHaveURL(/\/portal$/)
    await expect(page.getByTestId('logged-in-as')).toContainText(callsign)

    // Beim nächsten Login fragt das Portal nicht mehr
    await openNav(page)
    await page.getByRole('button', { name: 'Abmelden' }).click()
    await expect(page).toHaveURL(/\/$/)
    await login(page, 'found', info)
    await expect(page).toHaveURL(/\/portal$/)
  })

  test('„Angemeldet bleiben“ setzt ein dauerhaftes Cookie, sonst endet es mit dem Browser (ZK-08)', async ({ page, context }, info) => {
    await reset('active', info)
    await login(page, 'active', info, { remember: false })
    let cookie = (await context.cookies()).find(c => c.name === 'eudef_session')
    expect(cookie?.expires).toBe(-1)
    expect(cookie?.httpOnly).toBe(true)
    await context.clearCookies({ name: 'eudef_session' })
    await login(page, 'active', info)
    cookie = (await context.cookies()).find(c => c.name === 'eudef_session')
    expect(cookie!.expires).toBeGreaterThan(Date.now() / 1000 + 29 * 24 * 3600)
  })

  test('Keine Akte: „Ich bin neu“ legt das Profil an, nicht freigeschaltet (ZK-04, ZK-09)', async ({ page }, info) => {
    await reset('newbie', info)
    await login(page, 'newbie', info)
    await expect(page.getByRole('heading', { name: 'Willkommen bei der EUDEF' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Ich bin schon Mitglied/ })).toBeVisible()
    await page.getByRole('button', { name: /Ich bin neu – Profil anlegen/ }).click()
    await expect(page).toHaveURL(/\/portal\/freischaltung$/)
    await expect(page.getByRole('heading', { name: 'Dein Profil ist noch nicht freigeschaltet' })).toBeVisible()
    const steps = page.getByRole('listitem').filter({ hasText: /Discord-Konto verbunden|Auf dem EUDEF-Discord|Kennenlernen & Techcheck|Mitglieder-Rolle auf Discord/ })
    await expect(steps).toHaveCount(4)
    await expect(page.getByRole('link', { name: 'Server beitreten' })).toBeVisible()
    // Nur das Profil, kein Portal
    await openNav(page)
    const nav = page.getByRole('navigation', { name: 'Portal' })
    await expect(nav.getByRole('link', { name: 'Mein Profil' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Missionen' })).toHaveCount(0)
    await page.goto('/portal/missionen')
    await expect(page).toHaveURL(/\/portal\/freischaltung$/)
  })

  test('„Ich bin schon Mitglied“: Callsign eingeben, Anfrage gesendet (ZK-05, ZK-06, ZK-11)', async ({ page }, info) => {
    await reset('claimer', info)
    await login(page, 'claimer', info)
    await page.getByRole('button', { name: /Ich bin schon Mitglied/ }).click()
    await expect(page.getByRole('heading', { name: 'Wie heißt du im Clan?' })).toBeVisible()
    await page.getByRole('button', { name: 'Zuordnung anfragen' }).click()
    await expect(page.getByText('Bitte gib dein Callsign ein.')).toBeVisible()
    await page.getByRole('textbox', { name: 'Callsign' }).fill('Altgedienter')
    await page.getByRole('button', { name: 'Zuordnung anfragen' }).click()
    await expect(page.getByRole('heading', { name: 'Zuordnung wird geprüft' })).toBeVisible()
    await expect(page.getByTestId('login-card')).toContainText('„Altgedienter“')
    await page.getByRole('link', { name: 'Zu deinem Profil' }).click()
    await expect(page).toHaveURL(/\/portal\/freischaltung$/)
    const box = page.getByTestId('claim-box')
    await expect(box).toContainText('ZUR BESTÄTIGUNG')
    await expect(box).toContainText('Zuordnung zu „Altgedienter“ angefragt')
    // Auch hier lässt sich die Anfrage ändern
    await box.getByRole('textbox').fill('Altgedienter-2')
    await box.getByRole('button', { name: 'Zuordnung anfragen' }).click()
    await expect(box).toContainText('Zuordnung zu „Altgedienter-2“ angefragt')
  })

  test('Abgebrochen: Discord gibt keine Freigabe (ZK-07)', async ({ page, context }) => {
    await actAs(context, 'deny')
    await page.goto('/login')
    await page.getByRole('link', { name: 'Mit Discord anmelden' }).click()
    await expect(page).toHaveURL(/\/login\?status=abgebrochen$/)
    await expect(page.getByRole('heading', { name: 'Das hat nicht geklappt' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Erneut versuchen' })).toBeVisible()
    await page.getByRole('link', { name: 'Zur Startseite' }).last().click()
    await expect(page).toHaveURL(/\/$/)
  })

  test('Entlassen: „Zugang gesperrt“ mit Datum und Grund, Kontoseite erreichbar (ZK-12, ZK-13)', async ({ page }, info) => {
    await reset('discharged', info)
    await login(page, 'discharged', info)
    await expect(page).toHaveURL(/\/portal\/gesperrt$/)
    const card = page.getByTestId('discharged')
    await expect(card).toContainText('ENTLASSEN · 30.11.2026')
    await expect(page.getByTestId('discharged-text')).toContainText('Vermerkter Grund: Längere Inaktivität ohne Abmeldung')
    await expect(page.getByText('Wende dich auf unserem Discord an die Kompanieführung.')).toBeVisible()
    await page.goto('/portal')
    await expect(page).toHaveURL(/\/portal\/gesperrt$/)
    await page.getByRole('link', { name: 'Meine Daten & Löschung' }).click()
    await expect(page).toHaveURL(/\/portal\/konto#datenschutz$/)
    await expect(page.getByText('MEINE DATEN · DSGVO-AUSKUNFT')).toBeVisible()
  })

  test('Mitglied ohne Mitglieder-Rolle: nur Profil, keine Zuordnung nötig', async ({ page }, info) => {
    await reset('norole', info)
    await login(page, 'norole', info)
    await expect(page).toHaveURL(/\/portal\/freischaltung$/)
    await expect(page.getByTestId('locked-profile')).toContainText('Deine Personalakte ist mit diesem Discord-Konto verbunden')
    await expect(page.getByTestId('claim-box')).toHaveCount(0)
    // „Freischaltung erneut prüfen“ ohne Bot: kurzer Umweg über Discord, Stand bleibt (ZK-10)
    await page.getByRole('button', { name: 'Freischaltung erneut prüfen' }).click()
    await expect(page).toHaveURL(/\/portal\/freischaltung$/)
    await expect(page.getByText(/Noch keine Mitglieder-Rolle gefunden · geprüft/)).toBeVisible()
  })

  test('Kontoseite über „Eingeloggt als“: Discord, Geräte, Protokoll, Benachrichtigungen, Akzent (ZK-15–ZK-19)', async ({ page }, info) => {
    const { discordId } = await reset('active', info)
    await login(page, 'active', info)
    await expect(page).toHaveURL(/\/portal$/)
    await openNav(page)
    await page.getByTestId('logged-in-as').getByRole('link', { name: 'Konto & Datenschutz' }).click()
    await expect(page).toHaveURL(/\/portal\/konto$/)

    await expect(page.getByTestId('discord-link')).toContainText(discordId)
    await expect(page.getByTestId('sessions')).toContainText('DIESES GERÄT')
    const log = page.getByTestId('login-log')
    await expect(log.getByRole('listitem')).toHaveCount(1)
    await expect(log).toContainText('127.0.0.1')

    const notify = page.getByRole('button', { name: 'Mein Slot' })
    await expect(notify).toHaveAttribute('aria-pressed', 'true')
    await notify.click()
    await expect(notify).toHaveAttribute('aria-pressed', 'false')

    await page.getByRole('button', { name: 'Oliv' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-accent', 'olive')
    await page.getByRole('button', { name: 'Liste' }).click()
    await expect(page.getByRole('button', { name: 'Liste' })).toHaveAttribute('aria-pressed', 'true')

    await page.reload()
    await expect(page.getByRole('button', { name: 'Mein Slot' })).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('html')).toHaveAttribute('data-accent', 'olive')
    await expect(page.getByRole('button', { name: 'Liste' })).toHaveAttribute('aria-pressed', 'true')
  })

  test('„Auf allen anderen Geräten abmelden“ beendet die anderen Sitzungen (ZK-16)', async ({ browser }, info) => {
    await reset('active', info)
    const other = await browser.newContext()
    const otherPage = await other.newPage()
    const mine = await browser.newContext()
    const page = await mine.newPage()
    try {
      await login(otherPage, 'active', info)
      await expect(otherPage).toHaveURL(/\/portal$/)
      await login(page, 'active', info)
      await page.goto('/portal/konto')
      await page.getByRole('button', { name: 'Auf allen anderen Geräten abmelden' }).click()
      await expect(page.getByRole('status')).toHaveText('Auf 1 anderem Gerät abgemeldet.')
      await otherPage.goto('/portal/konto')
      await expect(otherPage).toHaveURL(/\/login/)
      await page.reload()
      await expect(page).toHaveURL(/\/portal\/konto$/)
    }
    finally {
      await other.close()
      await mine.close()
    }
  })

  test('Seitenleiste zeigt die Menüpunkte für alle, ohne Rechte keine Verwaltung (NV-01)', async ({ page }, info) => {
    await reset('active', info)
    await login(page, 'active', info)
    await openNav(page)
    const nav = page.getByRole('navigation', { name: 'Portal' })
    for (const label of ['Dashboard', 'Missionen', 'Mitglieder', 'Organigramm', 'Mein Profil', 'Lexikon & Technik', 'Modset', 'Changelog']) {
      await expect(nav.getByRole('link', { name: new RegExp(`^[\\d.]+ ${label}$`) })).toBeVisible()
    }
    await expect(nav.getByRole('link', { name: 'Adminpanel' })).toHaveCount(0)
    await expect(nav.getByRole('link', { name: 'Meine Vorlagen' })).toHaveCount(0)
    await expect(nav.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
  })

  test('Landingpage zeigt „Zum Portal“, wenn angemeldet', async ({ page }, info) => {
    await reset('active', info)
    await login(page, 'active', info)
    await page.goto('/')
    await expect(page.getByRole('link', { name: 'Zum Portal' }).first()).toBeVisible()
    await expect(page.getByRole('link', { name: 'Member-Login' })).toHaveCount(0)
  })
})

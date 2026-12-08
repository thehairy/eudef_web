import { expect, type Page, test } from '@playwright/test'
import { variantOf } from './support/fixtures.ts'
import { hasDb, login, reset } from './support/login.ts'

/**
 * Entwicklerportal › 05 Fehlerprotokoll. Browser-Fehler kommen wie aus dem Client-Plugin über POST /api/errors (einmal
 * direkt, einmal als echter geworfener Fehler), erscheinen als Gruppe, der Drawer zeigt Stacktrace und Seite (nur Pfad),
 * Ignorieren / Behoben / Wieder öffnen wechseln den Stand, „BUG-Ticket anlegen“ legt ein Ticket im Wünsche-Board an.
 * Jede Meldung trägt ein eigenes Kennwort (nur Buchstaben, Ziffern fallen beim Gruppieren weg), damit sich Läufe und
 * die beiden Projekte (Desktop, Handy) nicht in die Quere kommen.
 */

const tagOf = (what: string, variant: number) =>
  `E2E-Probe ${what} ${variant === 1 ? 'desk' : 'mobil'} ${Date.now().toString(36).replace(/\d/g, d => 'qrstuvwxyz'[Number(d)]!)}`

/** Meldet einen Fehler wie das Client-Plugin; zweimal hintereinander, das zweite Mal fällt als Dublette weg */
async function reportTwice(page: Page, message: string) {
  return page.evaluate(async (msg) => {
    const body = JSON.stringify({
      name: 'TypeError',
      message: msg,
      stack: `TypeError: ${msg}\n    at probeHandler (http://127.0.0.1:3000/_nuxt/app/pages/portal/probe.vue:12:5)\n    at callWithErrorHandling (http://127.0.0.1:3000/_nuxt/node_modules/.vite/deps/vue.js:1:1)`,
      page: '/portal/e2e-probe/12?name=Muster#oben',
    })
    const send = () => fetch('/api/errors', { method: 'POST', headers: { 'content-type': 'application/json' }, body }).then(r => r.status)
    return [await send(), await send()]
  }, message)
}

test.describe('Entwicklerportal › Fehlerprotokoll', () => {
  test.skip(!hasDb, 'braucht DATABASE_URL')
  // Eine Person für alle Tests: nacheinander, sonst meldet reset() die anderen ab
  test.describe.configure({ mode: 'serial' })

  test('Browser-Fehler wird zur Gruppe; Drawer, Ignorieren, Behoben, Wieder öffnen', async ({ page }, info) => {
    const variant = variantOf(info.project.name)
    const tag = tagOf('Absturz', variant)
    const thrown = tagOf('Geworfen', variant)
    await reset('bughunter', info)
    await login(page, 'bughunter', info)
    await page.goto('/entwickler')

    expect(await reportTwice(page, tag)).toEqual([204, 204])
    // Echter Absturz: das Client-Plugin meldet ihn selbst
    await page.evaluate((msg) => {
      setTimeout(() => {
        throw new Error(msg)
      })
    }, thrown)
    await expect.poll(async () => {
      const res = await page.request.get('/api/dev/errors')
      const body = await res.json() as { groups: { title: string, source: string }[] }
      return body.groups.find(g => g.title.includes(thrown))?.source ?? null
    }).toBe('browser')

    await page.goto('/entwickler/fehler')
    await expect(page.getByRole('heading', { name: 'Fehlerprotokoll' })).toBeVisible()
    await expect(page.getByTestId('errors-stat-open')).toBeVisible()
    const row = page.getByTestId('errors-row').filter({ hasText: tag })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('Browser · /portal/e2e-probe/:id')
    await expect(row.getByTestId('errors-count')).toHaveText('1×')
    await expect(row.getByTestId('errors-fresh')).toHaveText('NEU SEIT #6')
    await expect(row.getByTestId('errors-state')).toHaveText('Offen')

    await row.click()
    await expect(page).toHaveURL(/[?&]g=\d+/)
    const drawer = page.getByTestId('errors-drawer')
    await expect(drawer.getByTestId('errors-drawer-title')).toContainText(tag)
    await expect(drawer.getByTestId('errors-drawer-count')).toHaveText('1×')
    await expect(drawer.getByTestId('errors-stack').locator('[data-kind="app"]').first()).toContainText('probeHandler')
    await expect(drawer.getByTestId('errors-stack').locator('[data-kind="dim"]').first()).toContainText('vue.js')
    await drawer.getByTestId('errors-tab-req').click()
    await expect(drawer.getByTestId('errors-pages')).toContainText('/portal/e2e-probe/12')
    await expect(drawer.getByTestId('errors-request')).not.toContainText('Muster')
    await expect(drawer.getByTestId('errors-request')).toContainText('wird nicht gespeichert')

    // Ignorieren → verschwindet aus „Offen“, steht unter „Ignoriert“
    await drawer.getByTestId('errors-ignore').click()
    await expect(drawer.getByTestId('errors-drawer-state')).toHaveText('Ignoriert')
    await drawer.getByRole('button', { name: 'Fehlergruppe schließen' }).click()
    await expect(drawer).toHaveCount(0)
    await expect(row).toHaveCount(0)
    await page.getByTestId('errors-filter-ignored').click()
    await expect(row).toHaveCount(1)
    await expect(row.getByTestId('errors-state')).toHaveText('Ignoriert')

    await row.click()
    await drawer.getByTestId('errors-unignore').click()
    await expect(drawer.getByTestId('errors-drawer-state')).toHaveText('Offen')
    await drawer.getByTestId('errors-fixed').click()
    await expect(drawer.getByTestId('errors-drawer-state')).toHaveText('Behoben')
    await expect(drawer.getByTestId('errors-drawer-changed')).toContainText('E2E-Fehlersucher')
    await drawer.getByTestId('errors-reopen').click()
    await expect(drawer.getByTestId('errors-drawer-state')).toHaveText('Offen')
    await page.keyboard.press('Escape')
    await expect(drawer).toHaveCount(0)

    // Seitenleiste: offene Gruppen als Zähler an 05 (nur breit)
    if (variant === 1) {
      const nav = page.getByRole('navigation', { name: 'Entwicklerportal-Navigation' })
      await expect(nav.getByRole('link', { name: /Fehlerprotokoll/ }).getByTestId('nav-count')).toHaveText(/^\d+$/)
    }

    // Übersicht: Kachel und „Neuer Fehler seit Deploy“
    await page.goto('/entwickler')
    await expect(page.getByTestId('dev-tile').filter({ hasText: 'Fehler 24 h' })).toContainText('offene')
    await expect(page.getByTestId('dev-todo').filter({ hasText: 'Neuer Fehler seit Deploy #6' }).first()).toBeVisible()
  })

  test('BUG-Ticket anlegen: vorausgefüllt, landet im Wünsche-Board', async ({ page }, info) => {
    const tag = tagOf('Ticket', variantOf(info.project.name))
    await reset('bughunter', info)
    await login(page, 'bughunter', info)
    await page.goto('/entwickler')
    expect(await reportTwice(page, tag)).toEqual([204, 204])

    await page.goto('/entwickler/fehler')
    const row = page.getByTestId('errors-row').filter({ hasText: tag })
    await row.click()
    const drawer = page.getByTestId('errors-drawer')
    await drawer.getByTestId('errors-bug-open').click()
    const dialog = page.getByTestId('errors-bug-dialog')
    await expect(dialog.getByTestId('errors-bug-title')).toHaveValue(new RegExp(tag))
    await expect(dialog.getByTestId('errors-bug-body')).toHaveValue(/1× seit .*1 Person\./)
    await expect(dialog.getByTestId('errors-bug-body')).toHaveValue(/Ort: Browser · \/portal\/e2e-probe\/:id/)
    await expect(dialog.getByTestId('errors-bug-body')).toHaveValue(/\/entwickler\/fehler\?g=\d+/)
    await dialog.getByTestId('errors-bug-submit').click()
    await expect(dialog).toHaveCount(0)

    await expect(drawer.getByTestId('errors-drawer-state')).toHaveText('Ticket')
    const chip = drawer.getByTestId('errors-drawer-ticket')
    await expect(chip).toHaveText(/^BUG-\d+ · Neu$/)
    const key = (await chip.textContent())!.split('·')[0]!.trim()
    await expect(drawer.getByTestId('errors-bug-open')).toHaveCount(0)
    // Mit Ticket verlässt die Gruppe den Filter „Offen“ (eigener Filter „Mit Ticket“)
    await expect(row).toHaveCount(0)

    await drawer.getByTestId('errors-ticket-open').click()
    await expect(page).toHaveURL(new RegExp(`/portal/admin/wuensche\\?t=${key}`))
    const wish = page.getByTestId('wish-drawer')
    await expect(wish.getByTestId('wish-drawer-key')).toHaveText(key)
    await expect(wish).toContainText(tag)
    await expect(wish).toContainText('/entwickler/fehler?g=')
  })

  test('Mitglieder ohne Superuser sehen nichts, dürfen aber melden; zu große oder kaputte Meldungen nicht', async ({ page }, info) => {
    await reset('bugwatcher', info)
    await login(page, 'bugwatcher', info)
    expect((await page.request.get('/api/dev/errors')).status()).toBe(403)
    expect((await page.request.get('/api/dev/errors/1')).status()).toBe(403)
    expect((await page.request.post('/api/dev/errors/1', { data: { op: 'ignore' } })).status()).toBe(403)
    const ok = await page.request.post('/api/errors', { data: { name: 'Error', message: tagOf('Mitglied', variantOf(info.project.name)), page: '/portal' } })
    expect(ok.status()).toBe(204)
    const big = await page.request.post('/api/errors', { data: { message: 'x', stack: 'y'.repeat(20_000) } })
    expect(big.status()).toBe(413)
    const broken = await page.request.post('/api/errors', { headers: { 'content-type': 'application/json' }, data: '{kaputt' })
    expect(broken.status()).toBe(400)
    // 400er sind keine Fehler: angenommen, aber nicht gespeichert
    const status = await page.request.post('/api/errors', { data: { message: 'Not Found', statusCode: 404 } })
    expect(status.status()).toBe(204)
  })
})

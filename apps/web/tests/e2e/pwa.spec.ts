import { expect, test } from '@playwright/test'
import { eq, schema as s } from '@eudef/db'
import { hasDb, login, reset } from './support/login.ts'
import { openDb } from './support/seed.ts'

/*
 * Portal als App (PWA): Manifest, Service Worker und die Karte „App & Push“ im Konto. Ein echtes Push-Abo braucht den
 * Push-Dienst des Browsers (Google), den es im Test nicht gibt; das Abo wird deshalb direkt über die API angelegt.
 */
test.describe('Portal als App', () => {
  // Beide Konto-Tests nutzen die Testperson „pusher“; reset() meldet sie ab, deshalb nacheinander
  test.describe.configure({ mode: 'serial' })

  test('Manifest, Symbole und Service Worker', async ({ page, request }) => {
    await page.goto('/')
    const href = await page.locator('link[rel="manifest"]').getAttribute('href')
    expect(href).toBe('/manifest.webmanifest')
    const manifest = await (await request.get(href!)).json() as { start_url: string, display: string, icons: { src: string, purpose: string }[] }
    expect(manifest).toMatchObject({ start_url: '/portal', display: 'standalone' })
    expect(manifest.icons.some(i => i.purpose === 'maskable')).toBe(true)
    // Apache (auch hinter Plesk/netcup) leitet /icons/ global auf seine eigenen Symbole um: dort wären unsere Bilder 404
    // und Chrome auf Android verweigert die Installation („Diese App kann nicht installiert werden“).
    expect(manifest.icons.filter(i => i.src.startsWith('/icons/')), 'kein /icons/-Pfad').toEqual([])
    for (const icon of [...manifest.icons.map(i => i.src), '/apple-touch-icon.png', '/app-icons/badge-96.png', '/offline.html']) {
      expect((await request.get(icon)).status(), icon).toBe(200)
    }
    expect(await page.locator('meta[name="apple-mobile-web-app-capable"]').getAttribute('content')).toBe('yes')
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
    expect(scope).toMatch(/\/$/)
  })

  test('Konto: Push-Karte mit Geräteliste, Gerät entfernen', async ({ page }, info) => {
    test.skip(!hasDb, 'braucht DATABASE_URL')
    const me = await reset('pusher', info)
    const { db, pool } = openDb((process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL)!)
    try {
      await db.delete(s.pushSubscription).where(eq(s.pushSubscription.memberId, me.memberId!))
    }
    finally {
      await pool.end()
    }
    await login(page, 'pusher', info)
    await page.goto('/portal/konto')
    const card = page.getByTestId('push-settings')
    await expect(card).toBeVisible()
    await expect(card).toContainText('Push-Benachrichtigungen')
    // Schalter „Aus“; die Headless-Shell in der CI verweigert Benachrichtigungen grundsätzlich, dann steht dort der Hinweis
    const blocked = await page.evaluate(() => Notification.permission === 'denied')
    if (blocked) await expect(card.getByTestId('push-blocked')).toBeVisible()
    else await expect(card.getByTestId('push-toggle')).toHaveText('Aus')

    // Abo eines anderen Geräts (wie es der Browser beim Einschalten schickt)
    const res = await page.request.post('/api/push/subscribe', {
      data: { endpoint: `https://fcm.googleapis.com/fcm/send/e2e-${info.project.name}`, keys: { p256dh: 'BPx1234567890abcdefghijklmnopqrstuvwxyz_-', auth: 'auth-1234567890' } },
    })
    expect(res.ok()).toBe(true)
    const bad = await page.request.post('/api/push/subscribe', { data: { endpoint: 'https://127.0.0.1/x', keys: { p256dh: 'abc', auth: 'abc' } } })
    expect(bad.status()).toBe(400)

    await page.reload()
    const devices = card.getByTestId('push-devices')
    await expect(devices).toContainText('Push an auf 1 Gerät')
    await devices.getByRole('button', { name: 'Entfernen' }).click()
    await expect(devices).toBeHidden()
  })

  /*
   * BUG-15: Am Handy blieb der Schalter grau, ohne Meldung. Die Browser-Schritte werden hier nachgestellt
   * (Abfrage geschlossen, Push-Dienst verweigert); der Schalter muss wieder frei sein und die Karte den Grund zeigen.
   */
  test('Push einschalten: Fehler sichtbar statt grauer Schalter', async ({ page }, info) => {
    test.skip(!hasDb, 'braucht DATABASE_URL')
    await reset('pusher', info)
    await page.addInitScript(() => {
      const w = window as unknown as { __perm: NotificationPermission }
      w.__perm = 'default'
      Object.defineProperty(Notification, 'permission', { get: () => 'default', configurable: true })
      Notification.requestPermission = async () => w.__perm
      PushManager.prototype.getSubscription = async () => null
      PushManager.prototype.subscribe = async () => {
        throw new DOMException('Registration failed - push service error', 'AbortError')
      }
    })
    await login(page, 'pusher', info)
    await page.goto('/portal/konto')
    const card = page.getByTestId('push-settings')
    const toggle = card.getByTestId('push-toggle')
    await expect(toggle).toHaveText('Aus')

    await toggle.click()
    await expect(card.getByTestId('push-error')).toContainText('ohne Benachrichtigungen zu erlauben')
    await expect(toggle).toBeEnabled()

    await page.evaluate(() => {
      (window as unknown as { __perm: NotificationPermission }).__perm = 'granted'
    })
    await toggle.click()
    await expect(card.getByTestId('push-error')).toContainText('kein Push-Abo anlegen (AbortError')
    await expect(toggle).toBeEnabled()
    await expect(toggle).toHaveText('Aus')
  })
})

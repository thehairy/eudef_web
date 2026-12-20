/*
 * Service Worker des EUDEF-Portals (Portal als App, PWA).
 * - Push: zeigt Benachrichtigungen aus der Glocke an (Inhalt kommt von server/lib/push.ts: title, body, url, tag);
 *   ein Tipp öffnet die passende Portalseite bzw. holt ein offenes Fenster nach vorn.
 * - Offline: Seitenaufrufe gehen immer ans Netz; nur wenn das fehlschlägt, kommt die Seite /offline.html.
 *   Sonst wird nichts zwischengespeichert, damit nach einem Update nie alte Stände hängen bleiben.
 * - Symbole liegen unter /app-icons/, nicht /icons/: Apache (netcup/Plesk) belegt /icons/ global mit eigenen Bildern.
 */
const OFFLINE_CACHE = 'eudef-offline-v4'
const OFFLINE_URL = '/offline.html'

self.addEventListener('install', (event) => {
  // Schlägt das Vorladen der Offline-Seite fehl (z. B. Funkloch beim ersten Öffnen am Handy), darf die Installation
  // trotzdem nicht scheitern: sonst wird der Worker nie aktiv und Push lässt sich nicht einschalten (BUG-15).
  event.waitUntil(caches.open(OFFLINE_CACHE)
    .then(c => c.addAll([OFFLINE_URL, '/app-icons/icon-192.png']))
    .catch(e => console.warn('[sw] Offline-Seite nicht vorgeladen:', e))
    .then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== OFFLINE_CACHE) await caches.delete(key)
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(fetch(event.request).catch(async () => (await caches.match(OFFLINE_URL)) ?? Response.error()))
})

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  }
  catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'EUDEF Einsatzportal'
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || '',
    icon: '/app-icons/icon-192.png',
    badge: '/app-icons/badge-96.png',
    tag: data.tag || undefined,
    lang: 'de',
    data: { url: data.url || '/portal/benachrichtigungen' },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL(event.notification.data?.url || '/portal', self.location.origin)
  if (target.origin !== self.location.origin) return
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      if (new URL(client.url).origin !== target.origin) continue
      await client.focus()
      if ('navigate' in client) {
        try {
          await client.navigate(target.href)
          return
        }
        catch { /* z. B. nicht kontrolliert: unten neu öffnen */ }
      }
    }
    await self.clients.openWindow(target.href)
  })())
})

/**
 * Portal als App (PWA): Service Worker anmelden (public/sw.js, für Push und die Offline-Seite) und das Angebot
 * „App installieren“ des Browsers (Chrome, Edge, Android) für den Knopf im Konto festhalten. iOS kennt das Angebot
 * nicht: Dort installiert man über Teilen → „Zum Home-Bildschirm“.
 */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export default defineNuxtPlugin(() => {
  const installPrompt = useState<InstallPromptEvent | null>('pwa-install', () => null)
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    installPrompt.value = e as InstallPromptEvent
  })
  window.addEventListener('appinstalled', () => {
    installPrompt.value = null
  })
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(e => console.warn('[pwa] Service Worker:', e))
  }
})

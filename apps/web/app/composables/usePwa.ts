/**
 * Portal als App: Installation und Web-Push auf diesem Gerät (Konto → „App & Push“, server/lib/push.ts).
 * iPhone/iPad: Push gibt es nur in der Web-App vom Home-Bildschirm (ab iOS 16.4), nicht im Safari-Tab.
 */
import { apiError } from '~/utils/format'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type PushSupport = 'ok' | 'ios-browser' | 'unsupported' | 'insecure'

export function isIos(): boolean {
  if (!import.meta.client) return false
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
}

export function isStandalone(): boolean {
  if (!import.meta.client) return false
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export function pushSupport(): PushSupport {
  if (!import.meta.client) return 'unsupported'
  if (!window.isSecureContext) return 'insecure'
  const ok = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (ok) return 'ok'
  return isIos() && !isStandalone() ? 'ios-browser' : 'unsupported'
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(padded)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

function sameKey(sub: PushSubscription, publicKey: string): boolean {
  const key = sub.options?.applicationServerKey
  if (!key) return true
  const a = new Uint8Array(key)
  const b = urlBase64ToUint8Array(publicKey)
  return a.length === b.length && a.every((v, i) => v === b[i])
}

/**
 * Fehler beim Einschalten mit dem Schritt, an dem es hing. Die Meldung ist für Mitglieder gedacht und erscheint
 * sichtbar in der Karte (BUG-15: auf dem Handy blieb der Knopf grau, weil ein Schritt nie fertig wurde).
 */
export class PushSetupError extends Error {
  constructor(readonly step: 'permission' | 'worker' | 'subscribe' | 'server', message: string) {
    super(message)
    this.name = 'PushSetupError'
  }
}

/** Promise mit Zeitlimit: Browser-Schritte wie serviceWorker.ready oder pushManager.subscribe können ewig hängen */
function within<T>(p: Promise<T>, ms: number, onTimeout: () => Error): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(onTimeout()), ms)
  })
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer))
}

function browserReason(e: unknown): string {
  const err = e as { name?: string, message?: string }
  return [err.name, err.message].filter(Boolean).join(': ') || String(e)
}

/**
 * Registrierung mit aktivem Service Worker. Ist schon einer aktiv, wird nicht auf serviceWorker.ready gewartet;
 * sonst höchstens `ms` lang (ready wird nie fertig, wenn der Worker nicht installiert werden konnte).
 */
async function registration(ms = 15_000): Promise<ServiceWorkerRegistration> {
  let reg = await navigator.serviceWorker.getRegistration('/')
  reg ??= await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  if (reg.active) return reg
  if (!reg.installing && !reg.waiting) await reg.update().catch(() => {})
  return within(navigator.serviceWorker.ready, ms, () => new PushSetupError('worker',
    'Der Hintergrunddienst des Portals (Service Worker) startet nicht. Schließe die App bzw. den Tab ganz, öffne das Portal neu und versuche es noch einmal.'))
}

async function sendToServer(sub: PushSubscription) {
  const json = sub.toJSON()
  await $fetch('/api/push/subscribe', { method: 'POST', body: { endpoint: json.endpoint, keys: json.keys } })
}

export function usePwa() {
  const installPrompt = useState<InstallPromptEvent | null>('pwa-install', () => null)

  /** Abo dieses Geräts, falls vorhanden */
  async function currentSubscription(): Promise<PushSubscription | null> {
    if (pushSupport() !== 'ok') return null
    return within((await registration(5_000)).pushManager.getSubscription(), 5_000, () => new Error('getSubscription hängt'))
  }

  /**
   * Einschalten: Erlaubnis erfragen (muss direkt aus dem Tipp heraus passieren, sonst verweigern iOS und Android die
   * Abfrage), abonnieren, beim Server speichern. Jeder Schritt hat ein Zeitlimit und wirft PushSetupError mit einer
   * verständlichen Meldung, statt still zu hängen.
   */
  async function enable(publicKey: string): Promise<'ok' | 'denied' | 'dismissed'> {
    // Kein await davor: die Abfrage muss im selben Tipp starten
    const asked = Notification.requestPermission()
    const permission = await within(asked, 90_000, () => new PushSetupError('permission',
      'Die Abfrage für Benachrichtigungen kam nicht zurück. Prüfe in den Geräte-Einstellungen, ob die App bzw. der Browser Mitteilungen senden darf, und versuche es dann noch einmal.'))
    if (permission === 'denied') return 'denied'
    if (permission !== 'granted') return 'dismissed'

    const reg = await registration()
    let sub = await within(reg.pushManager.getSubscription(), 10_000, () => new PushSetupError('subscribe', 'Der Browser antwortet nicht (Push-Abo lesen).'))
    if (sub && !sameKey(sub, publicKey)) {
      await sub.unsubscribe().catch(() => {})
      sub = null
    }
    if (!sub) {
      try {
        sub = await within(
          reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }),
          30_000,
          () => new PushSetupError('subscribe', 'Der Push-Dienst des Geräts antwortet nicht. Android braucht dafür die Google-Play-Dienste; prüfe auch Datensparmodus/Akku-Optimierung und versuche es noch einmal.'),
        )
      }
      catch (e) {
        if (e instanceof PushSetupError) throw e
        throw new PushSetupError('subscribe', `Der Browser konnte kein Push-Abo anlegen (${browserReason(e)}).`)
      }
    }
    try {
      await sendToServer(sub)
    }
    catch (e) {
      throw new PushSetupError('server', `Das Portal hat das Abo nicht gespeichert: ${apiError(e).message}`)
    }
    return 'ok'
  }

  async function disable() {
    const sub = await currentSubscription()
    if (!sub) return
    await $fetch('/api/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {})
    await sub.unsubscribe()
  }

  /**
   * Beim Öffnen des Portals (einmal je Sitzung): ein bestehendes Abo dem Server erneut melden. So bleibt es nach
   * einem Wechsel des Kontos auf dem Gerät, einem neuen Server-Schlüssel oder einem vom Dienst erneuerten Abo aktuell.
   */
  async function sync() {
    if (pushSupport() !== 'ok' || Notification.permission !== 'granted') return
    if (sessionStorage.getItem('eudef-push-sync')) return
    sessionStorage.setItem('eudef-push-sync', '1')
    try {
      const sub = await currentSubscription()
      if (!sub) return
      const { publicKey } = await $fetch<{ publicKey: string | null }>('/api/push')
      if (!publicKey) return
      if (sameKey(sub, publicKey)) await sendToServer(sub)
      else await enable(publicKey)
    }
    catch (e) {
      console.warn('[pwa] Push-Abo auffrischen:', e)
    }
  }

  async function install(): Promise<boolean> {
    const e = installPrompt.value
    if (!e) return false
    await e.prompt()
    const { outcome } = await e.userChoice
    installPrompt.value = null
    return outcome === 'accepted'
  }

  return { installPrompt, currentSubscription, enable, disable, sync, install }
}

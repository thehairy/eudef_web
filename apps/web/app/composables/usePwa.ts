/**
 * Portal als App: Installation und Web-Push auf diesem Gerät (Konto → „App & Push“, server/lib/push.ts).
 * iPhone/iPad: Push gibt es nur in der Web-App vom Home-Bildschirm (ab iOS 16.4), nicht im Safari-Tab.
 */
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

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/')
  if (!existing) await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  return navigator.serviceWorker.ready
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
    return (await registration()).pushManager.getSubscription()
  }

  /** Einschalten: Erlaubnis erfragen (muss aus einem Tipp heraus passieren), abonnieren, beim Server speichern */
  async function enable(publicKey: string): Promise<'ok' | 'denied'> {
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') return 'denied'
    const reg = await registration()
    let sub = await reg.pushManager.getSubscription()
    if (sub && !sameKey(sub, publicKey)) {
      await sub.unsubscribe()
      sub = null
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) })
    await sendToServer(sub)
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

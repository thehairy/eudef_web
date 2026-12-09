/*
 * Online-Status im Portal: Das offene Fenster meldet sich jede Minute beim Server und sagt dabei,
 * ob in den letzten fünf Minuten Maus, Tastatur oder Touch benutzt wurden (sonst gelb = abwesend).
 * Kommt nach einer Pause wieder eine Eingabe, meldet es sich sofort (gelb → grün ohne Wartezeit).
 * Regeln und Zeiten: @eudef/domain presence.ts. Läuft einmal im Portal-Layout.
 *
 * Für Entwicklerportal › 11 Im Portal schickt der Herzschlag zusätzlich: Seite (ohne Abfrage) und offene Reiter,
 * ob gerade getippt wird, Gerät/Browser/System (nur diese Wörter, nicht der Kennstring), Fenstergröße, App ja/nein,
 * Stand des Tabs und wie viele Abstürze er gemeldet hat. Beim Seiten- oder Reiterwechsel meldet er sich sofort.
 * Antwortet der Server mit `reload`, bittet ein Hinweis darum, die Seite neu zu laden (nie während man tippt).
 */
import { PRESENCE_HEARTBEAT_MS, PRESENCE_IDLE_MS, PRESENCE_ROUTE_DEBOUNCE_MS, PRESENCE_TYPING_MS, presenceDevice } from '@eudef/domain'
import { reportedErrors } from '~/utils/error-count'

const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const

/** Zufällige Kennung dieses Tabs; bleibt beim Neuladen (sessionStorage), ein neuer Tab bekommt eine neue */
function clientId(): string {
  try {
    const have = sessionStorage.getItem('eudef-presence-client')
    if (have) return have
    const id = crypto.randomUUID()
    sessionStorage.setItem('eudef-presence-client', id)
    return id
  }
  catch {
    return `t-${Math.random().toString(36).slice(2, 14)}`
  }
}

export function usePresenceHeartbeat() {
  const { me } = useAuth()
  const route = useRoute()
  const tabs = usePresenceTabs()
  const toast = useToast()
  const build = String(useRuntimeConfig().app.buildId ?? '')
  let lastInput = Date.now()
  let lastKey = 0
  let reportedActive: boolean | null = null
  let reportedTyping = false
  let timer: ReturnType<typeof setInterval> | undefined
  let soon: ReturnType<typeof setTimeout> | undefined
  let client = ''
  let reloadAsked = false

  function typingNow() {
    return isTyping() && Date.now() - lastKey < PRESENCE_TYPING_MS
  }

  function describe() {
    const touch = (navigator.maxTouchPoints ?? 0) > 0
    const dev = presenceDevice(navigator.userAgent, touch, window.innerWidth)
    return {
      client,
      path: route.path,
      tab: tabs.value.map(t => t.label).filter(Boolean).join(' › ') || null,
      typing: typingNow(),
      ...dev,
      viewport: `${Math.round(window.innerWidth)}×${Math.round(window.innerHeight)}`,
      app: !!window.matchMedia?.('(display-mode: standalone)').matches,
      build,
      errors: reportedErrors(),
    }
  }

  function askReload() {
    if (reloadAsked) return
    reloadAsked = true
    toast.add({
      title: 'Neue Version des Portals',
      description: 'Bitte die Seite neu laden, damit alles wie vorgesehen funktioniert.',
      color: 'primary',
      duration: 0,
      actions: [{ label: 'Neu laden', onClick: () => location.reload() }],
    })
  }

  async function beat() {
    if (me.value?.state !== 'member') return
    // Als Mitglied ansehen (08): kein Online-Status, weder für das Mitglied noch für den Superuser
    if (me.value.viewAs) return
    clearTimeout(soon)
    const active = Date.now() - lastInput < PRESENCE_IDLE_MS
    const changed = reportedActive !== active
    reportedActive = active
    const body = { active, ...describe() }
    reportedTyping = body.typing
    try {
      const res = await $fetch('/api/presence', { method: 'POST', body })
      // Eigener Punkt in Dashboard und Mitgliederliste sofort aktuell, nicht erst beim nächsten Nachladen
      if (changed) await refreshNuxtData('portal-presence')
      if (res.reload && !typingNow()) askReload()
    }
    catch {
      // Abgelaufene Sitzung oder kurz kein Netz: nächster Takt versucht es wieder
    }
  }

  /** Seiten- oder Reiterwechsel, Tippen beginnt/endet: kurz sammeln, dann melden */
  function beatSoon() {
    clearTimeout(soon)
    soon = setTimeout(() => void beat(), PRESENCE_ROUTE_DEBOUNCE_MS)
  }

  function onInput(e: Event) {
    lastInput = Date.now()
    if (e.type === 'keydown' && isTyping()) {
      lastKey = lastInput
      if (!reportedTyping) beatSoon()
    }
    if (reportedActive === false) void beat()
  }

  function onFocusOut() {
    if (reportedTyping) beatSoon()
  }

  function onVisible() {
    if (document.visibilityState === 'visible') void beat()
  }

  watch(() => route.path, beatSoon)
  watch(() => tabs.value.map(t => t.label).join('|'), beatSoon)

  onMounted(() => {
    client = clientId()
    for (const e of INPUT_EVENTS) window.addEventListener(e, onInput, { passive: true, capture: true })
    document.addEventListener('visibilitychange', onVisible)
    document.addEventListener('focusout', onFocusOut)
    timer = setInterval(() => void beat(), PRESENCE_HEARTBEAT_MS)
    void beat()
  })
  onBeforeUnmount(() => {
    for (const e of INPUT_EVENTS) window.removeEventListener(e, onInput, { capture: true })
    document.removeEventListener('visibilitychange', onVisible)
    document.removeEventListener('focusout', onFocusOut)
    clearInterval(timer)
    clearTimeout(soon)
  })
}

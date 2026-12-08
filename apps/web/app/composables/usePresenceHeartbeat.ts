/*
 * Online-Status im Portal: Das offene Fenster meldet sich jede Minute beim Server und sagt dabei,
 * ob in den letzten fünf Minuten Maus, Tastatur oder Touch benutzt wurden (sonst gelb = abwesend).
 * Kommt nach einer Pause wieder eine Eingabe, meldet es sich sofort (gelb → grün ohne Wartezeit).
 * Regeln und Zeiten: @eudef/domain presence.ts. Läuft einmal im Portal-Layout.
 */
import { PRESENCE_HEARTBEAT_MS, PRESENCE_IDLE_MS } from '@eudef/domain'

const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const

export function usePresenceHeartbeat() {
  const { me } = useAuth()
  let lastInput = Date.now()
  let reportedActive: boolean | null = null
  let timer: ReturnType<typeof setInterval> | undefined

  async function beat() {
    if (me.value?.state !== 'member') return
    // Als Mitglied ansehen (08): kein Online-Status, weder für das Mitglied noch für den Superuser
    if (me.value.viewAs) return
    const active = Date.now() - lastInput < PRESENCE_IDLE_MS
    const changed = reportedActive !== active
    reportedActive = active
    try {
      await $fetch('/api/presence', { method: 'POST', body: { active } })
      // Eigener Punkt in Dashboard und Mitgliederliste sofort aktuell, nicht erst beim nächsten Nachladen
      if (changed) await refreshNuxtData('portal-presence')
    }
    catch {
      // Abgelaufene Sitzung oder kurz kein Netz: nächster Takt versucht es wieder
    }
  }

  function onInput() {
    lastInput = Date.now()
    if (reportedActive === false) void beat()
  }

  function onVisible() {
    if (document.visibilityState === 'visible') void beat()
  }

  onMounted(() => {
    for (const e of INPUT_EVENTS) window.addEventListener(e, onInput, { passive: true, capture: true })
    document.addEventListener('visibilitychange', onVisible)
    timer = setInterval(() => void beat(), PRESENCE_HEARTBEAT_MS)
    void beat()
  })
  onBeforeUnmount(() => {
    for (const e of INPUT_EVENTS) window.removeEventListener(e, onInput, { capture: true })
    document.removeEventListener('visibilitychange', onVisible)
    clearInterval(timer)
  })
}

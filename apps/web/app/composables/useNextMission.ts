/*
 * Nächster Einsatz und Countdown wie in der Demo (Seitenkopf „Nächster Einsatz in“, Dashboard-Karten).
 * Quelle sind die Missionen aus Sicht des angemeldeten Mitglieds (/api/missions, ohne Server-Cache), damit
 * eigene Rückmeldung und Slot mitkommen. Die Uhr läuft erst im Browser, damit Server- und Browser-HTML gleich bleiben.
 *
 * Aktuell halten (Rückmeldung 05.12.2026: neue Missionen erst nach hartem Refresh): Der Seitenkopf jeder
 * Portalseite nutzt denselben Schlüssel. Ohne Nachladen behielte Nuxt die Daten vom ersten Seitenaufruf, solange
 * eine Seite sie noch verwendet. Deshalb lädt jede neu angezeigte Seite nach, ebenso beim Zurückkehren in den Tab
 * und, mit `poll`, regelmäßig im Hintergrund.
 */
import { LIVE_POLL_SLOW_MS } from '@eudef/domain'

export function useNextMission(opts: { poll?: number, live?: boolean } = {}) {
  // Nur Mitglieder sehen Missionen; Seiten für Anwärter ohne Freischaltung und Gesperrte zeigen keinen Countdown
  const { me } = useAuth()
  const member = me.value?.state === 'member'
  const { data, refresh: load, status } = useFetch('/api/missions', {
    key: 'portal-missions',
    immediate: member,
    dedupe: 'defer',
    default: () => ({ upcoming: [], waiting: [], past: [], pastTotal: 0, canCreate: false }),
  })
  const now = useState<number | null>('countdown-now', () => null)
  let timer: ReturnType<typeof setInterval> | undefined
  let poller: ReturnType<typeof setInterval> | undefined
  const refresh = () => (member ? load() : Promise.resolve())
  const reload = () => {
    if (document.visibilityState === 'visible') void refresh()
  }
  // Live-Aktualisierung (Dashboard): neue Missionen, Anmeldungen und Slots ohne Neuladen
  if (opts.live && member) useLiveRefresh(['missions'], () => load(), { interval: LIVE_POLL_SLOW_MS })
  onMounted(() => {
    // Beim ersten Laden kommen die Daten frisch vom Server; danach (Seitenwechsel im Portal) nachladen
    if (status.value === 'success' && !useNuxtApp().isHydrating) void refresh()
    now.value = Date.now()
    timer = setInterval(() => (now.value = Date.now()), 1000)
    document.addEventListener('visibilitychange', reload)
    if (opts.poll) poller = setInterval(reload, opts.poll)
  })
  onBeforeUnmount(() => {
    clearInterval(timer)
    clearInterval(poller)
    document.removeEventListener('visibilitychange', reload)
  })

  // Laufende Missionen zählen nicht mehr als „anstehend“
  const upcoming = computed(() => (data.value?.upcoming ?? []).filter(m => now.value === null || new Date(m.startsAt).getTime() > now.value))
  const next = computed(() => upcoming.value[0] ?? null)
  const pad = (n: number) => String(n).padStart(2, '0')
  const parts = computed(() => {
    if (!next.value || now.value === null) return null
    const diff = Math.max(0, new Date(next.value.startsAt).getTime() - now.value)
    return { d: Math.floor(diff / 864e5), h: Math.floor(diff / 36e5) % 24, m: Math.floor(diff / 6e4) % 60, s: Math.floor(diff / 1e3) % 60 }
  })
  const short = computed(() => (parts.value ? `${parts.value.d}T ${pad(parts.value.h)}:${pad(parts.value.m)}:${pad(parts.value.s)}` : '–'))
  const tiles = computed(() => {
    const p = parts.value
    return [{ v: p ? pad(p.d) : '--', l: 'TAGE' }, { v: p ? pad(p.h) : '--', l: 'STD' }, { v: p ? pad(p.m) : '--', l: 'MIN' }, { v: p ? pad(p.s) : '--', l: 'SEK' }]
  })
  /** Alle veröffentlichten inkl. laufender und vorbei ohne AAR (Dashboard „Jetzt“) */
  const all = computed(() => data.value?.upcoming ?? [])
  return { upcoming, next, short, tiles, refresh, all, now }
}

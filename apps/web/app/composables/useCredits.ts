/*
 * Punkteshop: Kontostand der angemeldeten Person (Kopfleiste neben der Glocke, Kontoauszug). Ein gemeinsamer Schlüssel,
 * damit Kopfleiste und Seiten denselben Stand zeigen. Nur mit dem Feature-Schalter shop.credits; lädt beim Seitenwechsel
 * und alle zwei Minuten im Hintergrund nach.
 */
export interface CreditsSummary {
  currency: string
  enabled: boolean
  account: boolean
  balance: number
  held: number
  available: number
  /** Reiter „Festgeld“ in Meine Bibliothek zeigen */
  deposits: boolean
}

const POLL_MS = 120_000

export function useCredits(opts: { poll?: boolean } = {}) {
  const on = useFeature('shop.credits')
  const { me } = useAuth()
  const member = computed(() => me.value?.state === 'member')
  const { data, refresh: load, status } = useFetch<CreditsSummary | null>('/api/credits/summary', {
    key: 'credits-summary',
    immediate: on.value && member.value,
    dedupe: 'defer',
    default: () => null,
  })
  const refresh = () => (on.value && member.value ? load() : Promise.resolve())
  if (opts.poll) {
    let timer: ReturnType<typeof setInterval> | undefined
    const reload = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const route = useRoute()
    watch(() => route.path, () => void refresh())
    onMounted(() => {
      if (status.value === 'success' && !useNuxtApp().isHydrating) void refresh()
      document.addEventListener('visibilitychange', reload)
      timer = setInterval(reload, POLL_MS)
    })
    onBeforeUnmount(() => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', reload)
    })
  }
  return { on, summary: data, refresh }
}

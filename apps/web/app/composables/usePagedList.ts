/**
 * Lange Admin-Listen seitenweise (Katalog: Karten, Fahrzeuge, Loadouts, DLCs, Funkgeräte): Suche über alle Seiten,
 * höchstens `per` Einträge je Seite. `reveal` springt nach dem Anlegen auf die Seite des neuen Eintrags und hebt ihn
 * kurz hervor (`flash`). Beim Neuladen beginnt jede Liste auf Seite 1.
 */
export function usePagedList<T extends { id: number }>(items: () => readonly T[], per: number, text: (x: T) => string, extra?: (x: T) => boolean) {
  const q = ref('')
  const page = ref(1)
  const flash = ref<number | null>(null)
  const hits = computed(() => {
    const t = q.value.trim().toLowerCase()
    return items().filter(x => (!extra || extra(x)) && (!t || text(x).toLowerCase().includes(t)))
  })
  const pages = computed(() => Math.max(1, Math.ceil(hits.value.length / per)))
  const current = computed(() => Math.min(page.value, pages.value))
  const from = computed(() => (current.value - 1) * per)
  const shown = computed(() => hits.value.slice(from.value, from.value + per))
  const filtered = computed(() => hits.value.length !== items().length)
  watch(q, () => {
    page.value = 1
  })
  let timer: ReturnType<typeof setTimeout> | undefined
  /** Nach dem Anlegen: Suche leeren, Seite des Eintrags zeigen, 1,6 s hervorheben */
  function reveal(match: (x: T) => boolean) {
    q.value = ''
    nextTick(() => {
      const i = hits.value.findIndex(match)
      if (i < 0) return
      page.value = Math.floor(i / per) + 1
      flash.value = hits.value[i]!.id
      clearTimeout(timer)
      timer = setTimeout(() => {
        flash.value = null
      }, 1600)
    })
  }
  /** Bei Filter-Wechsel (z. B. Art) wieder auf Seite 1 */
  const resetPage = () => {
    page.value = 1
  }
  const setPage = (n: number) => {
    page.value = n
  }
  return { q, page: current, setPage, pages, from, shown, hits, filtered, total: computed(() => items().length), flash, reveal, resetPage, per }
}

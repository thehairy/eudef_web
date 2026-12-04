/*
 * Nächster Einsatz und Countdown wie in der Demo (Seitenkopf „Nächster Einsatz in“, Dashboard-Karte).
 * Quelle sind die veröffentlichten Missionen (/api/public/missions). Die Uhr läuft erst im Browser,
 * damit Server- und Browser-HTML gleich bleiben.
 */
export function useNextMission() {
  const { data: missions } = useFetch('/api/public/missions', { key: 'public-missions', default: () => [] })
  const now = useState<number | null>('countdown-now', () => null)
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    now.value = Date.now()
    timer = setInterval(() => (now.value = Date.now()), 1000)
  })
  onBeforeUnmount(() => clearInterval(timer))

  const upcoming = computed(() => (missions.value ?? []).filter(m => now.value === null || new Date(m.startsAt).getTime() > now.value))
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
  return { missions, upcoming, next, short, tiles }
}

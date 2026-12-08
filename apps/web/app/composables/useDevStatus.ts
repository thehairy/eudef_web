/**
 * Entwicklerportal: Kurzstand für Kopfzeile (Deploy-Stand) und Seitenleiste (Zähler), beim Seitenwechsel und jede
 * Minute aufgefrischt. Erst im Browser, damit die Seite nicht auf GitHub wartet; ohne GitHub ist `deploy` null.
 */
export function useDevStatus() {
  const route = useRoute()
  const inDev = () => /^\/entwickler(?:\/|$)/.test(route.path)
  // Nur im Entwicklerportal laden (die Seitenleiste bleibt beim Wechsel aus dem Einsatzportal stehen)
  const res = useLazyFetch('/api/dev/status', { key: 'dev-status', server: false, immediate: false, dedupe: 'defer' })
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    if (inDev() && res.status.value === 'idle') void res.refresh()
    timer = setInterval(() => {
      if (inDev()) void res.refresh()
    }, 60_000)
  })
  onBeforeUnmount(() => clearInterval(timer))
  return res
}

type Summary = NonNullable<ReturnType<typeof useDevStatus>['data']['value']>['deploy']

/** Deploy-Stand als Punkt + Text („LIVE #158 · 3 warten“), Zustand ok | run | warn | err | off */
export function devDeployChip(d: Summary): { state: 'ok' | 'run' | 'warn' | 'err' | 'off', live: string, text: string } | null {
  if (!d) return null
  const live = d.liveNumber ? `#${d.liveNumber}` : ''
  const next = d.deploying ? `#${d.deploying}` : ''
  switch (d.scene) {
    case 'clean': return { state: 'ok', live, text: 'aktuell' }
    case 'waiting':
    case 'pr': return { state: d.waiting ? 'warn' : 'ok', live, text: d.open ? `Deploy-PR #${d.open} offen` : `${d.waiting} warten` }
    case 'building': return { state: 'run', live, text: `Deploy ${next} baut` }
    case 'pulling': return { state: 'run', live, text: `Deploy ${next} · Plesk holt` }
    case 'stuck': return { state: 'warn', live, text: `Plesk hat ${next} nicht geholt` }
    case 'failed': return { state: 'err', live, text: `Deploy ${next} fehlgeschlagen` }
    default: return { state: 'off', live: '', text: 'Stand unbekannt' }
  }
}

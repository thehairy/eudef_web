/**
 * Kurzfassung des Serverstatus (Dashboard „Jetzt“, 05 Lexikon & Technik), einmal je Seite geladen und jede Minute
 * aufgefrischt. Erst im Browser, damit die Seite nicht auf die Statusabfrage wartet.
 */
export function useStatusSummary() {
  const res = useLazyFetch('/api/status/summary', { key: 'status-summary', server: false, dedupe: 'defer' })
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    timer = setInterval(() => res.refresh(), 60_000)
  })
  onBeforeUnmount(() => clearInterval(timer))
  return res
}

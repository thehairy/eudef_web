/**
 * Kurzfassung des Serverstatus (Dashboard „Jetzt“, 05 Lexikon & Technik), einmal je Seite geladen und jede Minute
 * aufgefrischt. Erst im Browser, damit die Seite nicht auf die Statusabfrage wartet.
 */
export function useStatusSummary() {
  const res = useLazyFetch('/api/status/summary', { key: 'status-summary', server: false, dedupe: 'defer' })
  useActiveInterval(() => res.refresh(), 60_000)
  return res
}

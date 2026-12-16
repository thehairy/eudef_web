/*
 * Wer ist gerade im Portal (grün/gelb)? Gemeinsamer Stand für Dashboard-Karte und Mitgliederliste,
 * lädt jede Minute nach, solange der Tab sichtbar ist.
 */
import type { PresenceState } from '@eudef/domain'

export function usePortalPresence() {
  const result = useFetch('/api/presence', { key: 'portal-presence', dedupe: 'defer' })
  const reload = () => {
    if (document.visibilityState === 'visible') void result.refresh()
  }
  useActiveInterval(reload, 60_000)
  onMounted(() => {
    document.addEventListener('visibilitychange', reload)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', reload)
  })
  /** Status je Mitglieds-ID; wer fehlt, ist offline */
  const byId = computed(() => new Map<number, { state: PresenceState, lastActiveAt: string | null }>(
    (result.data.value?.members ?? []).map(m => [m.id, { state: m.state, lastActiveAt: m.lastActiveAt as string | null }]),
  ))
  return { ...result, byId }
}

/*
 * TeamSpeak-Stand fürs Dashboard (Wer ist da, laufender Einsatz): ein gemeinsamer Abruf, lädt jede Minute nach,
 * solange der Tab sichtbar ist.
 */
export function useTeamspeakPresence() {
  const result = useFetch('/api/teamspeak/presence', { key: 'dash-ts', dedupe: 'defer' })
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
  return result
}

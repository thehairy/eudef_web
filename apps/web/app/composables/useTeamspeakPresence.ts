/*
 * TeamSpeak-Stand fürs Dashboard (Wer ist da, laufender Einsatz): ein gemeinsamer Abruf, lädt jede Minute nach,
 * solange der Tab sichtbar ist.
 */
export function useTeamspeakPresence() {
  const result = useFetch('/api/teamspeak/presence', { key: 'dash-ts', dedupe: 'defer' })
  let timer: ReturnType<typeof setInterval> | undefined
  const reload = () => {
    if (document.visibilityState === 'visible') void result.refresh()
  }
  onMounted(() => {
    document.addEventListener('visibilitychange', reload)
    timer = setInterval(reload, 60_000)
  })
  onBeforeUnmount(() => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', reload)
  })
  return result
}

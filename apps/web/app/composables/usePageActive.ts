/*
 * Ist das Portal gerade „vorne“? Aktiv heißt: Tab sichtbar UND Fenster fokussiert (Fokus in einem eingebetteten
 * iframe wie der Lagekarte zählt mit). Rückmeldung 16.12.2026: Solange das Portal offen war, ruckelten Videos in
 * anderen Tabs. Deshalb pausiert alles, was von selbst läuft (Countdowns, Nachladen, CSS-Animationen), sobald
 * das Portal nicht aktiv ist, und holt beim Zurückkommen sofort nach. Ausnahme: Benachrichtigungen (Glocke).
 *
 * Ein gemeinsamer Zustand für die ganze Seite; die Klasse `eu-inactive` an <html> hält alle CSS-Animationen an
 * (siehe main.css).
 */

const active = ref(true)
let listening = false

function compute() {
  return document.visibilityState === 'visible' && document.hasFocus()
}

function update() {
  const now = compute()
  if (now === active.value) return
  active.value = now
  document.documentElement.classList.toggle('eu-inactive', !now)
}

function listen() {
  if (listening || import.meta.server) return
  listening = true
  // blur kommt auch, wenn der Fokus in ein iframe der Seite wandert: erst danach prüfen, ob die Seite ihn noch hat
  const later = () => setTimeout(update, 0)
  document.addEventListener('visibilitychange', update)
  window.addEventListener('focus', update)
  window.addEventListener('blur', later)
  window.addEventListener('pageshow', update)
  update()
}

/** true, solange der Tab sichtbar und das Fenster fokussiert ist (im Server-Rendern immer true) */
export function usePageActive(): Readonly<Ref<boolean>> {
  if (import.meta.client) listen()
  return readonly(active)
}

/** Für Code außerhalb von Komponenten (z. B. gemeinsame Abfragen) */
export function isPageActive(): boolean {
  if (import.meta.server) return true
  listen()
  return active.value
}

/**
 * setInterval, das nur läuft, solange die Seite aktiv ist. Wird sie wieder aktiv und war ein Takt fällig,
 * läuft `fn` sofort (z. B. Countdown springt auf die richtige Zeit, Daten werden frisch geladen).
 * Muss in setup() aufgerufen werden; startet in onMounted und räumt in onBeforeUnmount auf.
 */
export function useActiveInterval(fn: () => unknown, ms: number) {
  if (import.meta.server) return
  const on = usePageActive()
  let timer: ReturnType<typeof setInterval> | undefined
  let last = Date.now()
  let mounted = false
  const run = () => {
    last = Date.now()
    void fn()
  }
  function start() {
    stop()
    if (Date.now() - last >= ms) run()
    timer = setInterval(run, ms)
  }
  function stop() {
    clearInterval(timer)
    timer = undefined
  }
  watch(on, (a) => {
    if (!mounted) return
    if (a) start()
    else stop()
  })
  onMounted(() => {
    mounted = true
    last = Date.now()
    if (on.value) timer = setInterval(run, ms)
  })
  onBeforeUnmount(() => {
    mounted = false
    stop()
  })
}

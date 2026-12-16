/*
 * Live-Aktualisierung im Browser (Regeln: @eudef/domain live.ts). Alle offenen Teile einer Seite teilen sich eine
 * Abfrage von GET /api/live, die nur die Zähler der Bereiche liefert (wenige Bytes). Ändert sich ein Zähler, lädt
 * der betroffene Teil seine Daten neu – ohne die ganze Seite neu zu laden.
 *
 * - Nur, solange das Portal vorne ist (Tab sichtbar und Fenster fokussiert, usePageActive); beim Zurückkehren und
 *   nach Netzausfall wird sofort nachgefragt.
 * - Tippen geht vor: Solange ein Eingabefeld, Textfeld, Auswahlfeld oder editierbarer Text den Fokus hat, wird nie
 *   nachgeladen (auch nicht von anderen Teilen der Seite); verpasste Änderungen kommen, sobald das Feld verlassen wird.
 * - `paused`: solange z. B. ein Formular offen ist oder gerade gespeichert wird, wird nicht nachgeladen; eine Änderung
 *   in der Zeit wird danach nachgeholt.
 * - `fallbackMs`: lädt zusätzlich in diesem Takt nach (Änderungen, die nicht über die API kommen, z. B. Zeitablauf).
 * - `at`: Zeitpunkte, zu denen sich der Stand von selbst ändert (Missionsbeginn, -ende); dann wird kurz danach geladen.
 */
import { LIVE_POLL_MS, liveChanged } from '@eudef/domain'

type Sub = {
  scopes: () => string[]
  interval: number
  notify: () => void
  /** Nachholen, was während Pause/Tippen liegen blieb */
  resume: () => void
}

/** Hat gerade ein Feld zum Tippen den Fokus? (Knöpfe, Haken und Umschalter zählen nicht) */
export function isTyping(): boolean {
  const el = document.activeElement as HTMLElement | null
  if (!el || el === document.body) return false
  if (el.isContentEditable) return true
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true
  if (el instanceof HTMLInputElement) return !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file', 'image'].includes(el.type)
  return false
}

const subs = new Set<Sub>()
const seen: Record<string, number> = {}
let timer: ReturnType<typeof setTimeout> | undefined
let running = false
let listening = false

function allScopes(): string[] {
  return [...new Set([...subs].flatMap(s => s.scopes()))].sort()
}

function schedule(ms?: number) {
  clearTimeout(timer)
  timer = undefined
  // Teile ohne Bereich (nur `fallbackMs`) brauchen keine Abfrage
  const polling = [...subs].filter(s => s.scopes().length)
  if (!polling.length) return
  timer = setTimeout(() => void tick(), ms ?? Math.min(...polling.map(s => s.interval)))
}

async function tick() {
  if (running) return
  const scopes = allScopes()
  if (!scopes.length || !isPageActive() || !navigator.onLine) return schedule()
  running = true
  try {
    const { revs } = await $fetch<{ revs: Record<string, number> }>('/api/live', { query: { s: scopes.join(',') } })
    for (const sub of subs) {
      if (liveChanged(seen, revs, sub.scopes())) sub.notify()
    }
    Object.assign(seen, revs)
  }
  catch {
    // Kurz kein Netz oder Server weg: nächster Takt versucht es wieder
  }
  finally {
    running = false
    schedule()
  }
}

function wake() {
  // Nach blur/focus erst prüfen, wenn usePageActive den neuen Stand kennt
  setTimeout(() => isPageActive() && schedule(0), 0)
}

/** Feld verlassen: liegengebliebene Änderungen nachholen (erst wenn der Fokus nicht gleich im nächsten Feld landet) */
function onFocusOut() {
  setTimeout(() => {
    if (!isTyping()) for (const sub of subs) sub.resume()
  }, 0)
}

function listen(on: boolean) {
  if (on === listening) return
  listening = on
  const fn = on ? 'addEventListener' : 'removeEventListener'
  document[fn]('visibilitychange', wake)
  window[fn]('focus', wake)
  document[fn]('focusout', onFocusOut)
  window[fn]('online', wake)
}

export type LiveRefreshOptions = {
  /** Abfragetakt in ms (Standard LIVE_POLL_MS); bei mehreren Teilen gilt der kürzeste */
  interval?: number
  /** Solange true, wird nicht nachgeladen (Änderungen werden danach nachgeholt) */
  paused?: MaybeRefOrGetter<boolean>
  /** Zusätzlich in diesem Takt nachladen, auch ohne geänderten Zähler */
  fallbackMs?: number
  /** Zeitpunkte, kurz nach denen nachgeladen wird (z. B. Beginn und Ende einer Mission) */
  at?: MaybeRefOrGetter<readonly (string | Date | null | undefined)[]>
}

export function useLiveRefresh(
  scopes: MaybeRefOrGetter<readonly (string | null | undefined | false)[]>,
  reload: () => unknown,
  opts: LiveRefreshOptions = {},
) {
  if (import.meta.server) return
  const paused = () => !!toValue(opts.paused)
  let pending = false
  let loading = false
  let lastLoad = Date.now()

  async function run() {
    if (paused() || isTyping() || loading) {
      pending = true
      return
    }
    pending = false
    loading = true
    lastLoad = Date.now()
    try {
      await reload()
    }
    catch {
      // Fehler zeigt der jeweilige Teil selbst an
    }
    finally {
      loading = false
    }
    if (pending) void run()
  }

  const sub: Sub = {
    scopes: () => toValue(scopes).filter((x): x is string => !!x),
    interval: opts.interval ?? LIVE_POLL_MS,
    notify: () => void run(),
    resume: () => pending && void run(),
  }

  // Nach Pause (Formular zu, Speichern fertig) verpasste Änderungen nachholen
  watch(paused, p => !p && pending && void run())
  // Neue Bereiche (anderer Reiter, andere Mission) gleich beim nächsten Takt mitfragen
  watch(sub.scopes, () => subs.has(sub) && schedule(0), { deep: true })

  let fallback: ReturnType<typeof setInterval> | undefined
  let timers: ReturnType<typeof setTimeout>[] = []
  function planAt() {
    for (const t of timers) clearTimeout(t)
    timers = []
    const now = Date.now()
    for (const at of toValue(opts.at) ?? []) {
      if (!at) continue
      const ms = new Date(at).getTime() - now + 1500
      // Nur was in den nächsten 24 h kommt (setTimeout verträgt keine beliebig großen Werte)
      if (ms > 0 && ms < 864e5) timers.push(setTimeout(() => void run(), ms))
    }
  }
  if (opts.at) watch(() => toValue(opts.at), planAt, { deep: true })

  onMounted(() => {
    subs.add(sub)
    listen(true)
    schedule(0)
    planAt()
    if (opts.fallbackMs) {
      fallback = setInterval(() => {
        if (isPageActive() && Date.now() - lastLoad >= opts.fallbackMs!) void run()
      }, opts.fallbackMs)
    }
  })
  onBeforeUnmount(() => {
    subs.delete(sub)
    clearInterval(fallback)
    for (const t of timers) clearTimeout(t)
    // Stand vergessen, den niemand mehr braucht: sonst gälte er beim nächsten Öffnen als „geändert“
    const still = new Set(allScopes())
    for (const k of Object.keys(seen)) if (!still.has(k)) delete seen[k]
    if (!subs.size) {
      listen(false)
      schedule()
    }
  })
}

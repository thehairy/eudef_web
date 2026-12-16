/**
 * Entwicklerportal › 05 Fehlerprotokoll: Abstürze im Browser ans Portal melden (POST /api/errors), ohne fremden Dienst.
 * Fängt window „error“, „unhandledrejection“, Vue- und App-Fehler und Ladefehler alter Tabs nach einem Deploy. Antworten mit
 * Status (400er sind keine Fehler, 500er meldet der Server selbst), Abbrüche und Netzausfälle gehen nicht raus.
 * Gesendet werden Meldung, Stacktrace, Pfad der Seite (ohne Abfrage) und der Build des Tabs; je Seite höchstens 20,
 * gleiche Meldung binnen 10 s nur einmal (der Server begrenzt zusätzlich).
 * Ladefehler (Chunk/CSS) gehen nur raus, wenn die Datei auf dem Server wirklich fehlt (HEAD → 404/410, alter Stand nach
 * einem Deploy). Ist sie da, wurde nur das Laden abgebrochen (Firefox meldet so abgebrochenes Vorladen beim Neuladen,
 * Verlassen oder kurzem Netzaussetzer); das ist kein Fehler. Während die Seite verlassen wird, meldet der Tab nichts mehr.
 */
import { chunkErrorUrl, ERROR_LIMITS, skipBrowserError } from '@eudef/domain'
import { countReportedError } from '~/utils/error-count'

interface Described { name?: string, message: string, stack?: string, statusCode?: number }

function describe(err: unknown): Described | null {
  if (err == null) return null
  if (typeof err === 'string') return { message: err }
  if (typeof err !== 'object') return { message: String(err) }
  const e = err as { name?: unknown, message?: unknown, stack?: unknown, statusCode?: unknown, status?: unknown }
  const status = Number(e.statusCode ?? e.status)
  return {
    name: typeof e.name === 'string' ? e.name : undefined,
    message: typeof e.message === 'string' ? e.message : String(err),
    stack: typeof e.stack === 'string' ? e.stack.slice(0, ERROR_LIMITS.stackChars) : undefined,
    statusCode: Number.isFinite(status) ? status : undefined,
  }
}

export default defineNuxtPlugin((nuxtApp) => {
  const buildId = String(useRuntimeConfig().app.buildId ?? '')
  const recent = new Map<string, number>()
  let sent = 0

  let leaving = false
  let leavingTimer: ReturnType<typeof setTimeout> | undefined
  // beforeunload kommt vor dem Abbrechen der laufenden Ladevorgänge; bricht jemand das Verlassen ab, gilt es nach 3 s wieder
  window.addEventListener('beforeunload', () => {
    leaving = true
    clearTimeout(leavingTimer)
    leavingTimer = setTimeout(() => {
      leaving = false
    }, 3000)
  })
  window.addEventListener('pagehide', () => {
    leaving = true
  })
  window.addEventListener('pageshow', () => {
    leaving = false
  })

  function send(d: Described) {
    sent++
    countReportedError()
    const body = JSON.stringify({ name: d.name, message: d.message.slice(0, 2000), stack: d.stack, page: location.pathname, buildId })
    if (body.length > ERROR_LIMITS.bodyBytes) return
    // keepalive: kommt auch an, wenn Nuxt die Seite danach neu lädt (Ladefehler nach einem Deploy)
    void fetch('/api/errors', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true, credentials: 'same-origin' }).catch(() => {})
  }

  function report(err: unknown) {
    try {
      if (leaving) return
      const d = describe(err)
      if (!d || skipBrowserError(d)) return
      const sig = `${d.message}|${(d.stack ?? '').slice(0, 300)}`
      const now = Date.now()
      if (now - (recent.get(sig) ?? 0) < ERROR_LIMITS.dedupeMs || sent >= 20) return
      recent.set(sig, now)
      const file = chunkErrorUrl(d.message, location.origin)
      if (!file) return send(d)
      // Nur melden, wenn die Datei wirklich fehlt; Netz weg oder Datei da = abgebrochenes Laden, kein Fehler
      void fetch(file, { method: 'HEAD', cache: 'no-store', credentials: 'same-origin' })
        .then((res) => { if ((res.status === 404 || res.status === 410) && !leaving) send(d) })
        .catch(() => {})
    }
    catch {
      // Melden darf selbst nie stören
    }
  }

  window.addEventListener('error', (e) => {
    // Ladefehler von Bildern/Skripten (target ≠ window) sind keine Abstürze
    if (e.target && e.target !== window) return
    report(e.error ?? e.message)
  })
  window.addEventListener('unhandledrejection', e => report(e.reason))
  nuxtApp.hook('vue:error', err => report(err))
  nuxtApp.hook('app:error', err => report(err))
  nuxtApp.hook('app:chunkError', ({ error }) => report(error))
})

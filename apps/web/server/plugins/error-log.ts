import type { H3Event } from 'h3'
import { cleanPagePath, errorWhere, routePattern, uaBrief } from '@eudef/domain'
import { type ErrorReport, recordError } from '../lib/errors-log'

/*
 * Entwicklerportal › 05 Fehlerprotokoll: Fehler auf dem Server festhalten (Nitro-Hook „error“). Zählen nur 500er und
 * unbehandelte Fehler (auch außerhalb einer Anfrage); 400er wie Eingabefehler, 401/403/404 sind keine Fehler.
 * Kein Inhalt der Anfrage, keine IP; die Person nur, wenn die Anfrage schon angemeldet war (keine Abfrage im Hook).
 * Scheitert das Festhalten selbst (Datenbank weg), bleibt es bei einer Warnung im Log.
 */

type Matched = { path?: string } | undefined

/** Stacktrace mit der (einzeiligen) Meldung als Kopf statt der ursprünglichen, ggf. mehrzeiligen Meldung */
function withHead(stack: string | undefined, message: string): string | null {
  if (!stack) return null
  const lines = stack.split('\n')
  const first = lines.findIndex(l => /^\s*at\s/.test(l))
  return first < 0 ? message.split('\n')[0]! : [message.split('\n')[0]!, ...lines.slice(first)].join('\n')
}

function reportOf(error: unknown, event: H3Event | undefined): ErrorReport | null {
  const status = Number((error as { statusCode?: number } | null)?.statusCode ?? 500)
  if (status < 500) return null
  // h3 verpackt den eigentlichen Fehler in `cause`
  const cause = (error as { cause?: unknown } | null)?.cause
  const inner = cause instanceof Error ? cause : error
  // Drizzle: Meldung des Treibers statt „Failed query: … params: …“ (die Werte können persönliche Angaben sein)
  const shown = inner instanceof Error && inner.name === 'DrizzleQueryError' && inner.cause instanceof Error ? inner.cause : inner
  const name = shown instanceof Error && shown.name && shown.name !== 'H3Error' ? shown.name : 'Error'
  const text = shown instanceof Error ? shown.message : String(shown)
  const message = text.startsWith(`${name}:`) ? text : `${name}: ${text}`
  const stack = inner instanceof Error ? withHead(inner.stack, message) : null
  if (!event) {
    return { source: 'server', message, stack, location: errorWhere({ source: 'server' }), page: null, browser: null, memberId: null }
  }
  const matched = (event.context.matchedRoute as Matched)?.path
  const route = matched && !matched.includes('*') ? matched : routePattern(event.path)
  const host = getRequestHost(event, { xForwardedHost: true })
  // Seite: bei Seitenaufrufen der Pfad selbst, bei API-Aufrufen die Seite, von der sie kam (nur Pfad)
  const page = event.path.startsWith('/api/') ? cleanPagePath(getRequestHeader(event, 'referer'), host) : cleanPagePath(event.path)
  const auth = event.context.auth as { memberId?: number | null } | null | undefined
  return {
    source: 'server',
    message,
    stack,
    location: errorWhere({ source: 'server', method: event.method, route, status }),
    page,
    browser: uaBrief(getRequestHeader(event, 'user-agent')),
    memberId: auth?.memberId ?? null,
  }
}

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('error', async (error, ctx) => {
    try {
      const report = reportOf(error, ctx.event)
      if (report) await recordError(useDb(), report)
    }
    catch (e) {
      console.warn(`[fehlerprotokoll] Fehler nicht festgehalten: ${(e as Error).message}`)
    }
  })
})

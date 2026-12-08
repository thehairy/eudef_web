import { cleanPagePath, ERROR_LIMITS, errorWhere, skipBrowserError, uaBrief } from '@eudef/domain'
import { admitBrowserReport, BrowserReport, limiterKeyOfIp, recordError } from '../lib/errors-log'

/**
 * Entwicklerportal › 05 Fehlerprotokoll: Abstürze aus dem Browser (Client-Plugin error-log.client.ts). Offen für alle
 * Seiten, auch ohne Anmeldung, aber eng begrenzt: höchstens 16 KB, je Sitzung 10 je Minute, ohne Anmeldung 3 je Minute
 * und Adresse (nur gesalzen gehasht im Speicher, nie gespeichert) und 60 je Minute insgesamt; gleiche Meldung binnen
 * 10 s nur einmal. Gespeichert werden Meldung, Stacktrace, Pfad der Seite, Browser (Name, Version, System) und die
 * Person nur als ID, wenn angemeldet.
 */
export default defineEventHandler(async (event) => {
  const declared = Number(getRequestHeader(event, 'content-length') ?? 0)
  if (declared > ERROR_LIMITS.bodyBytes) throw createError({ statusCode: 413, statusMessage: 'Zu groß' })
  const raw = (await readRawBody(event, 'utf8')) ?? ''
  if (Buffer.byteLength(raw) > ERROR_LIMITS.bodyBytes) throw createError({ statusCode: 413, statusMessage: 'Zu groß' })
  let json: unknown
  try {
    json = JSON.parse(raw)
  }
  catch {
    throw createError({ statusCode: 400, statusMessage: 'Ungültige Meldung' })
  }
  const parsed = BrowserReport.safeParse(json)
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'Ungültige Meldung' })
  const input = parsed.data
  setResponseStatus(event, 204)
  if (skipBrowserError(input)) return null

  const auth = await getAuth(event).catch(() => null)
  const key = auth ? `s:${auth.session.idHash}` : limiterKeyOfIp(requestIp(event))
  const signature = `${input.message.slice(0, 200)}|${(input.stack ?? '').slice(0, 300)}`
  const admit = admitBrowserReport(key, !auth, signature)
  if (admit === 'limited') {
    setResponseStatus(event, 429)
    return null
  }
  if (admit === 'duplicate') return null

  const page = cleanPagePath(input.page, getRequestHost(event, { xForwardedHost: true }))
  const name = input.name && !input.message.startsWith(`${input.name}:`) ? `${input.name}: ` : ''
  const buildId = String(useRuntimeConfig().app.buildId ?? '')
  await recordError(useDb(), {
    source: 'browser',
    message: `${name}${input.message}`,
    stack: input.stack ?? null,
    location: errorWhere({ source: 'browser', page }),
    page,
    browser: uaBrief(getRequestHeader(event, 'user-agent')),
    memberId: auth?.memberId ?? null,
    staleClient: !!input.buildId && !!buildId && input.buildId !== buildId,
  })
  return null
})

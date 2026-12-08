import { createHash, timingSafeEqual } from 'node:crypto'
import { runTick } from '../../lib/jobs'

const digest = (v: string) => createHash('sha256').update(v).digest()

/**
 * Takt für einen Cronjob (Webhosting mit Passenger, wo der Website-Prozess im Leerlauf beendet wird):
 *   curl -fsS -H "Authorization: Bearer <NUXT_CRON_SECRET>" https://<domain>/api/cron/tick
 * Plesk-Aufgabentyp „URL abrufen“ kann keinen Header setzen, dafür geht auch https://<domain>/api/cron/tick?key=<NUXT_CRON_SECRET>.
 * Der Schlüssel landet dann im Zugriffsprotokoll; er erlaubt nur, die ohnehin fälligen Jobs anzustoßen.
 * Ohne gesetztes NUXT_CRON_SECRET gibt es den Endpunkt nicht (404). Antwort ohne personenbezogene Daten.
 */
export default defineEventHandler(async (event) => {
  assertMethod(event, ['GET', 'POST'])
  const secret = String(useRuntimeConfig().cronSecret ?? '')
  if (!secret) throw createError({ statusCode: 404 })
  const header = getHeader(event, 'authorization') ?? ''
  const query = getQuery(event).key
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : typeof query === 'string' ? query.trim() : ''
  if (!token || !timingSafeEqual(digest(token), digest(secret))) throw createError({ statusCode: 401 })
  setHeader(event, 'cache-control', 'no-store')
  const jobs = await runTick(await useJobContext(), 'cron')
  const failed = jobs.filter(j => j.status === 'error')
  if (failed.length) setResponseStatus(event, 500)
  return { jobs: jobs.map(j => ({ name: j.name, status: j.status, ...(j.status === 'error' ? { error: j.error } : {}) })) }
})

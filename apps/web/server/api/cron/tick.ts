import { createHash, timingSafeEqual } from 'node:crypto'
import { runDueJobs } from '../../lib/jobs'

const digest = (v: string) => createHash('sha256').update(v).digest()

/**
 * Takt für einen Cronjob (Webhosting mit Passenger, wo der Website-Prozess im Leerlauf beendet wird):
 *   curl -fsS -H "Authorization: Bearer <NUXT_CRON_SECRET>" https://<domain>/api/cron/tick
 * Ohne gesetztes NUXT_CRON_SECRET gibt es den Endpunkt nicht (404). Antwort ohne personenbezogene Daten.
 */
export default defineEventHandler(async (event) => {
  assertMethod(event, ['GET', 'POST'])
  const secret = String(useRuntimeConfig().cronSecret ?? '')
  if (!secret) throw createError({ statusCode: 404 })
  const header = getHeader(event, 'authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token || !timingSafeEqual(digest(token), digest(secret))) throw createError({ statusCode: 401 })
  setHeader(event, 'cache-control', 'no-store')
  const jobs = await runDueJobs(useJobContext())
  const failed = jobs.filter(j => j.status === 'error')
  if (failed.length) setResponseStatus(event, 500)
  return { jobs: jobs.map(j => ({ name: j.name, status: j.status, ...(j.status === 'error' ? { error: j.error } : {}) })) }
})

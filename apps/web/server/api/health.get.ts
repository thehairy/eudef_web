import { sql } from '@eudef/db'

/**
 * Lebenszeichen für Reverse Proxy, Docker-Healthcheck und Monitoring (z. B. Uptime Kuma).
 * 503, wenn die Datenbank nicht antwortet oder ein Hintergrund-Job überfällig ist („degraded“).
 * Gibt keine personenbezogenen Daten heraus.
 */
export default defineEventHandler(async (event) => {
  let database: 'ok' | 'error' = 'ok'
  try {
    await useDb().execute(sql`SELECT 1`)
  }
  catch {
    database = 'error'
  }
  const jobs = jobHealth()
  const status = database === 'error' ? 'error' as const : jobs.some(j => j.stale) ? 'degraded' as const : 'ok' as const
  if (status !== 'ok') setResponseStatus(event, 503)
  setHeader(event, 'cache-control', 'no-store')
  return { status, database, uptime: uptimeSeconds(), jobs }
})

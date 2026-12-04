import { sql } from '@eudef/db'

/** Lebenszeichen für Reverse Proxy, Docker-Healthcheck und Monitoring. */
export default defineEventHandler(async () => {
  let database: 'ok' | 'error' = 'ok'
  try {
    await useDb().execute(sql`SELECT 1`)
  }
  catch {
    database = 'error'
  }
  return { status: 'ok' as const, database }
})

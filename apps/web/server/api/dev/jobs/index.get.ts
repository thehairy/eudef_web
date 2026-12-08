import { buildInfo } from '../../../lib/deploy'
import { loadJobsPage } from '../../../lib/dev-jobs'

/** Entwicklerportal › 04 Jobs: alle Hintergrund-Jobs mit Takt, letzten Läufen und nächstem Lauf (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  setHeader(event, 'cache-control', 'no-store')
  return { ...await loadJobsPage(useDb()), processSince: buildInfo().startedAt }
})

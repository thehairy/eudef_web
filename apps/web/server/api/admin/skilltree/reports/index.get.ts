import { listSkilltreeReports } from '../../../../lib/skilltree-reports'

/** Ausbildungscenter: Skilltree-Meldungen (Phase 4) mit Zählern */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'slots.templates')
  return { reports: await listSkilltreeReports(useDb()) }
})

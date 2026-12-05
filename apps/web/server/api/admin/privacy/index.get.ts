import { deletionOverview } from '../../../lib/privacy'

/** 06 Rechte · DSGVO-Löschaufträge (AD-03, DS-05): offene Aufträge mit Frist und Protokoll, nur Superuser */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return deletionOverview(useDb())
})

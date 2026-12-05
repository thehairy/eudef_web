import { absenceAlerts, seesAbsenceAlerts } from '../../../lib/sanctions'

/** Hinweis „Wiederholtes Fehlen“ fürs Dashboard (AA-21) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  if (!seesAbsenceAlerts(auth.permissions)) return []
  return absenceAlerts(useDb())
})

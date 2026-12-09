import { arsenalClassOverview } from '../../../../lib/arsenal-tables'
import { requirePool } from '../../../../lib/arsenal-admin'

/** Arsenal › Waffenklassen: Tabellen mit Stand und Anzahl Zeilen */
export default defineEventHandler(async (event) => {
  await requireAnyPermission(event, ['arsenal.view', 'arsenal.edit'])
  return runService(async () => arsenalClassOverview(useDb(), await requirePool(useDb(), useArmaEnv())))
})

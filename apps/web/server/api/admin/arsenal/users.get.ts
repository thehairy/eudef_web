import { z } from 'zod'
import { listArmaUsers } from '../../../lib/arsenal-tables'
import { requirePool } from '../../../lib/arsenal-admin'

const Query = z.object({ q: z.string().max(100).default('') })

/** Nutzertabelle der Arma-DB (SteamID, Name, Rang, Rang_Zahl) mit zugeordnetem Mitglied */
export default defineEventHandler(async (event) => {
  await requireAnyPermission(event, ['arsenal.view', 'arsenal.edit'])
  const query = await getValidatedQuery(event, Query.parse)
  return runService(async () => listArmaUsers(useDb(), await requirePool(useDb(), useArmaEnv()), { q: query.q }))
})

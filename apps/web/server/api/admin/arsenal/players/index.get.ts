import { z } from 'zod'
import { listPlayerItems } from '../../../../lib/arsenal-tables'
import { requirePool } from '../../../../lib/arsenal-admin'

const Query = z.object({ q: z.string().max(100).default(''), abgelaufen: z.enum(['0', '1']).default('0') })

/** Spieler-Items aller SteamIDs (Mitglied aufgelöst über die Steam-Verknüpfung) */
export default defineEventHandler(async (event) => {
  await requireAnyPermission(event, ['arsenal.view', 'arsenal.edit'])
  const query = await getValidatedQuery(event, Query.parse)
  return runService(async () => listPlayerItems(useDb(), await requirePool(useDb(), useArmaEnv()), { q: query.q, expired: query.abgelaufen === '1' }))
})

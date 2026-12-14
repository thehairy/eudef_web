import { z } from 'zod'
import { listCtx } from '../../../lib/arsenal-lists'
import { whereIs } from '../../../lib/arsenal-loadouts'

const Query = z.object({ q: z.string().max(100).default('') })

/** „Wo steckt dieses Item?“: Klassenname in Waffenklassen, Itemklassen und Arsenal */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['arsenal.view', 'arsenal.edit'])
  const query = await getValidatedQuery(event, Query.parse)
  return runService(async () => whereIs(await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser }), query.q))
})

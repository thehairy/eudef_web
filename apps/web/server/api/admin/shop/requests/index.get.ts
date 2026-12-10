import { z } from 'zod'
import { requestActorOf } from '../../../../lib/shop-request-body'
import { REQUEST_PERMISSION, requestsAdmin } from '../../../../lib/shop-requests'

const Query = z.object({ kind: z.enum(['custom', 'service']), filter: z.enum(['active', 'closed', 'mine']).default('active') })

/** Adminpanel › Shop › Individuelle Items („Individuelle Items prüfen“) bzw. Dienstleistungen („Dienstleistungen verwalten“) */
export default defineEventHandler(async (event) => {
  const q = await getValidatedQuery(event, Query.parse)
  const auth = await requirePermission(event, REQUEST_PERMISSION[q.kind])
  return requestsAdmin(useDb(), q.kind, requestActorOf(auth), q.filter)
})

import { z } from 'zod'
import { purchaseLog } from '../../../lib/shop-library'

const Query = z.object({
  member: z.coerce.number().int().positive().optional(),
  item: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
})

/** Kaufprotokoll, nur lesen (Recht „Käufe bestätigen und erstatten“) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'shop.purchases')
  const q = await getValidatedQuery(event, Query.parse)
  return purchaseLog(useDb(), { memberId: q.member, itemId: q.item, page: q.page })
})

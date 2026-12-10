import { z } from 'zod'
import { ITEM_STATUS_KEYS } from '@eudef/domain'
import { purchasesAdmin } from '../../../lib/shop-library'

const Query = z.object({
  status: z.union([z.literal('open'), z.enum(ITEM_STATUS_KEYS)]).optional(),
  member: z.coerce.number().int().positive().optional(),
  product: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
})

/** Adminpanel › Shop › Käufe (Recht „Käufe bestätigen und erstatten“) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'shop.purchases')
  const q = await getValidatedQuery(event, Query.parse)
  return purchasesAdmin(useDb(), { status: q.status, memberId: q.member, productId: q.product, page: q.page })
})

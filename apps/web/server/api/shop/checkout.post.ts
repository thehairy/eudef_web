import { z } from 'zod'
import { checkout } from '../../lib/shop'

const Body = z.object({ productIds: z.array(z.number().int().positive()).min(1).max(100) })

/** Warenkorb kaufen: alles oder nichts; `productIds` = was die Person gesehen hat */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => checkout(useDb(), auth.memberId, body.productIds))
})

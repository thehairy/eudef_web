import { z } from 'zod'
import { addToCart } from '../../../lib/shop'

const Body = z.object({ productId: z.number().int().positive() })

/** Produkt in den Warenkorb */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => addToCart(useDb(), auth.memberId, body.productId))
})

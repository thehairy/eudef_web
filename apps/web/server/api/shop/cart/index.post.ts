import { z } from 'zod'
import { addToCart } from '../../../lib/shop'

const Body = z.object({ productId: z.number().int().positive(), periodDays: z.number().int().min(1).max(3650).nullable().optional() })

/** Produkt in den Warenkorb; Abo mit Laufzeit (WUN-35). Liegt es schon drin, ändert sich nur die Laufzeit. */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => addToCart(useDb(), auth.memberId, body.productId, new Date(), body.periodDays ?? null))
})

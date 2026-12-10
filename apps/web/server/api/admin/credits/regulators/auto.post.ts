import { z } from 'zod'
import { setAutoPrice } from '../../../../lib/credit-regulators'

const Body = z.object({ productId: z.number().int().positive(), on: z.boolean() })

/** Preisautomatik je Produkt ein- oder ausschalten (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => setAutoPrice(useDb(), actorOf(auth), body.productId, body.on))
})

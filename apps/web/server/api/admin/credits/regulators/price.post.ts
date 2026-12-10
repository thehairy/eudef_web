import { z } from 'zod'
import { applyPrice } from '../../../../lib/credit-regulators'

const Body = z.object({ productId: z.number().int().positive(), price: z.number().int().min(0).max(1_000_000) })

/** Preisvorschlag übernehmen: nur innerhalb von Mindest- und Höchstpreis (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => applyPrice(useDb(), actorOf(auth), body.productId, body.price))
})

import { z } from 'zod'
import { requestActorOf } from '../../../../../lib/shop-request-body'
import { setOfferActive } from '../../../../../lib/shop-market'

const Body = z.object({ active: z.boolean() })

/** Eigenes Angebot pausieren oder wieder anbieten */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => setOfferActive(useDb(), requestActorOf(auth), idParam(event), body.active))
})

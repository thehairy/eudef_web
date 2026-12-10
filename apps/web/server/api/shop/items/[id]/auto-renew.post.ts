import { z } from 'zod'
import { setAutoRenew } from '../../../../lib/shop-library'

const Body = z.object({ on: z.boolean() })

/** Automatische Verlängerung eines eigenen Abos an oder aus */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => setAutoRenew(useDb(), auth.memberId, idParam(event), body.on))
})

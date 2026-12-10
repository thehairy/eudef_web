import { z } from 'zod'
import { GIFT_LIMITS } from '@eudef/domain'
import { giveCredits, giveItem } from '../../../lib/shop-gifts'

const Body = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('credits'), toId: z.number().int().positive(), amount: z.number().int().min(1).max(GIFT_LIMITS.amount), message: z.string().max(GIFT_LIMITS.message).optional() }),
  z.object({ kind: z.literal('item'), toId: z.number().int().positive(), productId: z.number().int().positive(), message: z.string().max(GIFT_LIMITS.message).optional() }),
])

/** Credits oder ein Item verschenken; die Credits sind bis zur Antwort vorgemerkt */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  return runService(() => (body.kind === 'credits' ? giveCredits(db, auth.memberId, body) : giveItem(db, auth.memberId, body)))
})

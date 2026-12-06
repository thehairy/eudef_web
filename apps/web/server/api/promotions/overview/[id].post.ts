import { z } from 'zod'
import { clearRejection, planFromOverview, rejectFromOverview, withdrawFromOverview } from '../../../lib/promotion-overview'

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('plan'), reason: z.string().max(400).default('') }),
  z.object({ action: z.literal('reject'), reason: z.string().max(512) }),
  z.object({ action: z.literal('clear') }),
  z.object({ action: z.literal('withdraw'), planId: z.number().int().positive() }),
])

/** 03.3 Beförderungen: vormerken, mit Begründung ablehnen, Ablehnung aufheben, Vormerkung zurückziehen */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['promo.review', 'promo.direct'])
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const id = idParam(event)
  const actor = actorOf(auth)
  return runService(() => db.transaction(async (tx) => {
    switch (body.action) {
      case 'plan': return planFromOverview(tx, actor, id, { reason: body.reason })
      case 'reject': return rejectFromOverview(tx, actor, id, body.reason)
      case 'clear': return clearRejection(tx, actor, id)
      case 'withdraw': return withdrawFromOverview(tx, actor, id, body.planId, { direct: auth.permissions.includes('promo.direct') })
    }
  }))
})

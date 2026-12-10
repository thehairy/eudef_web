import { z } from 'zod'
import { requestActorOf } from '../../../../../lib/shop-request-body'
import { ITEM_STATE_ACTIONS, setUnlockedItemState } from '../../../../../lib/shop-request-items'

const Body = z.object({
  action: z.enum(ITEM_STATE_ACTIONS),
  reason: z.string().max(500).optional(),
  refund: z.number().int().min(0).max(1_000_000).optional(),
})

/** WUN-36: freigeschaltetes individuelles Item deaktivieren, wieder aktivieren oder löschen; „Individuelle Items prüfen“ */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.custom')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => setUnlockedItemState(useDb(), requestActorOf(auth), idParam(event), body))
})

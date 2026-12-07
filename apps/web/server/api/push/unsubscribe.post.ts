import { z } from 'zod'
import { removeSubscription, unsubscribe } from '../../lib/push'

const Body = z.union([z.object({ endpoint: z.string().max(2000) }), z.object({ id: z.number().int().positive() })])

/** Push auf diesem Gerät (endpoint) oder für ein Gerät aus der Liste (id) ausschalten */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => 'id' in body ? removeSubscription(useDb(), auth.memberId, body.id) : unsubscribe(useDb(), auth.memberId, body.endpoint))
})

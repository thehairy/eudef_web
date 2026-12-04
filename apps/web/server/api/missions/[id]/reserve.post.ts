import { z } from 'zod'
import { setReserve } from '../../../lib/mission-actions'

const Body = z.object({ memberId: z.number().int().positive(), on: z.boolean() })

/** Auf Reserve setzen oder zurücknehmen (MI-13) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'signup.reserve')
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => setReserve(useDb(), viewerOf(auth), idParam(event), body.memberId, body.on))
  return { ok: true }
})

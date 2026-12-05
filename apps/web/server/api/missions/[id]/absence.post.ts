import { z } from 'zod'
import { decideAbsence } from '../../../lib/mission-actions'

const Body = z.object({ memberId: z.number().int().positive(), approve: z.boolean(), reason: z.string().max(512).default('') })

/** Manöver-Abmeldung bestätigen oder ablehnen (SR-28) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'signup.offConfirm')
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => decideAbsence(useDb(), viewerOf(auth), idParam(event), body.memberId, body.approve, body.reason))
  return { ok: true }
})

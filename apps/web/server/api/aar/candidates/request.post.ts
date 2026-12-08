import { z } from 'zod'
import { requestReview } from '../../../lib/candidates'

const Body = z.object({ aarId: z.number().int().positive(), reviewerId: z.number().int().positive() })

/** Anwärter fragt selbst einen erlaubten Bewerter an (AAR Schritt 7) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => requestReview(useDb(), viewerOf(auth), body.aarId, body.reviewerId))
  return { ok: true }
})

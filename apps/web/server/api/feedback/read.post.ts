import { z } from 'zod'
import { markFeedbackRead } from '../../lib/feedback-admin'

const Body = z.object({ ids: z.array(z.number().int().positive()).max(200).default([]) })

/** Erhaltenes Feedback als gelesen markieren (ids leer = alle) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return markFeedbackRead(useDb(), auth.memberId, body.ids)
})

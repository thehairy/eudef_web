import { z } from 'zod'
import { setFeedbackRequired } from '../../../lib/event'

const Body = z.object({ required: z.boolean() })

/** „Feedback skippen“ bzw. Feedback wieder zur Pflicht machen (AAR Schritt 2) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => setFeedbackRequired(useDb(), viewerOf(auth), idParam(event), body.required))
})

import { z } from 'zod'
import { submitFeedback } from '../../../lib/event'

const Answer = z.object({
  questionId: z.number().int().positive(),
  targetId: z.number().int().positive().nullable().default(null),
  value: z.number().int().min(0).max(100).nullable().default(null),
  text: z.string().max(2000).default(''),
  memberId: z.number().int().positive().nullable().default(null),
})
const Body = z.object({ answers: z.array(Answer).max(500) })

/** Feedbackbogen abgeben oder bearbeiten (FB-02 bis FB-05); Fragen aus dem AAR-Fragenkatalog */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => submitFeedback(useDb(), viewerOf(auth), idParam(event), body))
})

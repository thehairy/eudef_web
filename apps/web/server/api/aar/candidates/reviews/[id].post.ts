import { z } from 'zod'
import { submitReview } from '../../../../lib/candidates'

const Answer = z.object({
  questionId: z.number().int().positive(),
  targetId: z.null().default(null),
  value: z.number().int().min(0).max(100).nullable().default(null),
  text: z.string().max(2000).default(''),
  memberId: z.null().default(null),
})
const Body = z.object({ answers: z.array(Answer).max(100) })

/** Anwärter-Bewertung abgeben oder bis zur Prüfung ändern */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => submitReview(useDb(), viewerOf(auth), idParam(event), body.answers))
  return { ok: true }
})

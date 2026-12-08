import { z } from 'zod'
import { decideCandidate } from '../../../lib/candidates'

const Body = z.object({
  aarId: z.number().int().positive(),
  candidateId: z.number().int().positive(),
  counts: z.boolean(),
  comment: z.string().max(2000).default(''),
})

/** Anwärter-Bewertungen eines Events prüfen: zählt / zählt nicht (Akteneintrag, Beförderungsvoraussetzung) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'aar.candidate.decide')
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => decideCandidate(useDb(), viewerOf(auth), body))
  return { ok: true }
})

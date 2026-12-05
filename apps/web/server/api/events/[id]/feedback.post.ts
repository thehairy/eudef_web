import { z } from 'zod'
import { submitFeedback } from '../../../lib/event'

const Rating = z.number().int().min(1).max(5).nullable()
const Body = z.object({
  mission: Rating,
  zeus: Rating,
  team: Rating,
  lead: Rating,
  best: z.number().int().positive().nullable().default(null),
  bestWhy: z.string().max(512).default(''),
  worst: z.number().int().positive().nullable().default(null),
  worstWhy: z.string().max(512).default(''),
  good: z.string().max(2000).default(''),
  change: z.string().max(2000).default(''),
  other: z.string().max(2000).default(''),
})

/** Pflicht-Feedback abgeben oder bearbeiten (FB-02 bis FB-05) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => submitFeedback(useDb(), viewerOf(auth), idParam(event), body))
})

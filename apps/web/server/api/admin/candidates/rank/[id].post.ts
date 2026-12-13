import { CANDIDATE_REVIEWERS } from '@eudef/domain'
import { z } from 'zod'
import { saveCandidateRule } from '../../../../lib/candidates'

const Kind = z.enum(CANDIDATE_REVIEWERS)
const Body = z.object({
  form: z.enum(['none', 'full', 'simple']),
  optional: z.boolean().default(false),
  reviewers: z.array(Kind).max(CANDIDATE_REVIEWERS.length).default([]),
  required: z.array(Kind).max(CANDIDATE_REVIEWERS.length).default([]),
  events: z.number().int().min(0).max(100).nullable().default(null),
  roles: z.array(z.number().int().positive()).max(200).default([]),
  areas: z.array(z.number().int().positive()).max(100).default([]),
})

/** Anwärter-Bewertung je Rang einstellen (Recht „Ränge bearbeiten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'ranks.edit')
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => saveCandidateRule(useDb(), viewerOf(auth), idParam(event), body))
  return { ok: true }
})

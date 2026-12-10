import { z } from 'zod'
import { creditsStatement } from '../../../../lib/credits'

const Query = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  quelle: z.string().regex(/^[a-z]{1,24}$/).optional(),
})

/** Kontoauszug einer Person (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const q = await getValidatedQuery(event, Query.parse)
  return creditsStatement(useDb(), idParam(event), { page: q.page, source: q.quelle })
})

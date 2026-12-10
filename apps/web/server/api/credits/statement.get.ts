import { z } from 'zod'
import { creditsStatement } from '../../lib/credits'

const Query = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  quelle: z.string().regex(/^[a-z]{1,24}$/).optional(),
})

/** Eigener Kontoauszug: Buchungen und offene Vormerkungen (hinter dem Feature-Schalter shop.credits) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const q = await getValidatedQuery(event, Query.parse)
  return creditsStatement(useDb(), auth.memberId, { page: q.page, source: q.quelle })
})

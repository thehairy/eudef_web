import { z } from 'zod'
import { manualBooking } from '../../../lib/credits'

const Body = z.object({
  memberId: z.number().int().positive(),
  amount: z.number().int().min(-1_000_000).max(1_000_000),
  reason: z.string().trim().min(3, 'Bitte einen Grund angeben.').max(512),
})

/** Manuelle Buchung plus oder minus mit Pflichtgrund (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => manualBooking(useDb(), actorOf(auth), body))
})

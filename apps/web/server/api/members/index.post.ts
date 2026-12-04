import { z } from 'zod'
import { createCandidate } from '../../lib/member-admin'

const Body = z.object({
  callsign: z.string().trim().min(1, 'Bitte Name / Callsign angeben.').max(64),
  discord: z.string().trim().max(128).optional().default(''),
  joinedOn: z.iso.date().nullish(),
  recruitedBy: z.string().trim().max(128).optional().default(''),
  orgUnitId: z.number().int().positive().nullish(),
})

/** „Anwärter aufnehmen“ (MG-04) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'member.onboard')
  const body = await readValidatedBody(event, Body.parse)
  const id = await runService(() => createCandidate(useDb(), actorOf(auth), body))
  return { id }
})

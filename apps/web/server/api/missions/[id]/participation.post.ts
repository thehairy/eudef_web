import { z } from 'zod'
import { editParticipation } from '../../../lib/mission-actions'

const Body = z.object({
  memberId: z.number().int().positive(),
  status: z.enum(['yes', 'later', 'no', 'remove']),
  comment: z.string().max(512).default(''),
})

/** Teilnahme eines anderen Mitglieds ändern oder die Anmeldung entfernen (Leitung, „Missionen erstellen“) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => editParticipation(useDb(), viewerOf(auth), idParam(event), body.memberId, body))
  return { ok: true }
})

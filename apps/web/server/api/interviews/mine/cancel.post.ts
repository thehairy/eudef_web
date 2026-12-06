import { z } from 'zod'
import { cancelByCandidate } from '../../../lib/interviews'

const Body = z.object({ reason: z.string().max(500).optional().default('') })

/** Eigene Anfrage zurückziehen oder bestätigten Termin absagen */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event, ['guest', 'claim_pending', 'locked'])
  const { reason } = await readValidatedBody(event, Body.parse)
  await runService(() => cancelByCandidate(useDb(), auth.discordId, reason))
  return { ok: true }
})

import { z } from 'zod'
import { cancelInterview } from '../../../lib/interviews'

const Body = z.object({ reason: z.string().trim().min(1, 'Bitte gib einen Grund an.').max(500) })

/** Bestätigten Termin mit Begründung absagen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'member.onboard')
  const id = idParam(event)
  const { reason } = await readValidatedBody(event, Body.parse)
  await runService(() => cancelInterview(useDb(), actorOf(auth), id, reason))
  return { ok: true }
})

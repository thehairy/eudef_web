import { z } from 'zod'
import { declineInterview } from '../../../lib/interviews'

const Body = z.object({ reason: z.string().trim().min(1, 'Bitte gib einen Grund an.').max(500) })

/** Offene Anfrage mit Begründung ablehnen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'member.onboard')
  const id = idParam(event)
  const { reason } = await readValidatedBody(event, Body.parse)
  await runService(() => declineInterview(useDb(), actorOf(auth), id, reason))
  return { ok: true }
})

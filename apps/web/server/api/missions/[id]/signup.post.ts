import { z } from 'zod'
import { setSignup } from '../../../lib/mission-actions'

const Body = z.object({ status: z.enum(['yes', 'later', 'no']), comment: z.string().max(512).default(''), dlcConfirmed: z.boolean().optional() })

/** Eigene Rückmeldung Ja/Später/Nein mit Kommentar (MI-10, MI-11) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => setSignup(useDb(), viewerOf(auth), idParam(event), body))
  return { ok: true }
})

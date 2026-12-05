import { z } from 'zod'
import { endMission } from '../../../lib/mission-actions'

const Body = z.object({
  aborted: z.boolean(),
  reason: z.string().max(512).default(''),
  hours: z.enum(['normal', 'none', 'partial', 'core_inf']).nullable().default(null),
})

/** Mission jetzt beenden – früher fertig oder abgebrochen (mit Grund und Stundenregel); öffnet den AAR */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => endMission(useDb(), viewerOf(auth), idParam(event), body))
})

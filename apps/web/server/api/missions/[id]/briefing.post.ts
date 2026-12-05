import { z } from 'zod'
import { saveBriefing } from '../../../lib/mission-actions'

const Body = z.object({ data: z.record(z.string(), z.unknown()) })

/** Briefing / OPORD speichern (ME-24) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => saveBriefing(useDb(), viewerOf(auth), idParam(event), body.data))
  return { ok: true }
})

import { z } from 'zod'
import { rejectMission } from '../../../lib/mission-actions'

const Body = z.object({ reason: z.string().max(1000) })

/** Ablehnen mit Begründung (ME-16) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.approve')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => rejectMission(useDb(), viewerOf(auth), idParam(event), body.reason))
})

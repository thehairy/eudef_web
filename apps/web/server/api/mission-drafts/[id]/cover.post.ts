import { z } from 'zod'
import { setDraftCover } from '../../../lib/mission-cover'

const Body = z.object({ data: z.string().min(1).max(4_300_000) })

/** Missionsbild am eigenen Entwurf setzen (WUN-44) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => setDraftCover(useDb(), auth.memberId, idParam(event), body.data))
})

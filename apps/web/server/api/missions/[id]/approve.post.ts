import { approveMission } from '../../../lib/mission-actions'

/** Genehmigen (ME-15) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.approve')
  await runService(() => approveMission(useDb(), viewerOf(auth), idParam(event)))
  return { ok: true }
})

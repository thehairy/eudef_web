import { discardMission } from '../../../lib/mission-create'

/** Abgelehnte Mission verwerfen */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  await runService(() => discardMission(useDb(), viewerOf(auth), idParam(event)))
  return { ok: true }
})

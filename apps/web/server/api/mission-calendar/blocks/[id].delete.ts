import { deleteBlock } from '../../../lib/mission-calendar'

/** Sperrtag entfernen (nur „Missionsvorplanung“) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => deleteBlock(useDb(), viewerOf(auth), idParam(event)))
})

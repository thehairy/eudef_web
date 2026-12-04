import { loadSlotList } from '@eudef/db'
import { loadMissionState } from '../../../lib/mission-data'

/** Rohdaten der Slotliste für den Zeus-Editor */
export default defineEventHandler(async (event) => {
  await requireMember(event)
  const st = await loadMissionState(useDb(), idParam(event))
  if (!st) throw createError({ statusCode: 404, statusMessage: 'Mission nicht gefunden' })
  return { groups: await loadSlotList(useDb(), { missionId: st.m.id }), limitsOverridden: st.m.limitsOverridden, assignment: st.assignment }
})

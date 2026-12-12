import { setDraftCover } from '../../../lib/mission-cover'

/** Missionsbild vom eigenen Entwurf entfernen (WUN-44) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  return runService(() => setDraftCover(useDb(), auth.memberId, idParam(event), null))
})

import { listDrafts } from '../../lib/mission-drafts'

/** Eigene Missionsentwürfe */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  return listDrafts(useDb(), auth.memberId)
})

import { getDraft } from '../../lib/mission-drafts'

/** Eigenen Entwurf laden */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  return runService(() => getDraft(useDb(), auth.memberId, idParam(event)))
})

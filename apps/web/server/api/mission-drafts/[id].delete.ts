import { deleteDraft } from '../../lib/mission-drafts'

/** Eigenen Entwurf löschen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  return { ok: await deleteDraft(useDb(), auth.memberId, idParam(event)) }
})

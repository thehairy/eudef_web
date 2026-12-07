import { removeSkilltreeLink } from '../../../../../lib/skilltree'

/** Skilltree: Anfrage ablehnen oder Verknüpfung lösen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'training.milestones')
  return runService(() => removeSkilltreeLink(useDb(), { id: auth.memberId }, idParam(event, 'memberId')))
})

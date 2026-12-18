import { confirmSkilltreeLink } from '../../../../../lib/skilltree'

/** Skilltree: Verknüpfungsanfrage bestätigen */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['skilltree.manage', 'training.milestones'])
  return runService(() => confirmSkilltreeLink(useDb(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser }, idParam(event, 'memberId')))
})

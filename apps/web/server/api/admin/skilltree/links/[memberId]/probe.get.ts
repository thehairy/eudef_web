import { probeSkilltreeLink } from '../../../../../lib/skilltree'

/** Skilltree: vor dem Bestätigen nachsehen, was der Skilltree zu diesem Benutzernamen kennt */
export default defineEventHandler(async (event) => {
  await requireAnyPermission(event, ['skilltree.manage', 'training.milestones'])
  return runService(() => probeSkilltreeLink(useDb(), useSkilltreeEnv(), idParam(event, 'memberId')))
})

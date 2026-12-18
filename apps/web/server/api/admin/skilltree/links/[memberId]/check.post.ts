import { checkMemberSkilltree } from '../../../../../lib/skilltree-milestones'

/**
 * Skilltree (BUG-31): für ein verknüpftes Mitglied sofort im LMS nachsehen, welche im Portal genutzten Skills und
 * Abzeichen erreicht sind, Neues eintragen (wie der Job) und den Stand der Freigabe-Regeln zeigen
 */
export default defineEventHandler(async (event) => {
  await requireAnyPermission(event, ['skilltree.manage', 'training.milestones'])
  return runService(() => checkMemberSkilltree(useDb(), useSkilltreeEnv(), idParam(event, 'memberId')))
})

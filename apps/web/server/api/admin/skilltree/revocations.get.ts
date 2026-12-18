import { previewSkilltreeRevocations } from '../../../lib/skilltree-milestones'

/**
 * Verbindungen › Skilltree, nach „Jetzt abgleichen“: welche eingetragenen Skills/Abzeichen der Skilltree nicht mehr als
 * erreicht meldet (nur zeigen; entfernt wird mit POST nach Bestätigung)
 */
export default defineEventHandler(async (event) => {
  await requireAnyPermission(event, ['skilltree.manage', 'training.milestones'])
  return previewSkilltreeRevocations(useDb(), useSkilltreeEnv())
})

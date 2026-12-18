import { skilltreeAdminData } from '../../../lib/skilltree'
import { loadRevokeState } from '../../../lib/skilltree-milestones'

/**
 * Adminpanel › Verbindungen › Skilltree: Einstellungen (ohne Secrets), offene Anfragen, verknüpfte Konten, Stand der
 * Rücknahme-Prüfung
 */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'training.milestones')
  const db = useDb()
  return { ...await skilltreeAdminData(db, useSkilltreeEnv()), revoke: await loadRevokeState(db), canEditSettings: auth.card.isSuperuser }
})

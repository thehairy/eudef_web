import { skilltreeAdminData } from '../../../lib/skilltree'

/** Adminpanel › Verbindungen › Skilltree: Einstellungen (ohne Secrets), offene Anfragen, verknüpfte Konten */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'training.milestones')
  return { ...await skilltreeAdminData(useDb(), useSkilltreeEnv()), canEditSettings: auth.card.isSuperuser }
})

import { skilltreeCatalog } from '../../../../lib/skilltree'

/** Ausbildungscenter: Abzeichen und Skills je Skilltree-Projekt zum Zuordnen an Meilensteine */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'slots.templates')
  return runService(() => skilltreeCatalog(useDb(), useSkilltreeEnv(), auth.memberId))
})

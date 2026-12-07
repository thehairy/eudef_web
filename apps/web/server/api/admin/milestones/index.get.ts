import { milestoneList } from '../../../lib/milestones'
import { skilltreeReady } from '../../../lib/skilltree'

/** 06.2 Ausbildungscenter: Meilensteine je Bereich */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'slots.templates')
  const db = useDb()
  return { milestones: await milestoneList(db), skilltree: await skilltreeReady(db, useSkilltreeEnv()) }
})

import { milestoneList } from '../../../lib/milestones'

/** 06.2 Ausbildungscenter: Meilensteine je Bereich */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'slots.templates')
  return { milestones: await milestoneList(useDb()) }
})

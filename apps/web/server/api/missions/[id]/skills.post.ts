import { z } from 'zod'
import { setMissionSkillPass } from '../../../lib/skilltree-missions'

const Body = z.object({
  skillId: z.number().int().positive(),
  memberIds: z.array(z.number().int().positive()).min(1).max(200),
  passed: z.boolean(),
})

/** „Bestanden“ setzen oder zurücknehmen („Meilensteine vergeben“, nicht bei sich selbst); meldet sofort ins LMS */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'training.milestones')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => setMissionSkillPass(useDb(), useSkilltreeEnv(), viewerOf(auth), idParam(event), body))
})

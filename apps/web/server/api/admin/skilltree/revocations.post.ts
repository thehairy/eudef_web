import { z } from 'zod'
import { applySkilltreeRevocations } from '../../../lib/skilltree-milestones'

const Pick = z.object({ memberId: z.number().int().positive(), projectId: z.string().min(1).max(128), kind: z.enum(['badge', 'skill']), ref: z.string().min(1).max(128) })
const Body = z.object({ apply: z.array(Pick).min(1).max(2000) })

/** Verbindungen › Skilltree: bestätigte Rücknahmen austragen (vorher erneut im Skilltree geprüft) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'training.milestones')
  const { apply } = Body.parse(await readBody(event))
  return applySkilltreeRevocations(useDb(), useSkilltreeEnv(), auth.memberId, apply)
})

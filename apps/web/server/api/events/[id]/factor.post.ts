import { z } from 'zod'
import { decideAarFactor } from '../../../lib/aar-factor'

const Body = z.object({ approve: z.boolean(), reason: z.string().max(512).default('') })

/** WUN-47: beantragten Faktor auf die Missionszeit genehmigen oder mit Begründung ablehnen („Alle Missionen verwalten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.manage')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => decideAarFactor(useDb(), viewerOf(auth), idParam(event), body))
})

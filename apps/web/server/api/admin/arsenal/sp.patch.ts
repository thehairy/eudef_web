import { z } from 'zod'
import { setSpPlayerRank } from '../../../lib/arsenal-tables'
import { requirePool } from '../../../lib/arsenal-admin'

const Body = z.object({ rangZahl: z.number().int().min(0).max(20) })

/** Rang_Zahl der Zeile _SP_PLAYER_ (Editor, Einzelspieler) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => setSpPlayerRank(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), body.rangZahl))
})

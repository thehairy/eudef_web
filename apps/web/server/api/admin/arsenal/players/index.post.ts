import { z } from 'zod'
import { grantPlayerItem } from '../../../../lib/arsenal-tables'
import { requirePool } from '../../../../lib/arsenal-admin'

const Body = z.object({
  memberId: z.number().int().positive().optional(),
  steamId: z.string().trim().max(32).optional(),
  klassenname: z.string().trim().min(1).max(255),
  bezeichnung: z.string().max(2000).nullish(),
  scope: z.enum(['alle', 'nur', 'ausser']),
  classes: z.array(z.string().max(32)).max(20).optional(),
  immerErlaubt: z.boolean().optional(),
  gueltigBis: z.string().max(40).nullish(),
})

/** Spieler-Item von Hand vergeben (Herkunft „Vergeben“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => grantPlayerItem(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), body))
})

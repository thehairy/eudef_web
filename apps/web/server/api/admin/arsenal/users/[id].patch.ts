import { z } from 'zod'
import { requirePool } from '../../../../lib/arsenal-admin'
import { setUserRank } from '../../../../lib/arsenal-tables'

const Body = z.object({
  rangZahl: z.number().int().min(0).max(20).optional(),
  custom: z.boolean().optional(),
}).refine(b => b.rangZahl !== undefined || b.custom !== undefined, 'rangZahl oder custom fehlt')

/** Neue Struktur: Rang_Zahl einer Zeile von Hand (setzt den Haken Rang_Zahl_Custom) bzw. Haken an/aus */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => setUserRank(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), idParam(event), body))
})

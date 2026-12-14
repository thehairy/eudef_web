import { z } from 'zod'
import { requirePool } from '../../../../lib/arsenal-admin'
import { setCustomRank } from '../../../../lib/arsenal-tables'

const Body = z.object({ rangZahlCustom: z.number().int().min(0).max(20).nullable() })

/** Neue Struktur: Rang_Zahl_Custom einer Zeile der Nutzertabelle (0–20 oder leer); der Abgleich ändert sie nie */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => setCustomRank(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), idParam(event), body.rangZahlCustom))
})

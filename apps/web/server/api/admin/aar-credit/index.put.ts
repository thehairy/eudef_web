import { z } from 'zod'
import { saveAarCredit } from '../../../lib/aar-credit'

const Body = z.object({
  active: z.boolean(),
  tiers: z.array(z.object({ days: z.number().int().min(1).max(365), percent: z.number().int().min(0).max(100) })).min(1).max(10),
  final: z.number().int().min(0).max(100),
})

/** Ausfüllpflicht & Zeitstaffel speichern; Einschalten startet die Staffel für ab jetzt veröffentlichte AARs */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'aar.questions')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => saveAarCredit(useDb(), actorOf(auth), { ...body, since: null }))
})

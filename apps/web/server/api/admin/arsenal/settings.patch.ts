import { z } from 'zod'
import { updateArsenalSettings } from '../../../lib/arsenal-admin'

const Body = z.object({
  syncEnabled: z.boolean().optional(),
  connection: z.string().regex(/^[a-z0-9][a-z0-9-]{0,31}$/).optional(),
  prefix: z.string().max(48).optional(),
  stageNames: z.array(z.string().trim().min(1, 'Jede Stufe braucht einen Namen.').max(40)).length(8).optional(),
  ranks: z.array(z.object({ id: z.number().int().positive(), number: z.number().int().min(0).max(20) })).max(200).optional(),
})

/** Rang-Abgleich an/aus, Verbindung, Präfix, Stufennamen und Rang → Zahl (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => updateArsenalSettings(useDb(), useArmaEnv(), actorOf(auth), body))
})

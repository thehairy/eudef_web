import { z } from 'zod'
import { updatePlayerItem } from '../../../../lib/arsenal-tables'
import { requirePool } from '../../../../lib/arsenal-admin'

const Body = z.object({
  bezeichnung: z.string().max(2000).nullish(),
  scope: z.enum(['alle', 'nur', 'ausser']).optional(),
  classes: z.array(z.string().max(32)).max(20).optional(),
  immerErlaubt: z.boolean().optional(),
  gueltigBis: z.string().max(40).nullish(),
})

/** Spieler-Item ändern (Beschränkung, Missionen, Gültig bis, Bezeichnung) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id < 1) throw createError({ statusCode: 404, statusMessage: 'Unbekannter Eintrag' })
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => updatePlayerItem(useDb(), await requirePool(useDb(), useArmaEnv()), actorOf(auth), id, body))
})

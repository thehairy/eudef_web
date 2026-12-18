import { z } from 'zod'
import { sortGameservers } from '../../../lib/gameservers'

const Body = z.object({ ids: z.array(z.number().int().positive()).max(50) })

/** Reihenfolge der Server (Auswahl bei Missionen, Statusseite) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'gameserver.manage')
  const body = await readValidatedBody(event, Body.parse)
  await sortGameservers(useDb(), body.ids)
  return { ok: true }
})

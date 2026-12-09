import { z } from 'zod'
import { sortGameservers } from '../../../lib/gameservers'

const Body = z.object({ ids: z.array(z.number().int().positive()).max(50) })

/** Reihenfolge der Server (Auswahl bei Missionen, Statusseite) – nur Superuser */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  await sortGameservers(useDb(), body.ids)
  return { ok: true }
})

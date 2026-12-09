import { z } from 'zod'
import { rankTickets } from '../../../lib/portal-wishes'

const Body = z.object({ ids: z.array(z.number().int().positive()).max(500) })

/** 09 Tickets › Backlog: Reihenfolge speichern (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => rankTickets(useDb(), body.ids))
})

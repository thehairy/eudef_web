import { z } from 'zod'
import { markRead } from '../../lib/notifications'

const Body = z.object({ ids: z.array(z.number().int().positive()).max(200).default([]) })

/** Eigene Benachrichtigungen als gelesen markieren (ids leer = alle) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return markRead(useDb(), auth.memberId, body.ids)
})

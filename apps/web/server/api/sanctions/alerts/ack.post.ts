import { z } from 'zod'
import { ackAbsenceAlert, seesAbsenceAlerts } from '../../../lib/sanctions'

const Body = z.object({ memberId: z.number().int().positive(), signature: z.string().max(128) })

/** „Zur Kenntnis genommen“ (AA-22): Hinweis bleibt weg, bis neues Fehlen dazukommt */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  if (!seesAbsenceAlerts(auth.permissions)) throw createError({ statusCode: 403, statusMessage: 'Fehlende Berechtigung' })
  const body = await readValidatedBody(event, Body.parse)
  await ackAbsenceAlert(useDb(), actorOf(auth), body.memberId, body.signature)
  return { ok: true }
})

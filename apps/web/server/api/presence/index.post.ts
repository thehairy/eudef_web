import { z } from 'zod'
import { recordPresence } from '../../lib/presence'

const body = z.object({ active: z.boolean() })

/** Herzschlag des offenen Portal-Fensters für den Online-Status (jede Minute, `active` = Eingabe in den letzten 5 Minuten) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const { active } = await readValidatedBody(event, body.parse)
  await recordPresence(useDb(), auth.memberId, active)
  return { ok: true }
})

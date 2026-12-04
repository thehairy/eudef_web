import { z } from 'zod'
import { decideClaim } from '../../../lib/member-admin'

const Body = z.object({ accept: z.boolean(), memberId: z.number().int().positive().nullish() })

/** Discord-Zuordnungen bestätigen oder ablehnen (MG-07) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.discord')
  const body = await readValidatedBody(event, Body.parse)
  const res = await runService(() => decideClaim(useDb(), actorOf(auth), idParam(event), body))
  return { ok: true, memberId: res?.memberId ?? null }
})

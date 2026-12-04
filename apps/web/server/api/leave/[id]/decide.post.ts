import { z } from 'zod'
import { decideLeave } from '../../../lib/member-admin'

const Body = z.object({ approve: z.boolean() })

/** Urlaubsanträge bestätigen oder ablehnen (MG-05) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.leave')
  const { approve } = await readValidatedBody(event, Body.parse)
  await runService(() => decideLeave(useDb(), actorOf(auth), idParam(event), approve))
  return { ok: true }
})

import { z } from 'zod'
import { schema } from '@eudef/db'
import { setUnlock } from '../../../lib/member-admin'

const Body = z.object({
  roleId: z.number().int().positive(),
  level: z.enum(schema.UNLOCK_LEVELS).nullable(),
})

/** Verwaltung: Slotfreigaben je Rolle (DO-17) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.unlock')
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => setUnlock(useDb(), actorOf(auth), idParam(event), body.roleId, body.level))
  return { ok: true }
})

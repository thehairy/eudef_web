import { z } from 'zod'
import { schema } from '@eudef/db'
import { setUnlocks } from '../../../lib/member-admin'

const Body = z.object({
  changes: z.array(z.object({
    roleId: z.number().int().positive(),
    level: z.enum(schema.UNLOCK_LEVELS).nullable(),
  })).max(500),
  note: z.string().max(500).default(''),
})

/** Verwaltung: Slotfreigaben speichern, ein Akteneintrag „QUALIFIKATION“ (DO-17) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.unlock')
  const body = await readValidatedBody(event, Body.parse)
  const changed = await runService(() => setUnlocks(useDb(), actorOf(auth), idParam(event), body.changes, body.note))
  return { changed }
})

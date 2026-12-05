import { z } from 'zod'
import { addRecordEntry } from '../../../../lib/sanctions'

const Roles = z.array(z.number().int().positive()).max(100)
const Body = z.object({
  kind: z.enum(['SANKTION', 'ENTLASSUNG', 'SONSTIGES']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  text: z.string().max(2000),
  measure: z.string().max(512).default(''),
  effects: z.object({
    wait: z.object({ hours: z.number().positive().max(999), days: z.number().int().positive().max(3650) }).nullable().default(null),
    block: z.object({ roleIds: Roles, days: z.number().int().positive().max(3650) }).nullable().default(null),
    down: z.object({ roleIds: Roles, days: z.number().int().positive().max(3650), mode: z.enum(['step', 'revoke']) }).nullable().default(null),
  }).nullable().default(null),
})

/** Sanktion, Entlassung, Sonstiges als Akteneintrag, Sanktion optional mit Wirkung (DO-20, DO-27, MG-10) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  if (!auth.permissions.includes('person.records') && !auth.permissions.includes('person.sanction')) throw createError({ statusCode: 403, statusMessage: 'Fehlende Berechtigung' })
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  return runService(() => db.transaction(tx => addRecordEntry(tx, viewerOf(auth), idParam(event), body)))
})

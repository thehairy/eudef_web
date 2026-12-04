import { z } from 'zod'
import { updateAssignment } from '../../../lib/member-admin'

const Body = z.object({
  careerId: z.number().int().positive(),
  postIds: z.array(z.number().int().positive()).max(50),
  orgUnitId: z.number().int().positive().nullable(),
  date: z.iso.date().nullish(),
  note: z.string().max(2000).optional(),
  confirm: z.boolean().optional(),
})

/** Verwaltung: Laufbahn, Dienstposten & OE (DO-16) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.career')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => updateAssignment(useDb(), actorOf(auth), idParam(event), body))
})

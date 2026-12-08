import { z } from 'zod'
import { editEvent } from '../../../lib/event'

const Id = z.number().int().positive()
const Hm = z.string().regex(/^(\d{1,2}:\d{2})?$/)
const Body = z.object({
  start: Hm,
  end: Hm,
  factor: z.string().max(10).default('1'),
  offDutyCounted: z.boolean().default(false),
  extraTraining: z.array(z.object({ areaId: Id, hours: z.number().positive().max(100) })).max(20).default([]),
  notes: z.string().max(5000).default(''),
  rows: z.array(z.object({ memberId: Id, roleId: Id.nullable(), role: z.string().max(64).default(''), areaId: Id, from: Hm.default(''), to: Hm.default(''), slot: z.union([z.object({ id: Id }), z.object({ group: z.number().int().min(0).max(1000) })]).nullable().optional() })).max(300),
  absences: z.array(z.object({ memberId: Id, status: z.enum(['unexcused', 'excused']), reason: z.string().max(512).default('') })).max(300).default([]),
})

/** Event nachbearbeiten (AA-24, AA-25) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'event.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => editEvent(useDb(), viewerOf(auth), idParam(event), body))
})

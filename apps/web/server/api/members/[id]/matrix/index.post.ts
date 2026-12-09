import { z } from 'zod'
import { imposeOffense } from '../../../../lib/sanctions'

const Body = z.object({
  offenseId: z.number().int().positive(),
  ref: z.string().regex(/^([mo]:\d+)?$/).default(''),
  reason: z.string().max(1024).default(''),
  penalties: z.array(z.object({
    code: z.string().max(8),
    hours: z.number().positive().max(999).optional(),
    areaId: z.number().int().positive().nullable().optional(),
    weeks: z.number().int().min(0).max(520).optional(),
    noEarly: z.boolean().optional(),
    days: z.number().int().positive().max(3650).optional(),
    events: z.number().int().positive().max(100).optional(),
    roleIds: z.array(z.number().int().positive()).max(100).optional(),
    rankId: z.number().int().positive().optional(),
    credits: z.number().int().positive().max(100_000).optional(),
  })).max(20),
})

/** Vergehen nach Matrix verhängen (DO-19): Ebene prüft der Server (eigene Ebene oder Zeus der Mission) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  return runService(() => db.transaction(tx => imposeOffense(tx, viewerOf(auth), idParam(event), {
    offenseId: body.offenseId,
    missionId: body.ref.startsWith('m:') ? Number(body.ref.slice(2)) : null,
    operationId: body.ref.startsWith('o:') ? Number(body.ref.slice(2)) : null,
    reason: body.reason,
    penalties: body.penalties,
  })))
})

import { z } from 'zod'
import { addSpecialTime, setPromotionDate } from '../../../lib/hours'

const Body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('special'), kind: z.enum(['operation', 'training']), areaId: z.number().int().positive(), hours: z.number(), reason: z.string().max(512) }),
  z.object({ op: z.literal('promotionDate'), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
])

/** Besondere Gutschrift oder Abzug, Stichtag letzte Beförderung (DO-18, ZR-12) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.hours')
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  return runService(async () => body.op === 'special'
    ? addSpecialTime(db, actorOf(auth), idParam(event), body)
    : (await setPromotionDate(db, actorOf(auth), idParam(event), body.day), { ok: true }))
})

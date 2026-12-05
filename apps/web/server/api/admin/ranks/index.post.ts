import { z } from 'zod'
import { applyRankAction } from '../../../lib/rank-admin'

const id = z.number().int().positive()
const dir = z.union([z.literal(-1), z.literal(1)])
const h = z.number().min(0).max(100000)
const days = z.number().int().min(0).max(36500).nullable()

const Action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('rank.create'), trackId: id, name: z.string().max(64) }),
  z.object({
    type: z.literal('rank.update'), id, name: z.string().max(64), abbr: z.string().max(16), groupId: id,
    kiHours: h, kiTotalHours: h, leadHours: h, platoonLeadHours: h, missionSupportHours: h,
    minTimeFactor: z.number().min(0).max(1).nullable(), fixedMinDays: days, fixedRegularDays: days, appointment: z.boolean(),
    func: z.string().max(128), note: z.string().max(255), extraRequirement: z.string().max(255),
  }),
  z.object({ type: z.literal('rank.move'), id, dir }),
  z.object({ type: z.literal('rank.delete'), id }),
  z.object({ type: z.literal('group.move'), id, dir }),
])

/** 06.4 Ränge ändern (AD-14, AD-15); wirkt sofort auf Beförderungsstand und Rangordnung */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'ranks.edit')
  const action = await readValidatedBody(event, Action.parse)
  return runService(() => applyRankAction(useDb(), actorOf(auth), action))
})

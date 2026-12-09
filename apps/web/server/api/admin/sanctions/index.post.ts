import { z } from 'zod'
import { applySanctionAction, type SanctionAction } from '../../../lib/sanction-admin'

const id = z.number().int().positive()
const n = (max: number) => z.number().min(0).max(max)
const text = z.string().max(255)

const Action = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('rules.save'),
    rules: z.object({
      stages: z.array(z.object({ n: z.number().int().min(1).max(99), hours: n(999), days: z.number().int().min(0).max(3650) })).min(1).max(20),
      roleStages: z.array(z.object({
        n: z.number().int().min(1).max(99),
        block: z.boolean(), blockDays: z.number().int().min(0).max(3650), down: z.boolean(), downDays: z.number().int().min(0).max(3650),
        downMode: z.enum(['step', 'revoke']), scope: z.enum(['role', 'area']),
      })).max(20),
    }),
  }),
  z.object({
    type: z.literal('matrix.save'),
    matrix: z.object({
      points: z.tuple([n(99), n(99), n(99)]), limit: n(999), decayDays: z.number().int().min(1).max(3650),
      stageDays: z.number().int().min(1).max(3650), escalation: z.number().int().min(1).max(99),
    }),
  }),
  z.object({ type: z.literal('alert.save'), alert: z.object({ streak: z.number().int().min(0).max(99), count: z.number().int().min(0).max(99), months: z.number().int().min(0).max(120) }) }),
  z.object({ type: z.literal('offense.create'), name: text }),
  z.object({ type: z.literal('offense.update'), id, name: text, autoSource: z.enum(['training_absence', 'drill_absence']).nullable() }),
  z.object({ type: z.literal('offense.delete'), id }),
  z.object({
    type: z.literal('stage.save'), offenseId: id, stage: z.number().int().min(1).max(3), exists: z.boolean(), levelId: id,
    minText: text, maxText: text, midText: text,
    allowed: z.array(z.string().max(8)).max(30),
    auto: z.array(z.object({ code: z.string().max(8), frac: n(99).optional(), weeks: z.number().int().min(0).max(520).optional(), days: z.number().int().min(0).max(3650).optional(), credits: z.number().int().min(0).max(100_000).optional() })).max(10),
  }),
  z.object({ type: z.literal('penalty.update'), id, name: z.string().max(128) }),
])

/** 06.5 Sanktionen ändern (AD-16); wirkt sofort */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'sanctions.rules')
  const action = await readValidatedBody(event, Action.parse)
  return runService(() => applySanctionAction(useDb(), actorOf(auth), action as SanctionAction))
})

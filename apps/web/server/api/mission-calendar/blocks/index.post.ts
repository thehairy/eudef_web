import { PLAN_LIMITS } from '@eudef/domain'
import { z } from 'zod'
import { saveBlock } from '../../../lib/mission-calendar'

const Body = z.object({
  id: z.number().int().positive().nullable().optional(),
  day: z.string().max(10),
  label: z.string().max(PLAN_LIMITS.blockLabel + 20),
  note: z.string().max(PLAN_LIMITS.blockNote + 20).default(''),
})

/** Sperrtag anlegen oder ändern (nur „Missionsvorplanung“) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => saveBlock(useDb(), viewerOf(auth), body))
})

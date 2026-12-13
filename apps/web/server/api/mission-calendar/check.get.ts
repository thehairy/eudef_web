import { z } from 'zod'
import { checkMissionSlot } from '../../lib/mission-calendar'
import { PlanSlotSchema } from '../../lib/mission-calendar-input'

const Query = PlanSlotSchema.extend({ missionId: z.coerce.number().int().positive().optional() })

/** Assistent ohne Kalendereintrag: Hinweis auf Sperrtag oder Überschneidung (blockiert nichts) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  const q = await getValidatedQuery(event, Query.safeParse)
  if (!q.success) return { problems: [] }
  return checkMissionSlot(useDb(), viewerOf(auth), q.data)
})

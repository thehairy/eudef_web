import { createPlan } from '../../lib/mission-calendar'
import { PlanFieldsSchema, PlanSlotSchema } from '../../lib/mission-calendar-input'

const Body = PlanFieldsSchema.extend(PlanSlotSchema.shape)

/** Mission vorplanen: mit „Missionsvorplanung“ sofort genehmigt, sonst Antrag */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => createPlan(useDb(), viewerOf(auth), body))
})

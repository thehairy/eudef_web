import { openPlansFor } from '../../lib/mission-calendar'

/** Assistent „0 · Aus dem Kalender“: eigene genehmigte Einträge ohne Mission */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  return { plans: await openPlansFor(useDb(), viewerOf(auth)) }
})

import { z } from 'zod'
import { saveCalendarSettings } from '../../../lib/mission-calendar'

const Body = z.object({ until: z.string().max(10).nullable() })

/** „Vorplanung freigegeben bis“ speichern (nur Superuser, Wunsch WUN-49) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, Body.parse)
  return { settings: await runService(() => saveCalendarSettings(useDb(), actorOf(auth), body)) }
})

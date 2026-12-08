import { UP_OFFSET_MAX_MINUTES } from '@eudef/domain'
import { z } from 'zod'
import { saveMissionSettings } from '../../../lib/mission-settings'

const Minutes = z.number().int().min(0).max(UP_OFFSET_MAX_MINUTES)
const Body = z.object({ up1Before: Minutes, up2Before: Minutes, lockSlotsWhenRunning: z.boolean() })

/** UP-Zeiten relativ zum Missionsbeginn und Slot-Sperre speichern (mit „Alle Missionen verwalten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.manage')
  const body = await readValidatedBody(event, Body.parse)
  return { settings: await runService(() => saveMissionSettings(useDb(), actorOf(auth), body)) }
})

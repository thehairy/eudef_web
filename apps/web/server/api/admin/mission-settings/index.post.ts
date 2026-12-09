import { AUTO_CLOSE_MAX_MINUTES, UP_OFFSET_MAX_MINUTES } from '@eudef/domain'
import { z } from 'zod'
import { loadMissionSettings, saveMissionSettings } from '../../../lib/mission-settings'

const Minutes = z.number().int().min(0).max(UP_OFFSET_MAX_MINUTES)
const Body = z.object({
  up1Before: Minutes,
  up2Before: Minutes,
  lockSlotsWhenRunning: z.boolean(),
  // Fehlt (älterer Stand der Seite) = bleibt wie gespeichert
  autoClose: z.boolean().optional(),
  autoCloseAfter: z.number().int().min(0).max(AUTO_CLOSE_MAX_MINUTES).optional(),
})

/** UP-Zeiten, Slot-Sperre und Missionsende speichern (mit „Alle Missionen verwalten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.manage')
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const cur = await loadMissionSettings(db)
  const next = { ...body, autoClose: body.autoClose ?? cur.autoClose, autoCloseAfter: body.autoCloseAfter ?? cur.autoCloseAfter }
  return { settings: await runService(() => saveMissionSettings(db, actorOf(auth), next)) }
})

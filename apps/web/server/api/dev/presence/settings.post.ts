import { z } from 'zod'
import { savePresenceSettings } from '../../../lib/presence-live'

/** 11 Im Portal › Was erfasst wird: Seite/Reiter erfassen, Aufrufe protokollieren */
const body = z.object({ place: z.boolean(), log: z.boolean() })

export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const value = await readValidatedBody(event, body.parse)
  return { settings: await savePresenceSettings(useDb(), auth.memberId, value) }
})

import { z } from 'zod'
import { announceServerOpen } from '../../../lib/discord-announce'

const Body = z.object({ note: z.string().max(500).default('') })

/** „Server offen“: Post in den Discord-Channel der Mission (Zeus, Missionsbauer, „Alle Missionen verwalten“) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => announceServerOpen(useDb(), viewerOf(auth), idParam(event), body.note))
})

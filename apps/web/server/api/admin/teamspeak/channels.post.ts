import { z } from 'zod'
import { saveTsChannels } from '../../../lib/teamspeak/config'

const Body = z.object({ ingameChannelIds: z.array(z.number().int().nonnegative()).max(200), includeSubchannels: z.boolean() })

/** 06.7: In-Game-Channels („im Einsatz“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'teamspeak.manage')
  const body = await readValidatedBody(event, Body.parse)
  await saveTsChannels(useDb(), { id: auth.memberId }, body)
  return { ok: true }
})

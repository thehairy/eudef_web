import { z } from 'zod'
import { addNoticeUpdate } from '../../../../../lib/status/notices'

const Body = z.object({ text: z.string().max(1000), resolve: z.boolean().default(false) })

/** Meldung fortschreiben und/oder beenden (behoben) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'status.manage')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => addNoticeUpdate(useDb(), actorOf(auth), idParam(event), body.text, body.resolve))
})

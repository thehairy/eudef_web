import { z } from 'zod'
import { confirmDlcs } from '../../../lib/mission-actions'

const Body = z.object({ dlcIds: z.array(z.number().int().positive()).max(30) })

/** „DLC vorhanden“ bestätigen (MI-09) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => confirmDlcs(useDb(), viewerOf(auth), idParam(event), body.dlcIds))
  return { ok: true }
})

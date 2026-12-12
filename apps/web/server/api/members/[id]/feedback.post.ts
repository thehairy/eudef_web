import { z } from 'zod'
import { givePersonFeedback } from '../../../lib/event'

const Body = z.object({ kind: z.enum(['praise', 'criticism']), text: z.string().max(2000), operationId: z.number().int().positive().nullable().default(null), anonymous: z.boolean().default(false) })

/** Feedback an eine Person (Lob, Kritik/Hinweis) aus AAR, Besetzung oder Dossier (FB-09) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  await runService(() => givePersonFeedback(useDb(), viewerOf(auth), idParam(event), body))
  return { ok: true }
})

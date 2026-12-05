import { z } from 'zod'
import { Guide, saveGuides } from '../../../lib/lexicon'

const Body = z.object({ guides: z.array(Guide).max(30) })

/** 05 Lexikon: Guides pflegen (Bereich Technik) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'modset.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => saveGuides(useDb(), actorOf(auth), body.guides))
})

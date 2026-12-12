import { z } from 'zod'
import { saveAarDraft } from '../../../../lib/aar'

const Body = z.object({
  data: z.record(z.string(), z.unknown()),
  rev: z.number().int().min(0),
  force: z.boolean().default(false),
})

/** AAR-Zwischenstand speichern (WUN-46): ab Missionsbeginn, gemeinsam für alle, die den AAR schreiben */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => saveAarDraft(useDb(), viewerOf(auth), idParam(event), body))
})

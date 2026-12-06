import { z } from 'zod'
import { EDITABLE_RECORD_KINDS, fixRecord } from '../../../../lib/records'

const Body = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.enum(EDITABLE_RECORD_KINDS as [string, ...string[]]),
  text: z.string().max(4000),
})

/** Eintrag der Dienstakte korrigieren (DO-12): ändert keine Ränge, Laufbahnen oder Stunden */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.recordsEdit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => fixRecord(useDb(), viewerOf(auth), idParam(event), idParam(event, 'recordId'), body as Parameters<typeof fixRecord>[4]))
})

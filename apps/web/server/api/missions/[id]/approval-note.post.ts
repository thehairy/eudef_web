import { z } from 'zod'
import { APPROVAL_NOTE_MAX, setApprovalNote } from '../../../lib/mission-actions'

const Body = z.object({ note: z.string().max(APPROVAL_NOTE_MAX * 2) })

/** Kommentar des Zeus zur Genehmigung setzen oder ändern, solange die Mission auf Genehmigung wartet */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  return runService(() => setApprovalNote(useDb(), viewerOf(auth), idParam(event), body.note))
})

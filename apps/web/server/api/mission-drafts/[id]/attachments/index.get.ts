import { listDraftAttachments } from '../../../../lib/briefing-attachments'

/** Briefing-Anlagen des eigenen Entwurfs (WUN-45) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  return runService(() => listDraftAttachments(useDb(), auth.memberId, idParam(event)))
})

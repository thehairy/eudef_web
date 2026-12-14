import { attachmentHeaders, loadDraftAttachment } from '../../../../lib/briefing-attachments'

/** Briefing-Anlage des eigenen Entwurfs ausliefern; geprüft beim Hochladen, Auslieferung ohne Skripte */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  const row = await loadDraftAttachment(useDb(), auth.memberId, idParam(event), idParam(event, 'aid'))
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Keine Anlage' })
  setResponseHeaders(event, attachmentHeaders(row))
  return row.data
})

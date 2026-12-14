import { attachmentHeaders, loadAttachment } from '../../../../lib/briefing-attachments'

/** Briefing-Anlage ausliefern (nur Mitglieder); geprüft beim Hochladen, Auslieferung ohne Skripte */
export default defineEventHandler(async (event) => {
  await requireMember(event)
  const row = await loadAttachment(useDb(), idParam(event), idParam(event, 'aid'))
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Keine Anlage' })
  setResponseHeaders(event, attachmentHeaders(row))
  return row.data
})

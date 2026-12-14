import { attachmentHeaders, loadAttachment } from '../../../../lib/briefing-attachments'
import { hiddenRefsFor } from '../../../../lib/briefing-visibility'

/** Briefing-Anlage ausliefern (nur Mitglieder); geprüft beim Hochladen, Auslieferung ohne Skripte */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  const row = await loadAttachment(db, idParam(event), idParam(event, 'aid'))
  // Bild nur in verborgenen Bausteinen (Sichtbarkeit je Baustein, WUN-62) → wie nicht vorhanden
  if (row && (await hiddenRefsFor(db, idParam(event), auth)).has(row.ref)) throw createError({ statusCode: 404, statusMessage: 'Keine Anlage' })
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Keine Anlage' })
  setResponseHeaders(event, attachmentHeaders(row))
  return row.data
})

import { loadAttachment } from '../../../../lib/briefing-attachments'

/** Briefing-Anlage ausliefern (nur Mitglieder); geprüft beim Hochladen, Auslieferung ohne Skripte */
export default defineEventHandler(async (event) => {
  await requireMember(event)
  const row = await loadAttachment(useDb(), idParam(event), idParam(event, 'aid'))
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Keine Anlage' })
  setResponseHeaders(event, {
    'Content-Type': row.mime,
    'Cache-Control': 'private, max-age=86400',
    'Content-Security-Policy': 'default-src \'none\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return Buffer.from(row.data, 'base64')
})

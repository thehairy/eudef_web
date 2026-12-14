import { loadVehicleImage } from '../../../../lib/catalog-vehicles'

/** Fahrzeugbild (nur Mitglieder; beim Hochladen als PNG/JPG/WebP geprüft) */
export default defineEventHandler(async (event) => {
  await requireMember(event)
  const row = await loadVehicleImage(useDb(), idParam(event))
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Kein Fahrzeugbild' })
  setResponseHeaders(event, {
    'Content-Type': row.mime,
    'Cache-Control': 'private, max-age=31536000, immutable',
    'Content-Security-Policy': 'default-src \'none\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return row.data
})

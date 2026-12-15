import { loadVehicleKindImage } from '../../../../lib/catalog-vehicles'
import { kindParam } from '../../../../utils/vehicle-kinds'

/** Platzhalterbild einer Fahrzeugart (öffentlich wie die Arten; beim Hochladen als PNG/JPG/WebP geprüft) */
export default defineEventHandler(async (event) => {
  const row = await loadVehicleKindImage(useDb(), kindParam(event))
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Kein Platzhalterbild' })
  setResponseHeaders(event, {
    'Content-Type': row.mime,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Content-Security-Policy': 'default-src \'none\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return row.data
})

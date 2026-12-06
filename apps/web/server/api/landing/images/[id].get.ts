import { loadLandingImage } from '../../../lib/landing'

/** Bild der Landingpage ausliefern (öffentlich; beim Hochladen als PNG/JPG/WebP geprüft) */
export default defineEventHandler(async (event) => {
  const row = await loadLandingImage(useDb(), idParam(event))
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Kein Bild' })
  setResponseHeaders(event, {
    'Content-Type': row.mime,
    // Bilder ändern sich nie (neues Bild = neue ID)
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Content-Security-Policy': 'default-src \'none\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return Buffer.from(row.data, 'base64')
})

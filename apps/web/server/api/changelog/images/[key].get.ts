import { loadChangelogImage } from '../../../lib/changelog'

/**
 * Bild aus dem Changelog. Ohne Anmeldung, damit Discord das Titelbild laden kann; der Schlüssel ist zufällig
 * (32 Hex-Zeichen), Bilder lassen sich also nicht durchzählen.
 */
export default defineEventHandler(async (event) => {
  const row = await loadChangelogImage(useDb(), String(getRouterParam(event, 'key') ?? ''))
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Kein Bild' })
  setResponseHeaders(event, {
    'Content-Type': row.mime,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Content-Security-Policy': 'default-src \'none\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return Buffer.from(row.data, 'base64')
})

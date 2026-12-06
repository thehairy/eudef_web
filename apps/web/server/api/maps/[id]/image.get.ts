import { eq, schema as s } from '@eudef/db'

/** Kartenbild ausliefern (wie die Rangabzeichen öffentlich; beim Hochladen als PNG/JPG/WebP geprüft) */
export default defineEventHandler(async (event) => {
  const [row] = await useDb().select().from(s.catalogMapImage).where(eq(s.catalogMapImage.mapId, idParam(event)))
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Kein Kartenbild' })
  setResponseHeaders(event, {
    'Content-Type': row.mime,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Content-Security-Policy': 'default-src \'none\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return Buffer.from(row.data, 'base64')
})

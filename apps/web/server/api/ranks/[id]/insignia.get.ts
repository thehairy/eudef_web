import { eq, schema as s } from '@eudef/db'

/** Hochgeladenes Rangabzeichen ausliefern (öffentlich wie die mitgelieferten Abzeichen); SVG ohne Skripte per CSP */
export default defineEventHandler(async (event) => {
  const [row] = await useDb().select().from(s.rankInsignia).where(eq(s.rankInsignia.rankId, idParam(event)))
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Kein Abzeichen' })
  setResponseHeaders(event, {
    'Content-Type': row.mime,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Content-Security-Policy': 'default-src \'none\'; style-src \'unsafe-inline\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return Buffer.from(row.data, 'base64')
})

import { eq, schema as s } from '@eudef/db'
import { loadUpload } from '../../../lib/uploads'

/** Hochgeladenes Rangabzeichen ausliefern (öffentlich wie die mitgelieferten Abzeichen); SVG ohne Skripte per CSP */
export default defineEventHandler(async (event) => {
  const db = useDb()
  const [r] = await db.select({ uploadId: s.rank.insigniaUploadId }).from(s.rank).where(eq(s.rank.id, idParam(event)))
  const row = await loadUpload(db, r?.uploadId, 'rank_insignia')
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Kein Abzeichen' })
  setResponseHeaders(event, {
    'Content-Type': row.mime,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Content-Security-Policy': 'default-src \'none\'; style-src \'unsafe-inline\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return row.data
})

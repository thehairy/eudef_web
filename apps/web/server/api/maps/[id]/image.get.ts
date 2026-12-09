import { eq, schema as s } from '@eudef/db'
import { loadUpload } from '../../../lib/uploads'

/** Kartenbild ausliefern (wie die Rangabzeichen öffentlich; beim Hochladen als PNG/JPG/WebP geprüft) */
export default defineEventHandler(async (event) => {
  const db = useDb()
  const [m] = await db.select({ uploadId: s.catalogMap.imageUploadId }).from(s.catalogMap).where(eq(s.catalogMap.id, idParam(event)))
  const row = await loadUpload(db, m?.uploadId, 'map_image')
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Kein Kartenbild' })
  setResponseHeaders(event, {
    'Content-Type': row.mime,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Content-Security-Policy': 'default-src \'none\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return row.data
})

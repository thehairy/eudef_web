import { eq, schema as s } from '@eudef/db'
import { loadUpload } from '../../../lib/uploads'

/** Produktbild für Mitglieder (beim Hochladen als PNG/JPG/WebP geprüft); bewusst nicht unter /api/shop, damit die Verwaltung es auch bei ausgeschaltetem Shop sieht */
export default defineEventHandler(async (event) => {
  await requireMember(event)
  const db = useDb()
  const [p] = await db.select({ uploadId: s.shopProduct.imageUploadId }).from(s.shopProduct).where(eq(s.shopProduct.id, idParam(event)))
  const row = await loadUpload(db, p?.uploadId, 'shop_product')
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Kein Produktbild' })
  setResponseHeaders(event, {
    'Content-Type': row.mime,
    'Cache-Control': 'private, max-age=31536000, immutable',
    'Content-Security-Policy': 'default-src \'none\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return row.data
})

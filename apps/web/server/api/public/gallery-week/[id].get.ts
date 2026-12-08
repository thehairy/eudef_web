import { schema as s, eq } from '@eudef/db'
import { publicWeekly } from '../../../lib/gallery'
import { loadUpload } from '../../../lib/uploads'

/** Datei des aktuellen Bilds der Woche für Gäste; jedes andere Bild bleibt hinter der Anmeldung */
export default defineEventHandler(async (event) => {
  const db = useDb()
  const p = await publicWeekly(db)
  if (!p || p.id !== idParam(event)) throw createError({ statusCode: 404, statusMessage: 'Kein Bild' })
  const [img] = await db.select({ uploadId: s.galleryImage.largeUploadId }).from(s.galleryImage).where(eq(s.galleryImage.id, p.id))
  const f = await loadUpload(db, img?.uploadId, 'gallery')
  if (!f) throw createError({ statusCode: 404, statusMessage: 'Kein Bild' })
  setResponseHeaders(event, {
    'Content-Type': f.mime,
    'Cache-Control': 'public, max-age=3600',
    'Content-Security-Policy': 'default-src \'none\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return f.data
})

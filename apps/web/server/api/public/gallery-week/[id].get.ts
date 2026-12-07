import { schema as s, and, eq } from '@eudef/db'
import { publicWeekly } from '../../../lib/gallery'

/** Datei des aktuellen Bilds der Woche für Gäste; jedes andere Bild bleibt hinter der Anmeldung */
export default defineEventHandler(async (event) => {
  const db = useDb()
  const p = await publicWeekly(db)
  if (!p || p.id !== idParam(event)) throw createError({ statusCode: 404, statusMessage: 'Kein Bild' })
  const [f] = await db.select({ mime: s.galleryFile.mime, data: s.galleryFile.data }).from(s.galleryFile)
    .where(and(eq(s.galleryFile.imageId, p.id), eq(s.galleryFile.variant, 'large')))
  if (!f) throw createError({ statusCode: 404, statusMessage: 'Kein Bild' })
  setResponseHeaders(event, {
    'Content-Type': f.mime,
    'Cache-Control': 'public, max-age=3600',
    'Content-Security-Policy': 'default-src \'none\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return f.data
})

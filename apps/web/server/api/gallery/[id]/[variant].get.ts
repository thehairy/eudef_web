import { loadGalleryFile } from '../../../lib/gallery'

/** Bilddatei (Vorschau oder groß) nur für Mitglieder; Bilder ändern sich nie, deshalb langer Browser-Cache */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const variant = getRouterParam(event, 'variant')
  if (variant !== 'large' && variant !== 'thumb') throw createError({ statusCode: 404, statusMessage: 'Nicht gefunden' })
  const f = await loadGalleryFile(useDb(), viewerOf(auth), idParam(event), variant)
  if (!f) throw createError({ statusCode: 404, statusMessage: 'Kein Bild' })
  setResponseHeaders(event, {
    'Content-Type': f.mime,
    // Ausgeblendete und gelöschte Bilder nicht lange im Cache halten, sichtbare ein Jahr
    'Cache-Control': f.status === 'visible' ? 'private, max-age=31536000, immutable' : 'private, no-store',
    'Content-Security-Policy': 'default-src \'none\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return f.data
})

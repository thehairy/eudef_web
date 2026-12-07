import { galleryAdmin } from '../../../lib/gallery'

/** Adminpanel › Portal & Rechte › Galerie: Gemeldet, Neu, Papierkorb, Protokoll, Einstellungen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'gallery.moderate')
  setHeader(event, 'cache-control', 'no-store')
  return galleryAdmin(useDb(), viewerOf(auth))
})

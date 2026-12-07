import { loadWishFile } from '../../../lib/portal-wishes'

/** Datei eines Tickets: Bilder werden angezeigt, alles andere heruntergeladen; nie als Seite ausgeführt */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const f = await loadWishFile(useDb(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser }, idParam(event))
  if (!f) throw createError({ statusCode: 404, statusMessage: 'Datei nicht gefunden' })
  const inline = f.mime.startsWith('image/') || f.mime === 'application/pdf'
  setResponseHeaders(event, {
    'Content-Type': f.mime === 'text/plain' ? 'text/plain; charset=utf-8' : f.mime,
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    'Cache-Control': 'private, no-store',
    'Content-Security-Policy': 'default-src \'none\'; img-src \'self\'; style-src \'unsafe-inline\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return f.data
})

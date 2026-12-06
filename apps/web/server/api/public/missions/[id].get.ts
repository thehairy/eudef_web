import { loadPublishedLanding } from '../../../lib/landing'
import { guestMission } from '../../../lib/public-mission'

/** Gastansicht einer veröffentlichten Mission (/einsatz/<id>); eine Minute zwischengespeichert */
export default defineCachedEventHandler(async (event) => {
  const db = useDb()
  const { page } = await loadPublishedLanding(db)
  const m = await guestMission(db, idParam(event), page)
  if (!m) throw createError({ statusCode: 404, statusMessage: 'Mission nicht gefunden' })
  return m
}, { maxAge: 60, name: 'public-mission', getKey: event => String(Number(getRouterParam(event, 'id')) || 0), swr: false })

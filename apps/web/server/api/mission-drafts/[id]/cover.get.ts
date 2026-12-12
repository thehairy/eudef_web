import { loadDraftCover } from '../../../lib/mission-cover'

/** Missionsbild des eigenen Entwurfs ausliefern (WUN-44) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'mission.create')
  const row = await loadDraftCover(useDb(), auth.memberId, idParam(event))
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Kein Missionsbild' })
  setResponseHeaders(event, {
    'Content-Type': row.mime,
    'Cache-Control': 'private, max-age=31536000, immutable',
    'Content-Security-Policy': 'default-src \'none\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return row.data
})

import { loadMissionCover } from '../../../lib/mission-cover'

/** Missionsbild ausliefern (WUN-44): veröffentlichte/beendete Missionen öffentlich wie Kartenbilder, sonst nur Mitglieder */
export default defineEventHandler(async (event) => {
  const row = await loadMissionCover(useDb(), idParam(event))
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Kein Missionsbild' })
  if (!row.public) await requireMember(event)
  setResponseHeaders(event, {
    'Content-Type': row.mime,
    // Neue Bilder bekommen eine neue Adresse (?v=Upload-ID), deshalb darf lange gecacht werden
    'Cache-Control': `${row.public ? 'public' : 'private'}, max-age=31536000, immutable`,
    'Content-Security-Policy': 'default-src \'none\'; sandbox',
    'X-Content-Type-Options': 'nosniff',
  })
  return row.data
})

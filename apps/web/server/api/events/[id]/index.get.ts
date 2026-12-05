import { eventView } from '../../../lib/event'

/** Vergangenes Event mit AAR, Besetzung, Fehlen und Feedback (AA-23, AA-30) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const data = await eventView(useDb(), idParam(event), viewerOf(auth))
  if (!data) throw createError({ statusCode: 404, statusMessage: 'Event nicht gefunden' })
  return data
})

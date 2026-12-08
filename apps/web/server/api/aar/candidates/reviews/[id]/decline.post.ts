import { declineReview } from '../../../../../lib/candidates'

/** Anfrage zur Anwärter-Bewertung ablehnen */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  await runService(() => declineReview(useDb(), viewerOf(auth), idParam(event)))
  return { ok: true }
})

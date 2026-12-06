import { deletePersonFeedback } from '../../lib/feedback-admin'

/** Feedback an eine Person löschen (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  await runService(() => deletePersonFeedback(useDb(), viewerOf(auth), idParam(event)))
  return { ok: true }
})

import { deleteMissionFeedback } from '../../../../lib/feedback-admin'

/** Ein abgegebenes Pflicht-Feedback löschen (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  await runService(() => deleteMissionFeedback(useDb(), viewerOf(auth), idParam(event), idParam(event, 'feedbackId')))
  return { ok: true }
})

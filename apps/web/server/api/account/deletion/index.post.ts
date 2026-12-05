import { requestDeletion } from '../../../lib/privacy'

/** Löschung der eigenen Daten beauftragen (DS-04); die Rückfrage stellt die Oberfläche */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event, ['member', 'discharged'])
  await runService(() => requestDeletion(useDb(), auth.memberId))
  return { ok: true }
})

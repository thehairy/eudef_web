import { withdrawDeletion } from '../../../lib/privacy'

/** Eigenen Löschauftrag zurückziehen, solange er nicht ausgeführt ist (DS-04) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event, ['member', 'discharged'])
  await runService(() => withdrawDeletion(useDb(), auth.memberId))
  return { ok: true }
})

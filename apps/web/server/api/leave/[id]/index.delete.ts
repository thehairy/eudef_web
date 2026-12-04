import { withdrawLeave } from '../../../lib/member-admin'

/** Eigenen offenen Antrag zurückziehen */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  await runService(() => withdrawLeave(useDb(), auth.memberId, idParam(event)))
  return { ok: true }
})

import { acknowledge } from '../../../lib/notifications'

/** Pflicht-Benachrichtigung bestätigen („Gelesen und verstanden“) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const id = idParam(event)
  return runService(() => acknowledge(useDb(), auth.memberId, id))
})

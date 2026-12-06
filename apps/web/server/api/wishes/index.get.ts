import { myWishes } from '../../lib/portal-wishes'

/** Eigene Einreichungen zu „Feedback & Wünsche“ mit Stand und Antwort */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return { wishes: await myWishes(useDb(), auth.memberId) }
})

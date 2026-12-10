import { myRequests } from '../../../lib/shop-requests'

/** Eigene Anfragen (Meine Bibliothek › Anfragen) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return myRequests(useDb(), auth.memberId)
})

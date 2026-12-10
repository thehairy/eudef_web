import { requestActorOf } from '../../../lib/shop-request-body'
import { requestView } from '../../../lib/shop-requests'

/** Eigene Anfrage mit Verlauf und Zeitplan */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => requestView(useDb(), idParam(event), requestActorOf(auth), 'buyer'))
})

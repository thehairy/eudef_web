import { requestActorOf } from '../../../../lib/shop-request-body'
import { sellerRequestView } from '../../../../lib/shop-market'

/** Auftrag als Anbieter (nur eigene) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => sellerRequestView(useDb(), requestActorOf(auth), idParam(event)))
})

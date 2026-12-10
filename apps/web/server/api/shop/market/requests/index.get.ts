import { requestActorOf } from '../../../../lib/shop-request-body'
import { sellerRequests } from '../../../../lib/shop-market'

/** Aufträge an mich als Anbieter auf dem Marktplatz */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return sellerRequests(useDb(), requestActorOf(auth))
})

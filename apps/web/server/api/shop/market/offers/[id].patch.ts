import { MarketOfferBody } from '../../../../lib/shop-market-body'
import { requestActorOf } from '../../../../lib/shop-request-body'
import { saveOffer } from '../../../../lib/shop-market'

/** Eigenes Angebot ändern; Änderungen am Inhalt brauchen eine neue Freigabe */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, MarketOfferBody.parse)
  return runService(() => saveOffer(useDb(), requestActorOf(auth), idParam(event), body))
})

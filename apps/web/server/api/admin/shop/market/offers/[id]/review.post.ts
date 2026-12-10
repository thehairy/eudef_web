import { MarketReviewBody } from '../../../../../../lib/shop-market-body'
import { requestActorOf } from '../../../../../../lib/shop-request-body'
import { reviewOffer } from '../../../../../../lib/shop-market'

/** Angebot freigeben oder mit Begründung ablehnen („Dienstleistungen verwalten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.services')
  const body = await readValidatedBody(event, MarketReviewBody.parse)
  return runService(() => reviewOffer(useDb(), requestActorOf(auth), idParam(event), body))
})

import { requestActorOf } from '../../../../lib/shop-request-body'
import { myOffers } from '../../../../lib/shop-market'

/** Meine Bibliothek › Marktplatz: Regeln, Gebühr, Höchstpreis und eigene Angebote (Schalter shop.market) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return myOffers(useDb(), requestActorOf(auth))
})

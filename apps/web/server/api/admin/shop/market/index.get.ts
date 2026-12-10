import { requestActorOf } from '../../../../lib/shop-request-body'
import { marketAdmin } from '../../../../lib/shop-market'

/** Adminpanel › Shop › Marktplatz: Freigaben, Angebote, Aufträge, Streitfälle, Einstellungen */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['shop.services', 'shop.purchases'])
  return marketAdmin(useDb(), requestActorOf(auth))
})

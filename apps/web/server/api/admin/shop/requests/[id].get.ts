import { requestActorOf } from '../../../../lib/shop-request-body'
import { requestView } from '../../../../lib/shop-requests'

/** Anfrage als Prüfer bzw. Anbieter (das Recht der Art prüft requestView) */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['shop.custom', 'shop.services'])
  return runService(() => requestView(useDb(), idParam(event), requestActorOf(auth), 'provider'))
})

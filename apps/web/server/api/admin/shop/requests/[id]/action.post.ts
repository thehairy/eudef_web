import { RequestActionBody, requestActorOf } from '../../../../../lib/shop-request-body'
import { actOnRequest } from '../../../../../lib/shop-requests'

/** Schritt als Prüfer bzw. Anbieter (das Recht der Art prüft actOnRequest) */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['shop.custom', 'shop.services'])
  const body = await readValidatedBody(event, RequestActionBody.parse)
  return runService(() => actOnRequest(useDb(), requestActorOf(auth), idParam(event), 'provider', body))
})

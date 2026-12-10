import { RequestActionBody, requestActorOf } from '../../../../../../lib/shop-request-body'
import { actOnRequest } from '../../../../../../lib/shop-requests'

/** Im Adminpanel nur kommentieren (actOnRequest lässt bei fremden Marktplatz-Aufträgen nichts anderes zu) */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['shop.services', 'shop.purchases'])
  const body = await readValidatedBody(event, RequestActionBody.parse)
  return runService(() => actOnRequest(useDb(), requestActorOf(auth), idParam(event), 'provider', body))
})

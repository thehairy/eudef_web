import { RequestActionBody, requestActorOf } from '../../../../../../lib/shop-request-body'
import { actOnRequest } from '../../../../../../lib/shop-requests'
import { weaponClassNames } from '../../../../../../lib/weapon-classes'

/** Im Adminpanel nur kommentieren (actOnRequest lässt bei fremden Marktplatz-Aufträgen nichts anderes zu) */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['shop.services', 'shop.purchases'])
  const body = await readValidatedBody(event, RequestActionBody.parse)
  return runService(async () => {
    const pools = body.scopeClasses?.length ? await weaponClassNames(useDb(), useArmaEnv()) : undefined
    return actOnRequest(useDb(), requestActorOf(auth), idParam(event), 'provider', body, new Date(), pools)
  })
})

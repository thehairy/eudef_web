import { RequestActionBody, requestActorOf } from '../../../../../lib/shop-request-body'
import { actOnRequest } from '../../../../../lib/shop-requests'
import { weaponClassNames } from '../../../../../lib/weapon-classes'

/** Schritt als Prüfer bzw. Anbieter (das Recht der Art prüft actOnRequest) */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['shop.custom', 'shop.services'])
  const body = await readValidatedBody(event, RequestActionBody.parse)
  return runService(async () => {
    const pools = body.scopeClasses?.length ? await weaponClassNames(useDb(), useArmaEnv()) : undefined
    return actOnRequest(useDb(), requestActorOf(auth), idParam(event), 'provider', body, new Date(), pools)
  })
})

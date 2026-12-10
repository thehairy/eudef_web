import { RequestActionBody, requestActorOf } from '../../../../lib/shop-request-body'
import { actOnRequest } from '../../../../lib/shop-requests'

/** Schritt als Käufer: zustimmen, Gegenvorschlag, Limitierung annehmen/ablehnen, antworten, kommentieren, stornieren */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, RequestActionBody.parse)
  return runService(() => actOnRequest(useDb(), requestActorOf(auth), idParam(event), 'buyer', body))
})

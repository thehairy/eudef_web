import { RequestActionBody, requestActorOf } from '../../../../../lib/shop-request-body'
import { sellerAct } from '../../../../../lib/shop-market'

/** Schritt als Anbieter auf dem Marktplatz: Angebot, Rückfrage, Zeitplan, Abschluss, Storno, Streit */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, RequestActionBody.parse)
  return runService(() => sellerAct(useDb(), requestActorOf(auth), idParam(event), body))
})

import { MarketDisputeBody } from '../../../../../../lib/shop-market-body'
import { requestActorOf } from '../../../../../../lib/shop-request-body'
import { settleDispute } from '../../../../../../lib/shop-market'

/** Streit klären (aufteilen und schließen) oder abweisen; Recht laut Einstellung, nie durch Beteiligte */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, MarketDisputeBody.parse)
  return runService(() => settleDispute(useDb(), requestActorOf(auth), idParam(event), body))
})

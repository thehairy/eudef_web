import { requestActorOf } from '../../../../../lib/shop-request-body'
import { marketRequestView } from '../../../../../lib/shop-market'

/** Auftrag im Adminpanel: kommentieren, Streit klären (wer laut Einstellung darf) */
export default defineEventHandler(async (event) => {
  const auth = await requireAnyPermission(event, ['shop.services', 'shop.purchases'])
  return runService(() => marketRequestView(useDb(), requestActorOf(auth), idParam(event)))
})

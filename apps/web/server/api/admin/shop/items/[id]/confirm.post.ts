import { confirmItem } from '../../../../../lib/shop-library'

/** Kauf bestätigen (Recht „Käufe bestätigen und erstatten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.purchases')
  return runService(() => confirmItem(useDb(), actorOf(auth), idParam(event)))
})

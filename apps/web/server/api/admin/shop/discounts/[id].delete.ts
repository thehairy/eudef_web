import { deleteDiscount } from '../../../../lib/shop-discounts'

/** Event oder Aktion löschen (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  return runService(() => deleteDiscount(useDb(), actorOf(auth), idParam(event)))
})

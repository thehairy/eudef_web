import { deleteCoupon } from '../../../../lib/shop-discounts'

/** Gutschein löschen, nur ohne Einlösungen (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  return runService(() => deleteCoupon(useDb(), actorOf(auth), idParam(event)))
})

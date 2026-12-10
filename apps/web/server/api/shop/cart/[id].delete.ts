import { removeFromCart } from '../../../lib/shop'

/** Produkt aus dem Warenkorb nehmen */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => removeFromCart(useDb(), auth.memberId, idParam(event)))
})

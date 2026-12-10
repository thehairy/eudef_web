import { cartView } from '../../../lib/shop'

/** Warenkorb mit Prüfung wie beim Kauf */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return cartView(useDb(), auth.memberId)
})

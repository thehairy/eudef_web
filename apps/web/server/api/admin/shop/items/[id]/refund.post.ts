import { AmountReason } from '../../../../../lib/shop-body'
import { refundItem } from '../../../../../lib/shop-library'

/** Erstatten: Item endet, Betrag bis zum gezahlten Preis (Recht „Käufe bestätigen und erstatten“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.purchases')
  const body = await readValidatedBody(event, AmountReason.parse)
  return runService(() => refundItem(useDb(), actorOf(auth), idParam(event), body))
})

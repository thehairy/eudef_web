import { AmountReason } from '../../../../../lib/shop-body'
import { removeItem } from '../../../../../lib/shop-library'

/** Kauf ganz entfernen mit wählbarer Erstattung (nur Superuser); steht im Kaufprotokoll */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, AmountReason.parse)
  return runService(() => removeItem(useDb(), actorOf(auth), idParam(event), body))
})

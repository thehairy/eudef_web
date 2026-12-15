import { featureEnabled } from '../../../../lib/feature-flags'
import { grantOptions } from '../../../../lib/shop-grants'

/** WUN-65: Auswahl fürs Vergeben (Recht „Käufe bestätigen und erstatten“, Schalter shop.grants) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.purchases')
  const db = useDb()
  if (!await featureEnabled(db, 'shop.grants', { id: auth.memberId, isSuperuser: auth.card.isSuperuser })) throw createError({ statusCode: 404, statusMessage: 'Nicht gefunden' })
  return grantOptions(db)
})

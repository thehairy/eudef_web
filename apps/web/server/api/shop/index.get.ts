import { featureEnabled } from '../../lib/feature-flags'
import { shopView } from '../../lib/shop'

/** 08 Shop: sichtbare Produkte mit eigenem Stand (hinter dem Feature-Schalter shop.catalog; Marktplatz mit shop.market) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  const market = await featureEnabled(db, 'shop.market', { id: auth.memberId, isSuperuser: auth.card.isSuperuser })
  return shopView(db, auth.memberId, { market })
})

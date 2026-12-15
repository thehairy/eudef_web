import { featureEnabled } from '../../../../lib/feature-flags'
import { GrantBody } from '../../../../lib/shop-grant-body'
import { grantItems } from '../../../../lib/shop-grants'
import { weaponClassNames } from '../../../../lib/weapon-classes'

/**
 * WUN-65: Produkt aus dem Katalog oder individuelles Item ohne Credits vergeben (Belohnung, Gewinn). Recht „Käufe
 * bestätigen und erstatten“, Schalter shop.grants; steht im Kaufprotokoll.
 */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.purchases')
  const db = useDb()
  if (!await featureEnabled(db, 'shop.grants', { id: auth.memberId, isSuperuser: auth.card.isSuperuser })) throw createError({ statusCode: 404, statusMessage: 'Nicht gefunden' })
  const body = await readValidatedBody(event, GrantBody.parse)
  return runService(async () => {
    const pools = body.item.kind === 'custom' && body.item.scope !== 'alle' ? await weaponClassNames(db, useArmaEnv()) : undefined
    return grantItems(db, actorOf(auth), body, { pools })
  })
})

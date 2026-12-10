import { featureEnabled } from '../../../lib/feature-flags'
import { NewRequestBody } from '../../../lib/shop-request-body'
import { createRequest } from '../../../lib/shop-requests'

/** Individuelles Item oder Dienstleistung anfragen; individuelle Items auch als Geschenk (Schalter shop.gifts) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, NewRequestBody.parse)
  const db = useDb()
  if (body.giftToId != null && !await featureEnabled(db, 'shop.gifts', { id: auth.memberId, isSuperuser: auth.card.isSuperuser })) {
    throw createError({ statusCode: 403, statusMessage: 'Geschenke sind noch nicht freigeschaltet.' })
  }
  const viewer = { id: auth.memberId, isSuperuser: auth.card.isSuperuser }
  const market = await featureEnabled(db, 'shop.market', viewer)
  return runService(() => createRequest(db, auth.memberId, body, new Date(), { market }))
})

import { z } from 'zod'
import { isArsenalName } from '@eudef/domain'
import { requestActorOf } from '../../../../../lib/shop-request-body'
import { changeUnlockedItem } from '../../../../../lib/shop-requests'
import { weaponClassNames } from '../../../../../lib/weapon-classes'

const Body = z.object({
  className: z.string().max(255),
  scope: z.enum(['alle', 'nur', 'ausser']),
  scopeClasses: z.array(z.string().refine(isArsenalName, 'Ungültige Waffenklasse.')).max(20),
  comment: z.string().max(2000).optional(),
})

/** Freigeschaltetes individuelles Item ändern (Klassenname, Limitierung); „Individuelle Items prüfen“ */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'shop.custom')
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => {
    const pools = body.scope === 'alle' ? undefined : await weaponClassNames(useDb(), useArmaEnv())
    return changeUnlockedItem(useDb(), requestActorOf(auth), idParam(event), body, new Date(), pools)
  })
})

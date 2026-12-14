import { z } from 'zod'
import { listCtx } from '../../../../lib/arsenal-lists'
import { setTypeLoadout } from '../../../../lib/arsenal-loadouts'

const Body = z.object({ typ: z.string().max(64), loadout: z.string().trim().min(1).max(64), on: z.boolean() })

/** Matrix: alle Items eines Typs einem Arsenal zuordnen oder daraus entfernen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => setTypeLoadout(useDb(), await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser }), actorOf(auth), body.typ, body.loadout, body.on))
})

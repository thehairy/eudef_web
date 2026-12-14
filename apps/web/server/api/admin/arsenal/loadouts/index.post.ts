import { z } from 'zod'
import { requireArsenalLists } from '../../../../lib/arsenal-migrate'
import { saveLoadout } from '../../../../lib/arsenal-loadouts'

const Body = z.object({ name: z.string().trim().min(1).max(64), note: z.string().max(200).default('') })

/** Arsenal in die Namensliste aufnehmen oder seine Notiz ändern */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => {
    await requireArsenalLists(useDb(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser })
    return saveLoadout(useDb(), actorOf(auth), body.name, body.note)
  })
})

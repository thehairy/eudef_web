import { z } from 'zod'
import { listCtx } from '../../../../lib/arsenal-lists'
import { changeLoadout } from '../../../../lib/arsenal-loadouts'

const Name = z.string().trim().min(1).max(64)
const Body = z.object({
  name: Name,
  op: z.discriminatedUnion('action', [
    z.object({ action: z.literal('rename'), to: Name }),
    z.object({ action: z.literal('copy'), to: Name }),
    z.object({ action: z.literal('delete') }),
  ]),
})

/** Ganzes Arsenal umbenennen, kopieren oder löschen (schreibt die Zuordnung um) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => changeLoadout(useDb(), await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser }), actorOf(auth), body.name, body.op))
})

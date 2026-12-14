import { z } from 'zod'
import { changeListGroup, listCtx, listKindOf } from '../../../../../lib/arsenal-lists'

const Name = z.string().trim().min(1).max(64)
const Op = z.discriminatedUnion('action', [
  z.object({ action: z.literal('rename'), to: Name }),
  z.object({ action: z.literal('copy'), to: Name }),
  z.object({ action: z.literal('delete') }),
])
const Body = z.object({ group: Name, op: Op })

/** Neue Struktur: ganze Klasse (bzw. Typ) umbenennen, kopieren oder löschen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'arsenal.edit')
  const body = await readValidatedBody(event, Body.parse)
  return runService(async () => {
    const kind = listKindOf(getRouterParam(event, 'kind'))
    const ctx = await listCtx(useDb(), useArmaEnv(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser })
    return changeListGroup(useDb(), ctx, actorOf(auth), kind, body.group, body.op)
  })
})

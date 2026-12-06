import { z } from 'zod'
import { autoAssign, setGroupOpen, zeusAssign, zeusConfirm, zeusRemove } from '../../../lib/mission-actions'

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('assign'), key: z.string().max(48), memberId: z.number().int().positive(), fixed: z.boolean().optional() }),
  z.object({ action: z.literal('confirm'), key: z.string().max(48) }),
  z.object({ action: z.literal('remove'), key: z.string().max(48) }),
  z.object({ action: z.literal('open'), groupKey: z.string().max(32), open: z.boolean() }),
  z.object({ action: z.literal('auto') }),
])

/** Zeus-Modus: einteilen, bestätigen, entfernen, Gruppe freigeben, „Jetzt verteilen“ (ME-19, SR-23) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const v = viewerOf(auth)
  const id = idParam(event)
  return runService(async () => {
    switch (body.action) {
      case 'assign': return zeusAssign(db, v, id, body.key, body.memberId, { fixed: body.fixed })
      case 'confirm': return zeusConfirm(db, v, id, body.key)
      case 'remove': return zeusRemove(db, v, id, body.key)
      case 'open': return setGroupOpen(db, v, id, body.groupKey, body.open)
      case 'auto': return autoAssign(db, v, id)
    }
  })
})

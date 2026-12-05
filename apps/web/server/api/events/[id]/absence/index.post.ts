import { z } from 'zod'
import { attendAbsence, decideOpenAbsence, setAbsence } from '../../../../lib/event'

const Id = z.number().int().positive()
const Body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('set'), memberId: Id, status: z.enum(['unexcused', 'excused']), reason: z.string().max(512).default('') }),
  z.object({ op: z.literal('decide'), memberId: Id, approve: z.boolean(), reason: z.string().max(512).default('') }),
  z.object({ op: z.literal('attended'), memberId: Id }),
])

/** Fehlen umstellen, nachtragen, „doch teilgenommen“ oder offene Abmeldung entscheiden (AA-19, AA-28) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const v = viewerOf(auth)
  await runService(() => body.op === 'set'
    ? setAbsence(db, v, idParam(event), body)
    : body.op === 'attended'
      ? attendAbsence(db, v, idParam(event), body.memberId)
      : decideOpenAbsence(db, v, idParam(event), body))
  return { ok: true }
})

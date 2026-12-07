import { z } from 'zod'
import { objectReport, reportEvent, withdrawReport } from '../../../lib/bingo'

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('report'), ref: z.string().max(24) }),
  z.object({ action: z.literal('withdraw'), reportId: z.number().int().positive() }),
  z.object({ action: z.literal('object'), reportId: z.number().int().positive(), on: z.boolean() }),
])

/** Ereignis melden, eigene Meldung zurücknehmen, Einspruch einlegen oder zurückziehen */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const id = idParam(event)
  const actor = actorOf(auth)
  return runService(() => {
    if (body.action === 'report') return reportEvent(db, id, actor, body.ref)
    if (body.action === 'withdraw') return withdrawReport(db, id, actor, body.reportId)
    return objectReport(db, id, actor, body.reportId, body.on)
  })
})

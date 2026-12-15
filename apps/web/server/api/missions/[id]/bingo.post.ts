import { z } from 'zod'
import { reportEvent, withdrawReport } from '../../../lib/bingo'

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('report'), ref: z.string().max(24) }),
  z.object({ action: z.literal('withdraw'), reportId: z.number().int().positive() }),
])

/** Feld auf der eigenen Karte abhaken oder die eigene Abhakung zurücknehmen */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const id = idParam(event)
  const actor = actorOf(auth)
  return runService(() => body.action === 'report' ? reportEvent(db, id, actor, body.ref) : withdrawReport(db, id, actor, body.reportId))
})

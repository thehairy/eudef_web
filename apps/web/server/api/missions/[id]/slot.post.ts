import { z } from 'zod'
import { leaveSlot, randomSlot, takeOverSlot, takeSlot } from '../../../lib/mission-actions'

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('take'), key: z.string().max(48), dlcConfirmed: z.boolean().optional() }),
  z.object({ action: z.literal('takeover'), key: z.string().max(48), dlcConfirmed: z.boolean().optional() }),
  z.object({ action: z.literal('leave') }),
  z.object({ action: z.literal('random'), dlcConfirmed: z.boolean().optional() }),
])

/** Slotten: nehmen, übernehmen, austragen, zufällig (MI-14 bis MI-17, MI-20) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const v = viewerOf(auth)
  const id = idParam(event)
  return runService(async () => {
    switch (body.action) {
      case 'take': return takeSlot(db, v, id, body.key, body)
      case 'takeover': return takeOverSlot(db, v, id, body.key, body)
      case 'leave': return leaveSlot(db, v, id)
      case 'random': return randomSlot(db, v, id, body)
    }
  })
})

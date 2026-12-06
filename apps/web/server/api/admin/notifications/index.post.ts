import { z } from 'zod'
import { SendInput, saveWelcome, sendToAll, WelcomeTemplate, withdraw } from '../../../lib/notifications'

const Body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('send'), message: SendInput }),
  z.object({ op: z.literal('withdraw'), id: z.number().int().positive() }),
  z.object({ op: z.literal('welcome'), template: WelcomeTemplate }),
])

/** Benachrichtigungen versenden, zurückziehen, Willkommensnachricht pflegen: „Benachrichtigungen versenden“ (notify.send) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'notify.send')
  const body = await readValidatedBody(event, Body.parse)
  const db = useDb()
  const actor = actorOf(auth)
  return runService(async () => {
    switch (body.op) {
      case 'send': return sendToAll(db, actor, body.message)
      case 'withdraw': return withdraw(db, actor, body.id)
      case 'welcome': return saveWelcome(db, actor, body.template)
    }
  })
})

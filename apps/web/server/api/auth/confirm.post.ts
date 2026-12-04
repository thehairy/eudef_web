import { z } from 'zod'
import { describeDevice } from '@eudef/domain'
import { confirmIdentity, denyIdentity, writeLoginLog } from '../../lib/accounts'

const Body = z.object({ answer: z.enum(['yes', 'no']) })

/** „Bist du das?“ – Ja verbindet einmalig fest (ZK-02), Nein führt zu „Keine Akte“ */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event, ['confirm'])
  const { answer } = await readValidatedBody(event, Body.parse)
  const identity = auth.identity!
  const db = useDb()
  if (answer === 'yes') {
    await confirmIdentity(db, { discordId: auth.discordId, discordName: auth.discord?.name ?? '', identity })
    await writeLoginLog(db, identity.memberId, { device: describeDevice(getHeader(event, 'user-agent')), ip: requestIp(event) })
  }
  else {
    await denyIdentity(db, { discordId: auth.discordId, identity })
  }
  return { ok: true }
})

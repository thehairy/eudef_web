import { z } from 'zod'
import { sendLinkCode } from '../../../lib/teamspeak/link'

const Body = z.object({ clid: z.number().int().positive() })

/** Konto: Bestätigungscode per TeamSpeak-Privatnachricht an den gewählten Client schicken */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const { clid } = await readValidatedBody(event, Body.parse)
  return runService(() => sendLinkCode(useDb(), useTsEnv(), auth.memberId, clid))
})

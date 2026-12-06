import { z } from 'zod'
import { confirmLinkCode } from '../../../lib/teamspeak/link'

const Body = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Der Code hat 6 Ziffern.') })

/** Konto: Code prüfen, TeamSpeak-Identität bestätigt verknüpfen (AN-05) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const { code } = await readValidatedBody(event, Body.parse)
  return runService(() => confirmLinkCode(useDb(), auth.memberId, code))
})

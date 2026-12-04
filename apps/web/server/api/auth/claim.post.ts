import { z } from 'zod'
import { requestClaim } from '../../lib/accounts'

const Body = z.object({
  callsign: z.string().trim().min(1, 'Bitte gib dein Callsign ein.').max(64),
})

/** „Konto zuordnen“: Callsign eingeben, Zuordnung anfragen (ZK-05, ZK-11) */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event, ['new', 'guest', 'claim_pending'])
  const { callsign } = await readValidatedBody(event, Body.parse)
  await requestClaim(useDb(), { discordId: auth.discordId, discordName: auth.discord?.name ?? '', callsign })
  return { ok: true }
})

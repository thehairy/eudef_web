import { z } from 'zod'
import { linkDiscord } from '../../../lib/member-admin'

const Body = z.object({ discordId: z.string().trim().max(32) })

/** Verwaltung: Discord-Konto verbinden (DO-22); die Person bestätigt bei der nächsten Anmeldung */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.discord')
  const { discordId } = await readValidatedBody(event, Body.parse)
  await runService(() => linkDiscord(useDb(), actorOf(auth), idParam(event), discordId))
  return { ok: true }
})

import { unlinkDiscord } from '../../../lib/member-admin'

/** Verwaltung: Discord-Verbindung trennen (DO-22) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.discord')
  await runService(() => unlinkDiscord(useDb(), actorOf(auth), idParam(event)))
  return { ok: true }
})

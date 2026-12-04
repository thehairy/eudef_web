import { createProfile } from '../../lib/accounts'

/** „Ich bin neu – Profil anlegen“ (ZK-04); freigeschaltet wird erst mit der Mitglieder-Rolle */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event, ['new'])
  await createProfile(useDb(), auth.discordId)
  return { ok: true }
})

import { deleteOwnDeployToken } from '../../../lib/deploy-token'

/** 02 Deploy: eigenes GitHub-Token entfernen (danach gilt wieder das Token aus der Umgebung, falls gesetzt) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  await deleteOwnDeployToken(useDb(), actorOf(auth))
  return { ok: true }
})

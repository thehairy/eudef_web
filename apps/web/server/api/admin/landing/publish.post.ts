import { publishLanding } from '../../../lib/landing'

/** 06.10 Entwurf veröffentlichen; Fehler in der Prüfliste sperren */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'landing.edit')
  const result = await runService(() => publishLanding(useDb(), actorOf(auth)))
  return result
})

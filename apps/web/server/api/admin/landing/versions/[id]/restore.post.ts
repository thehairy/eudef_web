import { restoreLandingVersion } from '../../../../../lib/landing'

/** 06.10 Ältere Version als Entwurf laden */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'landing.edit')
  await runService(() => restoreLandingVersion(useDb(), actorOf(auth), idParam(event)))
  return { ok: true }
})

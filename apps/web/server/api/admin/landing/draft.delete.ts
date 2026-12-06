import { discardLandingDraft } from '../../../lib/landing'

/** 06.10 Entwurf verwerfen: zurück auf die öffentliche Seite */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'landing.edit')
  await runService(() => discardLandingDraft(useDb(), actorOf(auth)))
  return { ok: true }
})

import { discardStagedFile } from '../../../lib/portal-wishes'

/** Vorab hochgeladene, noch nicht abgeschickte Datei wieder entfernen */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return runService(() => discardStagedFile(useDb(), actorOf(auth), idParam(event)))
})

import { writeConfig } from '../../../lib/deploy'
import { UpdateInput, updateWish } from '../../../lib/portal-wishes'

/**
 * Ticket gebündelt speichern: Art, Stand, Priorität, Zuständig, PRs, Kommentar, Dateien; höchstens eine Nachricht (nur Superuser).
 * Neu verknüpfte PRs bekommen einen kurzen Kommentar mit der Ticketnummer (eigenes Token vor Deploy- vor Portal-Token).
 */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const id = idParam(event)
  const body = await readValidatedBody(event, UpdateInput.parse)
  const link = body.pulls?.length
    ? { cfg: writeConfig(githubConfig(event), await deployConfigFor(event, auth.memberId)), origin: siteOrigin(event) }
    : null
  return runService(() => updateWish(useDb(), actorOf(auth), id, body, new Date(), link))
})

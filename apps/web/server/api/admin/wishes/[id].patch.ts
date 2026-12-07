import { UpdateInput, updateWish } from '../../../lib/portal-wishes'

/** Ticket gebündelt speichern: Art, Stand, Priorität, Zuständig, PRs, Kommentar, Dateien; höchstens eine Nachricht (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const id = idParam(event)
  const body = await readValidatedBody(event, UpdateInput.parse)
  return runService(() => updateWish(useDb(), actorOf(auth), id, body))
})

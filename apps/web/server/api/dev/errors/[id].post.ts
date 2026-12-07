import { ErrorActionInput, errorGroupAction } from '../../../lib/errors-log'

/** Entwicklerportal › 05 Fehlerprotokoll (nur Superuser): ignorieren, behoben, wieder öffnen, BUG-Ticket anlegen */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, ErrorActionInput.parse)
  return runService(() => errorGroupAction(useDb(), actorOf(auth), idParam(event), body))
})

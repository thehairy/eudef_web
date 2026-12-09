import { EpicInput, updateEpic } from '../../../../lib/tickets'

/** Epic ändern oder abschließen (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const id = idParam(event)
  const body = await readValidatedBody(event, EpicInput.partial().parse)
  return runService(() => updateEpic(useDb(), actorOf(auth), id, body))
})

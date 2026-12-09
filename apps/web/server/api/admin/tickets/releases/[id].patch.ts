import { ReleaseInput, updateRelease } from '../../../../lib/tickets'

/** Release umbenennen oder Datum ändern (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const id = idParam(event)
  const body = await readValidatedBody(event, ReleaseInput.partial().parse)
  return runService(() => updateRelease(useDb(), actorOf(auth), id, body))
})

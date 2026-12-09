import { EditEntryInput, editWishEntry } from '../../../../../lib/portal-wishes'

/** Eigene Notiz oder Antwort in einem Ticket ändern (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const id = idParam(event)
  const entryId = idParam(event, 'entryId')
  const body = await readValidatedBody(event, EditEntryInput.parse)
  return runService(() => editWishEntry(useDb(), actorOf(auth), id, entryId, body, { board: true }))
})

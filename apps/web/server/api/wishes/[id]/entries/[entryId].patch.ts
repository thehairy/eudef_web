import { EditEntryInput, editWishEntry } from '../../../../lib/portal-wishes'

/** Eigene Nachfrage im eigenen, offenen Ticket ändern */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const id = idParam(event)
  const entryId = idParam(event, 'entryId')
  const body = await readValidatedBody(event, EditEntryInput.parse)
  return runService(() => editWishEntry(useDb(), actorOf(auth), id, entryId, body, { board: false }))
})

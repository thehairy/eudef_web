import { deleteWishFile } from '../../../../../lib/portal-wishes'

/** Datei aus einem Ticket löschen (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const id = idParam(event)
  const fileId = idParam(event, 'fileId')
  return runService(() => deleteWishFile(useDb(), actorOf(auth), id, fileId))
})

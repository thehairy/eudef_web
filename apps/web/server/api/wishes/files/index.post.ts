import { UploadInput, uploadWishFile } from '../../../lib/portal-wishes'

/** Datei vorab hochladen; erst Absenden, Nachfragen oder Speichern hängt sie an ein Ticket */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const body = await readValidatedBody(event, UploadInput.parse)
  return runService(() => uploadWishFile(useDb(), actorOf(auth), body))
})

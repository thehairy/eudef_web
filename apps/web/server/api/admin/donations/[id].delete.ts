import { deleteDonation } from '../../../lib/donations'

/** Spende löschen (nur Superuser); ein schon laufender Credits-Bonus bleibt */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const id = idParam(event)
  return runService(() => deleteDonation(useDb(), actorOf(auth), id))
})

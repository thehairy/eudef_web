import { DonationBody } from '../../../lib/donation-body'
import { saveDonation } from '../../../lib/donations'

/** Spende ändern (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const id = idParam(event)
  const body = await readValidatedBody(event, DonationBody.parse)
  return runService(() => saveDonation(useDb(), actorOf(auth), id, body))
})

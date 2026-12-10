import { DonationBody } from '../../../lib/donation-body'
import { saveDonation } from '../../../lib/donations'

/** Spende eintragen (nur Superuser) */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, DonationBody.parse)
  return runService(() => saveDonation(useDb(), actorOf(auth), null, body))
})

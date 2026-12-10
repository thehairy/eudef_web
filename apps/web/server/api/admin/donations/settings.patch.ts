import { DonationSettingsBody } from '../../../lib/donation-body'
import { saveDonationSettings } from '../../../lib/donations'

/** Spenden-Einstellungen speichern (nur Superuser); gleicht danach den Credits-Bonus ab */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  const body = await readValidatedBody(event, DonationSettingsBody.parse)
  return runService(() => saveDonationSettings(useDb(), actorOf(auth), body))
})

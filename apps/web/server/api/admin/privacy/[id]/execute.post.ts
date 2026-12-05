import { executeDeletion } from '../../../../lib/privacy'

/** „Endgültig löschen“ (DS-06 bis DS-08), nur Superuser; die zweite Bestätigung stellt die Oberfläche */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  return runService(() => executeDeletion(useDb(), { id: auth.memberId, isSuperuser: auth.card.isSuperuser }, idParam(event)))
})

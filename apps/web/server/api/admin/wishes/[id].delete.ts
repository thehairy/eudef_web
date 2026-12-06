import { deleteWish } from '../../../lib/portal-wishes'

/** 06.9 Wünsche: Eintrag löschen (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const id = idParam(event)
  return runService(() => deleteWish(useDb(), id))
})

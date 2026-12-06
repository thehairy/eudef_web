import { newWishCount } from '../../../lib/portal-wishes'

/** Zähler neuer Einreichungen für das Menü (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return { new: await newWishCount(useDb()) }
})

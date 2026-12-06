import { allWishes } from '../../../lib/portal-wishes'

/** 06.9 Wünsche: alle Einreichungen (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return allWishes(useDb())
})

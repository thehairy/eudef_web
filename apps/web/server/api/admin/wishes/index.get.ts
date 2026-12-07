import { allWishes } from '../../../lib/portal-wishes'

/** Wünsche-Board: alle Tickets mit Verlauf, Dateien und PR-Stand (nur Superuser) */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  return allWishes(useDb(), githubConfig(event))
})

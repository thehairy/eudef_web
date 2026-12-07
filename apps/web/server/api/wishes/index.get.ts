import { myWishes, nextWishKeys } from '../../lib/portal-wishes'

/** Eigene Tickets zu „Feedback & Wünsche“ mit Stand, öffentlichem Verlauf und Dateien; dazu die nächsten Nummern */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  const [wishes, next] = await Promise.all([myWishes(db, auth.memberId, githubConfig(event)), nextWishKeys(db)])
  return { wishes, next }
})

import { pendingAars } from '../../lib/aar'
import { openCandidateReviews } from '../../lib/candidates'
import { pendingFeedback } from '../../lib/event'

/** Dashboard: eigene ausstehende AARs mit Frist, ausstehendes Pflicht-Feedback (AA-02, FB-01), angefragte Anwärter-Bewertungen */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  const [aars, feedback, candidates] = await Promise.all([pendingAars(db, { hauptzeusId: auth.memberId }), pendingFeedback(db, auth.memberId), openCandidateReviews(db, auth.memberId)])
  return { aars, feedback, candidates }
})

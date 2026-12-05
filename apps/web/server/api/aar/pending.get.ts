import { pendingAars } from '../../lib/aar'
import { heldParticipations } from '../../lib/event'

/** Dashboard: eigene ausstehende AARs mit Frist, ausstehendes Pflicht-Feedback (AA-02, FB-01) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  const [aars, held] = await Promise.all([pendingAars(db, { hauptzeusId: auth.memberId }), heldParticipations(db, [auth.memberId])])
  return { aars, feedback: held.map(h => ({ operationId: h.operationId, title: h.title, date: h.date, hours: h.credit })) }
})

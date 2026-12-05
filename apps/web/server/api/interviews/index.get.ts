import { interviewerView, myAvailability } from '../../lib/interviews'

/** Profil-Reiter Anwesenheit: eigene Anwesenheit, offene Anfragen und Termine */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'member.onboard')
  const db = useDb()
  const [availability, requests] = await Promise.all([myAvailability(db, auth.memberId), interviewerView(db, auth.memberId)])
  return { availability, ...requests }
})

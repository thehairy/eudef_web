import { canRequestPlans } from '@eudef/domain'
import { calendarLists, loadCalendar } from '../../lib/mission-calendar'

/** 02.3 Kalender: Einträge, Missionen, Sperrtage, Freigabegrenze; Auswahllisten nur zum Vorplanen */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const viewer = viewerOf(auth)
  const db = useDb()
  const cal = await loadCalendar(db, viewer)
  return { ...cal, lists: canRequestPlans(viewer) ? await calendarLists(db) : null }
})

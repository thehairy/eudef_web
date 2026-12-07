import { dashboardTasks } from '../../lib/dashboard'

/** 01 Dashboard: Aufgaben-Karten nach Recht (DB-04, DB-07 bis DB-09, DB-13, DB-14) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return dashboardTasks(useDb(), { memberId: auth.memberId, permissions: auth.permissions, isSuperuser: auth.card.isSuperuser })
})

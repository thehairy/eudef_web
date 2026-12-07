import { dashboardRecap } from '../../lib/dashboard-recap'

/** 01 Dashboard „Rückblick“: Neuigkeiten seit dem letzten Besuch und eigene Zahlen der letzten 30 Tage */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  setHeader(event, 'cache-control', 'no-store')
  return dashboardRecap(useDb(), auth.memberId)
})

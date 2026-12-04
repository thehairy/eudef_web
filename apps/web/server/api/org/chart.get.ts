import { orgChart } from '../../lib/org-chart'

/** 03.1 Organigramm (MG-12 bis MG-14) */
export default defineEventHandler(async (event) => {
  await requireMember(event)
  return orgChart(useDb())
})

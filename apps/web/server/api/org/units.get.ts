import { orgUnitTiles } from '../../lib/org-chart'

/** 03.2 OE-Kacheln (MG-15) */
export default defineEventHandler(async (event) => {
  await requireMember(event)
  return orgUnitTiles(useDb())
})

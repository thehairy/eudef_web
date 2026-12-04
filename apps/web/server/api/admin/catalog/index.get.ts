import { catalogData } from '../../../lib/mission-admin'

/** 06.3 Karten, Loadouts, DLCs, Funkgeräte */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'catalog.edit')
  return catalogData(useDb())
})

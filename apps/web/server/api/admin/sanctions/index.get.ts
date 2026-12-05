import { sanctionAdminData } from '../../../lib/sanction-admin'

/** 06.5 Sanktionen (AD-16) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'sanctions.rules')
  return sanctionAdminData(useDb())
})

import { orgAdminData } from '../../lib/org-admin'

/** 06.6 Organisation (Recht „Organisation bearbeiten“) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'org.edit')
  return orgAdminData(useDb())
})

import { roleData } from '../../../lib/role-admin'

/** 06.2 Rollen & Bereiche: Rollenkatalog mit Nutzung */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'slots.templates')
  return roleData(useDb())
})

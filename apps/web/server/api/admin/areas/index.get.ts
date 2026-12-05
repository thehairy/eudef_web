import { areasAdmin } from '../../../lib/hours'

/** 06.2 Bereiche & Stundenverteilung */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'slots.templates')
  return areasAdmin(useDb())
})

import { templateData } from '../../../lib/mission-admin'

/** 06.1 Slotvorlagen */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'slots.templates')
  return templateData(useDb(), null)
})

import { templateData } from '../../lib/mission-admin'

/** 02.1 Meine Vorlagen */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'slots.own')
  return templateData(useDb(), auth.memberId)
})

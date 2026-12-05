import { rankAdminData } from '../../../lib/rank-admin'

/** 06.4 Ränge & Beförderung (AD-14, AD-15) */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'ranks.edit')
  return rankAdminData(useDb())
})

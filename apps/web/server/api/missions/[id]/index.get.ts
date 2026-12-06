import { missionPage } from '../../../lib/mission-view'

/** Einsatzseite einer Mission */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const page = await missionPage(useDb(), idParam(event), { memberId: auth.memberId, permissions: auth.permissions, isSuperuser: auth.card.isSuperuser })
  if (!page) throw createError({ statusCode: 404, statusMessage: 'Mission nicht gefunden' })
  return page
})

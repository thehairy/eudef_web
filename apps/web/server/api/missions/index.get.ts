import { missionList } from '../../lib/mission-view'

/** 02 Missionen: anstehend, wartend (Genehmigung, abgelehnt) und vergangen */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return missionList(useDb(), { memberId: auth.memberId, permissions: auth.permissions })
})

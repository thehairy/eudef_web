import { removeOwnSkilltreeLink } from '../../../lib/skilltree'

/** Konto: Anfrage zurückziehen oder Verknüpfung lösen */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return removeOwnSkilltreeLink(useDb(), auth.memberId)
})

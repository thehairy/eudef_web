import { mySkilltree } from '../../../lib/skilltree'

/** Konto: Stand der eigenen Skilltree-Verknüpfung */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return mySkilltree(useDb(), useSkilltreeEnv(), auth.memberId)
})

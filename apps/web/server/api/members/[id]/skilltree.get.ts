import { memberSkilltree } from '../../../lib/skilltree'

/**
 * Profil-Reiter „Ausbildungen“: Fortschritt im Skilltree (sichtbar wie der Reiter). Der Skilltree-Login ist die
 * E-Mail-Adresse, darum sieht ihn hier nur die Person selbst oder ein Superuser.
 */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const id = idParam(event)
  const isSelf = auth.memberId === id
  return memberSkilltree(useDb(), useSkilltreeEnv(), id, { showUsername: isSelf || auth.card.isSuperuser, isSelf })
})

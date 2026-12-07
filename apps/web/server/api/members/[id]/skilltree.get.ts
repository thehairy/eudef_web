import { dossierAccess } from '@eudef/domain'
import { memberSkilltree } from '../../../lib/skilltree'

/** Profil-Reiter „Ausbildungen“: Fortschritt im Skilltree (sichtbar wie der Reiter; Benutzername nur selbst/Ausbilder) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const id = idParam(event)
  const isSelf = auth.memberId === id
  const access = dossierAccess(auth.permissions, isSelf, auth.card.isSuperuser)
  return memberSkilltree(useDb(), useSkilltreeEnv(), id, { showUsername: isSelf || access.can.milestones || auth.card.isSuperuser, isSelf })
})

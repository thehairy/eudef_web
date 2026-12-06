import { ownDossierLocked } from '@eudef/domain'
import { ServiceError } from '../../../lib/member-admin'
import { reinstateMember } from '../../../lib/records'

/** Wieder aufnehmen (MG-11) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'person.records')
  const id = idParam(event)
  await runService(async () => {
    if (ownDossierLocked(id === auth.memberId, auth.card.isSuperuser)) throw new ServiceError('Sich selbst kann man nicht wieder aufnehmen.', 403)
    if (!(await reinstateMember(useDb(), viewerOf(auth), id))) throw new ServiceError('Die Person ist nicht entlassen.', 409)
  })
  return { ok: true }
})

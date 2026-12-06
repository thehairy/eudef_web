import { dossierAccess } from '@eudef/domain'
import { memberTraining } from '../../../lib/training'

/** Profil-Reiter „Ausbildungen“: Meilensteine und Fortschritt zu den Freigaben aus dem Ausbildungscenter */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const id = idParam(event)
  const access = dossierAccess(auth.permissions, auth.memberId === id, auth.card.isSuperuser)
  const data = await memberTraining(useDb(), id, access.can.milestones)
  if (!data) throw createError({ statusCode: 404, statusMessage: 'Diese Person gibt es nicht.' })
  return data
})

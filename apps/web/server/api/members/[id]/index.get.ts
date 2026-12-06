import { loadDossier } from '../../../lib/dossier'

/** Dossier (DO-01 ff.): jedes Mitglied darf jedes Dossier öffnen; sensible Teile nur mit Recht */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const dossier = await loadDossier(useDb(), { memberId: auth.memberId, permissions: auth.permissions, isSuperuser: auth.card.isSuperuser }, idParam(event))
  if (!dossier) throw createError({ statusCode: 404, statusMessage: 'Diese Person gibt es nicht.' })
  return dossier
})

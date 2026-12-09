import { createReleasePatchnotes } from '../../../../../lib/ticket-patchnotes'

/**
 * 09 Tickets › Backlog: Patchnotes-Entwurf für ein Release in 07.2 Redaktion anlegen. Tickets sehen nur Superuser,
 * Entwürfe schreiben nur Personen mit „Changelog pflegen“ (Superuser haben jedes Recht, die Prüfung bleibt ausdrücklich).
 */
export default defineEventHandler(async (event) => {
  const auth = await requireSuperuser(event)
  if (!auth.permissions.includes('changelog.edit')) throw createError({ statusCode: 403, statusMessage: 'Fehlende Berechtigung' })
  const id = idParam(event)
  return runService(() => createReleasePatchnotes(useDb(), actorOf(auth), id))
})

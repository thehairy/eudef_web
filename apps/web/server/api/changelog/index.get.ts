import { loadChangelog } from '../../lib/changelog'

/** 07 Changelog für alle Mitglieder; Superuser pflegen ihn */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return { entries: await loadChangelog(useDb()), canEdit: auth.card.isSuperuser }
})

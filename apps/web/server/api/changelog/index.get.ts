import { loadChangelog } from '../../lib/changelog'

/** 07 Changelog für alle Mitglieder; pflegen darf ihn, wer changelog.edit hat */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  return { entries: await loadChangelog(useDb()), canEdit: auth.permissions.includes('changelog.edit') }
})

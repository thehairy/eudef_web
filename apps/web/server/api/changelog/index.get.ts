import { changelogViewerOf, loadChangelogSeen, loadPublishedChangelog } from '../../lib/changelog'

/**
 * 07 Changelog für alle Mitglieder: veröffentlichte Ausgaben mit den Punkten, die die Person sehen darf, und der
 * letzte Besuch („seit deinem letzten Besuch“). Den Besuch vermerkt POST /api/changelog/seen.
 */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  const db = useDb()
  const viewer = changelogViewerOf(auth.permissions, auth.card.isSuperuser)
  const [entries, seenAt] = await Promise.all([loadPublishedChangelog(db, viewer), loadChangelogSeen(db, auth.memberId)])
  return {
    entries,
    seenAt: seenAt?.toISOString() ?? null,
    canEdit: auth.permissions.includes('changelog.edit'),
  }
})

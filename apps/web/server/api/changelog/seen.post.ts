import { markChangelogSeen } from '../../lib/changelog'

/** Besuch im Changelog vermerken (nach dem Anzeigen) */
export default defineEventHandler(async (event) => {
  const auth = await requireMember(event)
  await markChangelogSeen(useDb(), auth.memberId)
  return { ok: true }
})

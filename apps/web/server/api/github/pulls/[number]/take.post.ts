import { changelogInboxAction, ensureInboxPull } from '../../../../lib/changelog'
import { loadPullList } from '../../../../lib/github'

/** 07.1 → Changelog: PR als Punkt in den neuesten Entwurf übernehmen (Recht „Changelog pflegen“) */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'changelog.edit')
  const number = idParam(event, 'number')
  const db = useDb()
  const pull = await runGithub(async () => (await loadPullList(githubConfig(event))).entries.find(p => p.number === number))
  if (!pull) throw createError({ statusCode: 404, message: `PR #${number} ist nicht gemergt.`, data: { message: `PR #${number} ist nicht gemergt.` } })
  await ensureInboxPull(db, pull)
  return runService(() => changelogInboxAction(db, actorOf(auth), { op: 'take', number }))
})

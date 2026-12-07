import { changelogInboxAction, InboxAction, syncChangelogInbox } from '../../../lib/changelog'
import { githubReady } from '../../../lib/changelog-github'
import { loadPullList } from '../../../lib/github'
import { syncAllExtraRepos } from '../../../lib/github-changes'

/**
 * Eingang aus GitHub: übernehmen, zusammenfassen, intern, zurück in den Eingang (Recht „Changelog pflegen“).
 * `{ op: 'sync' }` gleicht sofort mit GitHub ab (alle Repos), statt auf den Minutentakt zu warten.
 */
export default defineEventHandler(async (event) => {
  const auth = await requirePermission(event, 'changelog.edit')
  const raw = await readBody(event)
  const db = useDb()
  if (raw && typeof raw === 'object' && (raw as { op?: unknown }).op === 'sync') {
    const cfg = githubConfig(event)
    if (!githubReady(cfg)) throw createError({ statusCode: 409, message: 'GitHub ist nicht eingerichtet (NUXT_GITHUB_REPO).', data: { message: 'GitHub ist nicht eingerichtet (NUXT_GITHUB_REPO).' } })
    return runGithub(async () => {
      const added = await syncChangelogInbox(db, (await loadPullList(cfg)).entries)
      const extra = await syncAllExtraRepos(db, cfg, useSecretKey(), Date.now())
      return { added: added + extra.added }
    })
  }
  const action = InboxAction.safeParse(raw)
  if (!action.success) throw createError({ statusCode: 400, message: 'Ungültige Eingabe.', data: { message: 'Ungültige Eingabe.' } })
  return runService(() => changelogInboxAction(db, actorOf(auth), action.data))
})

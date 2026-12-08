import { PORTAL_REPO_KEY } from '@eudef/domain'
import { changelogStateOfPulls } from '../../../lib/changelog'
import { changelogStateOfChanges, loadDevChanges } from '../../../lib/github-changes'
import { loadRepoViews } from '../../../lib/github-repos'
import { matchesPull } from '../../../lib/github'

const LIMIT = 60

/**
 * Redaktion › „Änderung verknüpfen“: Suche über alle Repos (Portal und weitere), auch über Änderungen, die im Eingang
 * schon erledigt sind. `?q=` Suche (Titel, #Nummer, Commit, Thema), `?repo=portal|<id>` ein Repo. Recht „Changelog pflegen“.
 */
export default defineEventHandler(async (event) => {
  await requirePermission(event, 'changelog.edit')
  const query = getQuery(event)
  const q = String(query.q ?? '').slice(0, 200).trim()
  const repo = String(query.repo ?? 'all').slice(0, 20) || 'all'
  const db = useDb()
  const base = githubConfig(event)
  const [repos, set] = await Promise.all([loadRepoViews(db, base), loadDevChanges(db, base, useSecretKey(), { repo })])
  const theme = new Map(repos.map(r => [r.key, r.theme.toLowerCase()]))
  const hits = set.changes.filter(c => !q || matchesPull({ number: c.number ?? 0, title: `${c.title}\n${c.label}\n${c.ref}\n${theme.get(c.repo) ?? ''}`, author: c.author, body: [] }, q)).slice(0, LIMIT)
  const prStates = await changelogStateOfPulls(db, hits.filter(c => c.repo === PORTAL_REPO_KEY).map(c => c.number!))
  const ids = new Map<string, number>()
  for (const x of set.extras) {
    const refs = hits.filter(c => c.repo === x.view.key).map(c => c.ref)
    for (const [ref, st] of await changelogStateOfChanges(db, x.row.id, refs)) ids.set(`${x.view.key}:${ref}`, st.id)
  }
  return {
    repos: repos.map(r => ({ key: r.key, theme: r.theme, color: r.color })),
    errors: set.states.filter(s => s.error).map(s => ({ key: s.key, error: s.error })),
    changes: hits.map(c => ({
      key: c.key,
      repo: c.repo,
      kind: c.kind,
      ref: c.ref,
      label: c.label,
      title: c.title,
      at: c.at,
      live: c.live,
      url: c.url,
      /** Portal-PR-Nummer bzw. ID im Eingang (null = noch nicht im Eingang, entsteht beim Verknüpfen) */
      number: c.repo === PORTAL_REPO_KEY ? c.number : null,
      change: ids.get(c.key) ?? null,
      known: c.repo === PORTAL_REPO_KEY ? prStates.has(c.number!) : ids.has(c.key),
    })),
  }
})

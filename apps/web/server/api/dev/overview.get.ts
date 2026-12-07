import { count, eq, schema as s } from '@eudef/db'
import { loadDevChanges } from '../../lib/github-changes'
import { loadRepoViews } from '../../lib/github-repos'

/**
 * Entwicklerportal › 01 Übersicht (nur Superuser): Kennzahlen je Bereich auf einen Blick. Jeder Bereich liefert
 * seine Kachel und was Aufmerksamkeit braucht; GitHub aus dem Zwischenspeicher (fragt höchstens alle 10 Minuten).
 */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const db = useDb()
  const base = githubConfig(event)
  const [repos, set, [prOpen], [chOpen]] = await Promise.all([
    loadRepoViews(db, base),
    loadDevChanges(db, base, useSecretKey()),
    db.select({ n: count() }).from(s.changelogPr).where(eq(s.changelogPr.status, 'open')),
    db.select({ n: count() }).from(s.githubChange).where(eq(s.githubChange.status, 'open')),
  ])
  const theme = new Map(repos.map(r => [r.key, r.theme]))
  return {
    github: {
      repos: repos.length,
      notInChangelog: (prOpen?.n ?? 0) + (chOpen?.n ?? 0),
      pending: set.states.filter(x => x.pendingCount).map(x => ({ key: x.key, theme: theme.get(x.key) ?? x.key, count: x.pendingCount! })),
      errors: set.states.filter(x => x.error).map(x => ({ key: x.key, theme: theme.get(x.key) ?? x.key, error: x.error })),
      fetchedAt: set.states.map(x => x.fetchedAt).filter((x): x is string => !!x).sort()[0] ?? null,
    },
  }
})

import { PORTAL_REPO_KEY, PULL_TEST_FILTERS, type PullTestFilter, pullTestBucket, pullTestState } from '@eudef/domain'
import { changelogStateOfPulls } from '../../../lib/changelog'
import { latestPullReviews } from '../../../lib/github-pull-reviews'
import { fillPullInfos, loadPullInfos } from '../../../lib/changelog-github'
import { changelogStateOfChanges, type DevChange, loadDevChanges } from '../../../lib/github-changes'
import { portalRepoView } from '../../../lib/github-repos'
import { dropCommitCache, matchesPull, PER_PAGE } from '../../../lib/github'

const FILTERS = ['all', 'pending', 'migration', 'nochangelog'] as const
type Filter = (typeof FILTERS)[number]

interface ClState { status: 'open' | 'taken' | 'internal', entryId: number | null, edition: string | null, published: boolean }

/**
 * Entwicklerportal › 03 GitHub, nur für Superuser: Änderungen aller Repos (Portal + weitere) in einer Liste, je
 * Änderung Thema (Repo), Live-Stand, beim Portal Umfang und Migrationen, dazu der Stand im Changelog.
 * `?repo=portal|<id>` grenzt auf ein Repo ein, `?q=` sucht, `?filter=pending|migration|nochangelog`, `?page=2` lädt
 * die nächsten 30. `?test=untested|tested|broken` zeigt nur Portal-PRs mit diesem Testvermerk (offene wie gemergte).
 * `?refresh=1` fragt GitHub sofort neu (höchstens alle 30 Sekunden je Repo).
 */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const query = getQuery(event)
  const page = Math.min(Math.max(Number(query.page) || 1, 1), 100)
  const q = String(query.q ?? '').slice(0, 200)
  const repo = String(query.repo ?? 'all').slice(0, 20) || 'all'
  const force = query.refresh === '1' || query.refresh === 'true'
  const filter: Filter = FILTERS.includes(query.filter as Filter) ? query.filter as Filter : 'all'
  const test: PullTestFilter = PULL_TEST_FILTERS.includes(query.test as PullTestFilter) ? query.test as PullTestFilter : 'all'
  const base = githubConfig(event)
  const db = useDb()
  if (force) dropCommitCache(base)
  const set = await loadDevChanges(db, base, useSecretKey(), { repo, force })
  const portalNumbers = set.changes.filter(c => c.repo === PORTAL_REPO_KEY).map(c => c.number!)
  const openPortal = set.open.filter(o => o.repo === PORTAL_REPO_KEY)
  const [infos, prStates, reviews] = await Promise.all([
    loadPullInfos(db, portalNumbers),
    changelogStateOfPulls(db, portalNumbers),
    latestPullReviews(db, [...portalNumbers, ...openPortal.map(o => o.number)]),
  ])
  /** Testvermerk (nur Portal-PRs): neuester Vermerk, „älter“ wenn der PR seitdem neue Commits hat */
  const testOf = (repoKey: string, n: number | null, head: string | null) => {
    const r = repoKey === PORTAL_REPO_KEY && n ? reviews.get(n) : undefined
    const st = r ? pullTestState(r, head) : null
    return r && st ? { ...st, by: r.by, at: r.at, comment: r.comment } : null
  }
  const states = new Map<string, ClState & { id?: number }>()
  for (const [n, st] of prStates) states.set(`${PORTAL_REPO_KEY}:${n}`, { status: st.status, entryId: st.entryId, edition: st.edition, published: st.entryStatus === 'published' })
  for (const x of set.extras) {
    const refs = set.changes.filter(c => c.repo === x.view.key).map(c => c.ref)
    for (const [ref, st] of await changelogStateOfChanges(db, x.row.id, refs)) {
      states.set(`${x.view.key}:${ref}`, { id: st.id, status: st.status, entryId: st.entryId, edition: st.edition, published: st.entryStatus === 'published' })
    }
  }
  const inChangelog = (c: DevChange) => {
    const st = states.get(c.key)?.status
    return st === 'taken' || st === 'internal'
  }
  const infoOf = (c: DevChange) => (c.repo === PORTAL_REPO_KEY ? infos.get(c.number!) ?? null : null)
  const keep = (c: DevChange) => {
    if (filter === 'pending') return c.live === false
    if (filter === 'migration') return (infoOf(c)?.migrations.length ?? 0) > 0
    if (filter === 'nochangelog') return !inChangelog(c)
    return true
  }
  const theme = new Map<string, string>()
  for (const v of [await portalRepoView(db, base), ...set.extras.map(x => x.view)]) theme.set(v.key, v.theme.toLowerCase())
  const match = (c: { number: number | null, ref: string, label: string, title: string, author: string, body: DevChange['body'], repo: string }) =>
    !q || matchesPull({ number: c.number ?? 0, title: `${c.title}\n${c.label}\n${theme.get(c.repo) ?? ''}`, author: c.author, body: c.body }, q)
  /** Testfilter: nur PRs des Portal-Repos tragen Vermerke, alles andere fällt bei einem Testfilter raus */
  const bucketOf = (repoKey: string, kind: 'pull' | 'commit', n: number | null, head: string | null) =>
    repoKey === PORTAL_REPO_KEY && kind === 'pull' && n ? pullTestBucket(testOf(repoKey, n, head)) : null
  const keepTest = (b: ReturnType<typeof bucketOf>) => test === 'all' || b === test
  const listed = set.changes.filter(c => match(c) && keep(c))
  const openBase = set.open.filter(o => !q || match({ ...o, ref: String(o.number), label: `#${o.number}` }))
  const buckets = [
    ...listed.map(c => bucketOf(c.repo, c.kind, c.number, null)),
    ...openBase.map(o => bucketOf(o.repo, 'pull', o.number, o.headSha)),
  ]
  /** Zahlen je Testfilter (Suche und übriger Filter gelten, der Testfilter selbst nicht) */
  const testCounts = { all: buckets.length, untested: 0, tested: 0, broken: 0 }
  for (const b of buckets) if (b) testCounts[b] += 1
  const hits = listed.filter(c => keepTest(bucketOf(c.repo, c.kind, c.number, null)))
  const start = (page - 1) * PER_PAGE
  const slice = hits.slice(start, start + PER_PAGE)
  // Angaben sichtbarer Portal-PRs sofort nachladen (nur mit Token, höchstens 5 je Aufruf; den Rest holt der Minutentakt)
  const visiblePrs = slice.filter(c => c.repo === PORTAL_REPO_KEY).map(c => c.number!)
  if (base.token && visiblePrs.length) {
    try {
      if (await fillPullInfos(db, base, visiblePrs, 5)) {
        for (const [n, i] of await loadPullInfos(db, visiblePrs)) infos.set(n, i)
      }
    }
    catch {
      // Angaben sind Zusatz
    }
  }
  const weekAgo = Date.now() - 7 * 86_400_000
  const inboxOn = new Map(set.extras.map(x => [x.view.key, x.row.inbox]))
  return {
    changes: slice.map((c) => {
      const st = states.get(c.key)
      return {
        ...c,
        info: infoOf(c),
        test: testOf(c.repo, c.number, null),
        changelog: st ? { status: st.status, entryId: st.entryId, edition: st.edition, published: st.published } : null,
        /** Repo ohne Eingang: Übernehmen geht trotzdem (legt die Änderung an) */
        inbox: c.repo === PORTAL_REPO_KEY ? true : inboxOn.get(c.repo) ?? false,
      }
    }),
    open: page === 1
      ? openBase.filter(o => keepTest(bucketOf(o.repo, 'pull', o.number, o.headSha))).map(o => ({ ...o, test: testOf(o.repo, o.number, o.headSha) }))
      : [],
    total: hits.length,
    testCounts,
    hasMore: start + PER_PAGE < hits.length,
    states: set.states.map(s => ({ ...s, week: set.changes.filter(c => c.repo === s.key && new Date(c.at).getTime() >= weekAgo).length })),
    pendingCount: set.states.every(s => s.pendingCount === null) ? null : set.states.reduce((n, s) => n + (s.pendingCount ?? 0), 0),
    notInChangelog: set.changes.filter(c => states.get(c.key)?.status === 'open').length,
    weekCount: set.changes.filter(c => new Date(c.at).getTime() >= weekAgo).length,
    liveSince: set.portal?.liveSince ?? null,
    deployUrl: set.portal?.deployUrl ?? null,
    fetchedAt: set.states.map(s => s.fetchedAt).filter((x): x is string => !!x).sort()[0] ?? null,
    stale: set.states.some(s => s.stale),
    hasToken: Boolean(base.token),
  }
})

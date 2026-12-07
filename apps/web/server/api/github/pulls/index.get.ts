import { changelogStateOfPulls } from '../../../lib/changelog'
import { fillPullInfos, loadPullInfos } from '../../../lib/changelog-github'
import { dropCommitCache, loadOpenPulls, loadPullList, matchesPull, PER_PAGE, type PullEntry } from '../../../lib/github'

const FILTERS = ['all', 'pending', 'migration', 'nochangelog'] as const
type Filter = (typeof FILTERS)[number]

/**
 * 07.1 GitHub-Changelog, nur für Superuser: gemergte PRs mit Umfang, Migrationen und Stand im Changelog,
 * dazu (auf Seite 1) die offenen PRs in den Entwicklungszweig. `?page=2` lädt die nächsten 30, `?q=` sucht,
 * `?filter=pending|migration|nochangelog` grenzt ein. `?refresh=1` (Knopf „Aktualisieren“) fragt GitHub sofort neu,
 * höchstens alle 30 Sekunden; die offenen PRs teilen sich den Abruf mit den gemergten.
 */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const query = getQuery(event)
  const page = Math.min(Math.max(Number(query.page) || 1, 1), 100)
  const q = String(query.q ?? '').slice(0, 200)
  const force = query.refresh === '1' || query.refresh === 'true'
  const filter: Filter = FILTERS.includes(query.filter as Filter) ? query.filter as Filter : 'all'
  const cfg = githubConfig(event)
  const db = useDb()
  return runGithub(async () => {
    if (force) dropCommitCache(cfg)
    const list = await loadPullList(cfg, Date.now(), force)
    const numbers = list.entries.map(e => e.number)
    const [infos, states] = await Promise.all([loadPullInfos(db, numbers), changelogStateOfPulls(db, numbers)])
    const inChangelog = (e: PullEntry) => {
      const st = states.get(e.number)
      return st?.status === 'taken' || st?.status === 'internal'
    }
    const keep = (e: PullEntry) => {
      if (filter === 'pending') return e.live === false
      if (filter === 'migration') return (infos.get(e.number)?.migrations.length ?? 0) > 0
      if (filter === 'nochangelog') return !inChangelog(e)
      return true
    }
    const hits = list.entries.filter(e => (!q || matchesPull(e, q)) && keep(e))
    const start = (page - 1) * PER_PAGE
    const pulls = hits.slice(start, start + PER_PAGE)
    // Angaben der sichtbaren PRs sofort nachladen (nur mit Token, höchstens 5 je Aufruf; den Rest holt der Minutentakt, ohne Token gedrosselt)
    if (cfg.token) {
      try {
        if (await fillPullInfos(db, cfg, pulls.map(p => p.number), 5)) {
          for (const [n, i] of await loadPullInfos(db, pulls.map(p => p.number))) infos.set(n, i)
        }
      }
      catch {
        // Angaben sind Zusatz
      }
    }
    const weekAgo = Date.now() - 7 * 86_400_000
    let open: Awaited<ReturnType<typeof loadOpenPulls>>['pulls'] = []
    let openError = ''
    if (page === 1) {
      try {
        open = (await loadOpenPulls(cfg)).pulls.filter(p => !q || matchesPull(p, q))
      }
      catch (e) {
        openError = (e as Error).message
      }
    }
    return {
      pulls: pulls.map((p) => {
        const st = states.get(p.number)
        return {
          ...p,
          info: infos.get(p.number) ?? null,
          changelog: st ? { status: st.status, entryId: st.entryId, edition: st.edition, published: st.entryStatus === 'published' } : null,
        }
      }),
      open,
      openError,
      total: hits.length,
      hasMore: start + PER_PAGE < hits.length,
      pendingCount: list.pendingCount,
      notInChangelog: list.entries.filter(e => !inChangelog(e) && states.has(e.number)).length,
      weekCount: list.entries.filter(e => new Date(e.mergedAt).getTime() >= weekAgo).length,
      liveSince: list.liveSince,
      deployUrl: list.deployUrl,
      fetchedAt: list.fetchedAt,
      stale: list.stale,
      repoUrl: list.repoUrl,
      hasToken: Boolean(cfg.token),
    }
  })
})

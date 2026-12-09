import { count, eq, schema as s } from '@eudef/db'
import { loadCalcRulesSummary } from '../../lib/calc-rules-page'
import { loadDbSummary } from '../../lib/db-usage'
import { buildInfo, loadDeploySummary } from '../../lib/deploy'
import { loadJobsSummary } from '../../lib/dev-jobs'
import { loadErrorSummary, loadFreshErrors, rememberDeployNo } from '../../lib/errors-log'
import { loadFlagsSummary } from '../../lib/feature-flags'
import { loadDevChanges } from '../../lib/github-changes'
import { loadRepoViews } from '../../lib/github-repos'
import { viewAsCount } from '../../lib/view-as'
import { loadPresenceSummary } from '../../lib/presence-live'

/**
 * Entwicklerportal › 01 Übersicht (nur Superuser): Kennzahlen je Bereich auf einen Blick. Jeder Bereich liefert
 * seine Kachel und was Aufmerksamkeit braucht; GitHub aus dem Zwischenspeicher (fragt höchstens alle 10 Minuten).
 */
export default defineEventHandler(async (event) => {
  await requireSuperuser(event)
  const db = useDb()
  const base = githubConfig(event)
  const [deploy, repos, set, [prOpen], [chOpen], jobs, dbUsage, flags, views, rules, presence] = await Promise.all([
    loadDeploySummary(db, base, deployConfig(event)).catch((e: Error) => ({ error: e.message })),
    loadRepoViews(db, base),
    loadDevChanges(db, base, useSecretKey()),
    db.select({ n: count() }).from(s.changelogPr).where(eq(s.changelogPr.status, 'open')),
    db.select({ n: count() }).from(s.githubChange).where(eq(s.githubChange.status, 'open')),
    loadJobsSummary(db),
    loadDbSummary(db).catch((e: Error) => ({ error: e.message })),
    loadFlagsSummary(db),
    viewAsCount(db),
    loadCalcRulesSummary(db).catch((e: Error) => ({ error: e.message })),
    loadPresenceSummary(db, String(useRuntimeConfig().app.buildId ?? '')),
  ])
  // 05 Fehlerprotokoll: Kachel „Fehler 24 h“ und neue Fehler seit dem laufenden Stand
  if (!('error' in deploy)) await rememberDeployNo(db, buildInfo().commit, deploy.liveNumber).catch(() => {})
  const errors = await Promise.all([loadErrorSummary(db), loadFreshErrors(db)])
    .then(([sum, fresh]) => ({ ...sum, freshGroups: fresh }), (e: Error) => ({ error: e.message }))
  const theme = new Map(repos.map(r => [r.key, r.theme]))
  return {
    deploy,
    errors,
    db: dbUsage,
    github: {
      repos: repos.length,
      notInChangelog: (prOpen?.n ?? 0) + (chOpen?.n ?? 0),
      pending: set.states.filter(x => x.pendingCount).map(x => ({ key: x.key, theme: theme.get(x.key) ?? x.key, count: x.pendingCount! })),
      errors: set.states.filter(x => x.error).map(x => ({ key: x.key, theme: theme.get(x.key) ?? x.key, error: x.error })),
      fetchedAt: set.states.map(x => x.fetchedAt).filter((x): x is string => !!x).sort()[0] ?? null,
    },
    jobs,
    flags,
    /* 08 Als Mitglied ansehen: Ansichten der letzten sieben Tage */
    viewAs: { week: views },
    /* 10 Rechenregeln: Schatten, umgeschaltet, ausbaubar */
    rules,
    /* 11 Im Portal: online, abwesend, auf altem Stand */
    presence,
  }
})

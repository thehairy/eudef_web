/**
 * Entwicklerportal › 03 GitHub › PR im Detail (nur Portal-Repo): Stand, Checks, Stack, Dateien, Commits, und Mergen
 * direkt aus dem Portal. Gemergt wird über GitHubs asynchronen Merge (merge-async): bei gestapelten PRs gehen alle
 * offenen PRs bis einschließlich des gewählten auf einmal in den Entwicklungszweig, oder keiner. Methode immer
 * Merge-Commit (das Ruleset auf main erlaubt nur das). GitHub prüft Regeln erst beim Ausführen; scheitert es, meldet
 * die Statusabfrage den Grund.
 */
import * as s from '@eudef/db/schema'
import { type ChecksState, checksState, type MergePlan, mergePlan, type MergeRunState, type PullState } from '@eudef/domain'
import { z } from 'zod'
import type { DeployConfig, DeployTokenSource } from './deploy.ts'
import { deployTokenSource, writeConfig } from './deploy.ts'
import {
  type BodyBlock, cached, dropGithubCache, ghHeaders, ghJson, ghWrite, type GithubConfig, GithubError, type GhStack,
  loadPullCommits, migrationsOf, parseBody, type PullCommit, TIMEOUT_MS,
} from './github.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { brokenPulls } from './github-pull-reviews.ts'

/** API-Version, in der GitHub merge-async und Stacks beschreibt */
const ASYNC_VERSION = '2026-03-10'
const DETAIL_TTL_MS = 15_000
const MAX_STACK = 15

interface GhPullFull {
  number: number
  title: string
  html_url: string
  body: string | null
  state: 'open' | 'closed'
  draft?: boolean
  merged?: boolean
  merged_at: string | null
  merged_by?: { login: string } | null
  mergeable?: boolean | null
  mergeable_state?: string
  head: { ref: string, sha: string }
  base: { ref: string }
  additions?: number
  deletions?: number
  changed_files?: number
  commits?: number
  user: { login: string } | null
  created_at: string
  updated_at: string
}

interface GhCheckRun {
  name: string
  status: string
  conclusion: string | null
  html_url?: string | null
  details_url?: string | null
  started_at?: string | null
  completed_at?: string | null
  app?: { name?: string } | null
}

export interface PullCheck {
  name: string
  status: string
  conclusion: string | null
  url: string | null
  app: string | null
  startedAt: string | null
  completedAt: string | null
}

export interface StackMember {
  number: number
  title: string
  url: string
  state: PullState
  draft: boolean
  mergeable: boolean | null
  checks: ChecksState
  /** geht beim Merge des gewählten PRs mit */
  along: boolean
}

export interface PullDetail {
  number: number
  title: string
  url: string
  author: string
  state: PullState
  draft: boolean
  base: string
  head: { ref: string, sha: string }
  createdAt: string
  updatedAt: string
  mergedAt: string | null
  mergedBy: string | null
  mergeable: boolean | null
  mergeableState: string
  additions: number
  deletions: number
  changedFiles: number
  commitCount: number
  body: BodyBlock[]
  migrations: string[]
  checks: { state: ChecksState, list: PullCheck[] }
  stack: { number: number, base: string, position: number, size: number, members: StackMember[] } | null
  files: { name: string, status: string, additions: number, deletions: number }[]
  commits: PullCommit[]
  fetchedAt: string
}

const stateOf = (p: Pick<GhPullFull, 'state' | 'merged_at'>): PullState => (p.merged_at ? 'merged' : p.state === 'closed' ? 'closed' : 'open')

/** Je Name der neueste Lauf (ein erneut gestarteter Check ersetzt den alten) */
export function latestChecks(runs: readonly GhCheckRun[]): PullCheck[] {
  const byName = new Map<string, GhCheckRun>()
  for (const r of runs) {
    const old = byName.get(r.name)
    if (!old || (r.started_at ?? '') > (old.started_at ?? '')) byName.set(r.name, r)
  }
  const order = (c: PullCheck) => (c.status !== 'completed' ? 1 : checksState([c]) === 'failed' ? 0 : 2)
  return [...byName.values()]
    .map(r => ({
      name: r.name, status: r.status, conclusion: r.conclusion, url: r.html_url ?? r.details_url ?? null, app: r.app?.name ?? null,
      startedAt: r.started_at ?? null, completedAt: r.completed_at ?? null,
    }))
    .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name))
}

async function fetchChecks(cfg: GithubConfig, sha: string): Promise<PullCheck[]> {
  try {
    const r = await ghJson<{ check_runs?: GhCheckRun[] }>(cfg, `/commits/${sha}/check-runs?per_page=100`)
    return latestChecks(r.check_runs ?? [])
  }
  catch (e) {
    // Alter Commit (z. B. nach Force-Push weg): keine Checks statt keine Ansicht
    if (e instanceof GithubError && e.status === 404) return []
    throw e
  }
}

/** Stack, in dem der PR steht; ohne Stack-Funktion (404) oder ohne Stack null */
async function fetchStackOf(cfg: GithubConfig, n: number): Promise<GhStack | null> {
  try {
    const list = await ghJson<GhStack[]>(cfg, `/stacks?pull_request=${n}&per_page=100`)
    return (Array.isArray(list) ? list : []).find(st => st.pull_requests.some(p => p.number === n)) ?? null
  }
  catch (e) {
    if (e instanceof GithubError && e.status === 404) return null
    throw e
  }
}

async function fetchDetail(cfg: GithubConfig, n: number): Promise<Omit<PullDetail, 'commits'>> {
  const [pull, stack, files] = await Promise.all([
    ghJson<GhPullFull>(cfg, `/pulls/${n}`),
    fetchStackOf(cfg, n),
    ghJson<{ filename: string, status: string, additions: number, deletions: number }[]>(cfg, `/pulls/${n}/files?per_page=100`),
  ])
  const checks = await fetchChecks(cfg, pull.head.sha)
  let stackView: PullDetail['stack'] = null
  if (stack) {
    const members = stack.pull_requests.slice(0, MAX_STACK)
    const at = members.findIndex(p => p.number === n)
    const others = await Promise.all(members.map(async (m): Promise<StackMember> => {
      if (m.number === n) {
        return {
          number: n, title: pull.title.trim(), url: pull.html_url, state: stateOf(pull), draft: Boolean(pull.draft),
          mergeable: pull.mergeable ?? null, checks: checksState(checks), along: true,
        }
      }
      const p = await ghJson<GhPullFull>(cfg, `/pulls/${m.number}`)
      const state = stateOf(p)
      const runs = state === 'open' ? await fetchChecks(cfg, p.head.sha) : []
      return {
        number: p.number, title: p.title.trim(), url: p.html_url, state, draft: Boolean(p.draft), mergeable: p.mergeable ?? null,
        checks: state === 'open' ? checksState(runs) : 'none', along: members.indexOf(m) < at && state === 'open',
      }
    }))
    stackView = { number: stack.number, base: stack.base?.ref ?? '', position: at + 1, size: stack.pull_requests.length, members: others }
  }
  return {
    number: pull.number,
    title: pull.title.trim(),
    url: pull.html_url || `https://github.com/${cfg.repo}/pull/${n}`,
    author: pull.user?.login ?? 'unbekannt',
    state: stateOf(pull),
    draft: Boolean(pull.draft),
    base: pull.base.ref,
    head: { ref: pull.head.ref, sha: pull.head.sha },
    createdAt: pull.created_at,
    updatedAt: pull.updated_at,
    mergedAt: pull.merged_at,
    mergedBy: pull.merged_by?.login ?? null,
    mergeable: pull.mergeable ?? null,
    mergeableState: pull.mergeable_state ?? 'unknown',
    additions: pull.additions ?? 0,
    deletions: pull.deletions ?? 0,
    changedFiles: pull.changed_files ?? files.length,
    commitCount: pull.commits ?? 0,
    body: parseBody(pull.body),
    migrations: migrationsOf(files),
    checks: { state: checksState(checks), list: checks },
    stack: stackView,
    files: files.map(f => ({ name: f.filename, status: f.status, additions: f.additions ?? 0, deletions: f.deletions ?? 0 })),
    fetchedAt: new Date().toISOString(),
  }
}

const detailKey = (cfg: GithubConfig, n: number) => `${cfg.repo}#${n}:detail`

/** PR im Detail, 15 Sekunden im Speicher; `force` holt sofort neu */
export async function loadPullDetail(cfg: GithubConfig, n: number, force = false, now = Date.now()): Promise<PullDetail & { stale: boolean }> {
  if (force) dropGithubCache(detailKey(cfg, n))
  const r = await cached(detailKey(cfg, n), () => fetchDetail(cfg, n), now, false, DETAIL_TTL_MS)
  const commits = await loadPullCommits(cfg, n, now).catch(() => [])
  return { ...r.value, commits, stale: r.stale }
}

/** `broken`: PRs, deren neuester Testvermerk „fehlerhaft“ ist (Warnung, nur mit „Trotzdem mergen“) */
export function planOf(detail: Pick<PullDetail, 'number' | 'state' | 'draft' | 'mergeable' | 'checks' | 'base' | 'stack'>, cfg: GithubConfig, hasToken: boolean, broken: ReadonlySet<number> = new Set()): MergePlan {
  return mergePlan({
    pull: { number: detail.number, state: detail.state, draft: detail.draft, mergeable: detail.mergeable, checks: detail.checks.state, base: detail.base, broken: broken.has(detail.number) },
    branch: cfg.branch,
    stack: detail.stack ? { base: detail.stack.base, members: detail.stack.members.map(m => ({ ...m, broken: broken.has(m.number) })) } : null,
    hasToken,
  })
}

/** Der PR und sein Stack (für Testvermerke) */
export const pullNumbers = (d: Pick<PullDetail, 'number' | 'stack'>) => [d.number, ...(d.stack?.members.map(m => m.number) ?? [])]

/** Womit gemergt würde: eigenes Token, Deploy-Token oder Portal-Token (wie 02 Deploy) */
export function mergeToken(cfg: GithubConfig, d: DeployConfig): { source: DeployTokenSource, login: string | null } {
  return { source: deployTokenSource(cfg, d), login: d.own?.token ? d.own.login : null }
}

/* ---------- Mergen ---------- */

interface AsyncAnswer {
  status?: MergeRunState
  details?: { message?: string, uuid?: string, sha?: string }
  message?: string
}

export interface MergeRun {
  state: MergeRunState
  uuid: string | null
  message: string | null
  sha: string | null
}

async function asyncCall(cfg: GithubConfig, method: 'PUT' | 'GET', path: string, body?: unknown): Promise<{ status: number, data: AsyncAnswer }> {
  let res: Response
  try {
    res = await fetch(`${cfg.apiBase}/repos/${cfg.repo}${path}`, {
      method,
      headers: { ...ghHeaders(cfg, ASYNC_VERSION), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS * 3),
    })
  }
  catch {
    throw new GithubError('GitHub ist gerade nicht erreichbar.')
  }
  const data = await res.json().catch(() => ({})) as AsyncAnswer
  if (res.status === 401) throw new GithubError('Das GitHub-Token ist ungültig oder abgelaufen.', 502)
  if ((res.status === 403 || res.status === 429) && res.headers.get('x-ratelimit-remaining') === '0') {
    throw new GithubError('Das Abfragelimit von GitHub ist erreicht. Später erneut versuchen.', 503)
  }
  return { status: res.status, data }
}

const toRun = (data: AsyncAnswer): MergeRun => ({
  state: data.status ?? 'pending',
  uuid: data.details?.uuid ?? null,
  message: data.details?.message ?? data.message ?? null,
  sha: data.details?.sha ?? null,
})

/** Merge anstoßen; GitHub antwortet sofort (202), das Ergebnis kommt über mergeRunStatus */
async function startMerge(cfg: GithubConfig, n: number, sha: string, single: boolean): Promise<MergeRun> {
  const { status, data } = await asyncCall(cfg, 'PUT', `/pulls/${n}/merge-async`, { sha, merge_method: 'merge' })
  if (status === 200 || status === 202) return toRun(data)
  if (status === 404 && single) {
    // Ohne merge-async (z. B. älterer GitHub-Server): einzelner PR klassisch
    const res = await ghWrite<{ merged?: boolean, sha?: string, message?: string }>(cfg, 'PUT', `/pulls/${n}/merge`, { merge_method: 'merge', sha })
    return { state: res.merged === false ? 'failed' : 'merged', uuid: null, message: res.message ?? null, sha: res.sha ?? null }
  }
  if (status === 403 || status === 404) {
    throw new GithubError('Das GitHub-Token darf das nicht. Nötig sind „Pull requests: Read and write“ und „Contents: Read and write“.', 403)
  }
  if (status === 409) throw new GithubError(`Für diesen PR läuft schon ein Merge${data.message ? ` (${data.message})` : ''}.`, 409)
  throw new GithubError(`GitHub lehnt ab${data.message ? `: ${data.message}` : ` (Status ${status})`}.`, status === 422 || status === 400 ? 400 : 409)
}

/** Nach dem Merge: Listen in 03 GitHub und 02 Deploy sofort neu, nicht erst nach 10 Minuten */
function dropAfterMerge(cfg: GithubConfig) {
  dropGithubCache(`${cfg.repo}@`)
  dropGithubCache(`${cfg.repo}#`)
  dropGithubCache(`${cfg.repo}:deploy`)
}

export const MergeBody = z.object({
  sha: z.string().regex(/^[0-9a-f]{40}$/i),
  force: z.boolean().default(false),
})

export async function mergePull(db: Db, actor: Actor, cfg: GithubConfig, d: DeployConfig, n: number, raw: unknown): Promise<MergeRun & { numbers: number[] }> {
  const body = MergeBody.parse(raw)
  const write = writeConfig(cfg, d)
  const detail = await loadPullDetail(cfg, n, true)
  if (detail.stale) throw new ServiceError('GitHub ist gerade nicht erreichbar. Bitte gleich erneut versuchen.', 503)
  const plan = planOf(detail, cfg, Boolean(write.token), await brokenPulls(db, pullNumbers(detail)))
  if (plan.blockers.length) throw new ServiceError(plan.blockers.join(' '), 409)
  if (detail.head.sha.toLowerCase() !== body.sha.toLowerCase()) {
    throw new ServiceError('Der PR hat inzwischen neue Commits. Bitte die Ansicht neu laden und erneut prüfen.', 409)
  }
  if (plan.warnings.length && !body.force) throw new ServiceError(`${plan.warnings.join(' ')} Nur mit „Trotzdem mergen“.`, 409)
  const run = await startMerge(write, n, detail.head.sha, plan.numbers.length === 1)
  await db.insert(s.auditLog).values({
    actorId: actor.id, action: 'github.merge', entity: 'github_pull', entityId: String(n),
    data: { numbers: plan.numbers, sha: detail.head.sha, force: body.force, warnings: plan.warnings, uuid: run.uuid, state: run.state, ...tokenData(mergeToken(cfg, d)) },
  })
  if (run.state === 'merged') dropAfterMerge(cfg)
  return { ...run, numbers: plan.numbers }
}

const tokenData = (t: { source: DeployTokenSource, login: string | null }) => ({ token: t.source, tokenLogin: t.login })

/** Stand eines angestoßenen Merges (GitHub hält ihn 24 Stunden) */
export async function mergeRunStatus(cfg: GithubConfig, d: DeployConfig, n: number, uuid: string): Promise<MergeRun> {
  if (!/^[\w-]{1,80}$/.test(uuid)) throw new ServiceError('Unbekannter Merge.', 400)
  const write = writeConfig(cfg, d)
  const { status, data } = await asyncCall(write, 'GET', `/pulls/${n}/merge-async/${encodeURIComponent(uuid)}`)
  if (status === 404) throw new ServiceError('GitHub kennt diesen Merge nicht (mehr).', 404)
  if (status !== 200) throw new GithubError(`GitHub antwortet mit Status ${status}.`)
  const run = toRun(data)
  if (run.state === 'merged') dropAfterMerge(cfg)
  return { ...run, uuid }
}

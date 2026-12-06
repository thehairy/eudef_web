/**
 * 07.1 GitHub-Changelog: Commits des Portal-Repos über die GitHub-REST-API, ohne Zusatzbibliothek.
 * Das Repo ist öffentlich, ein Token ist optional (hebt das Abfragelimit von 60 auf 5000 je Stunde).
 * Antworten werden 10 Minuten im Speicher gehalten; schlägt GitHub fehl, gilt der letzte Stand weiter.
 */

export interface GithubConfig {
  /** owner/name */
  repo: string
  /** optional, nur Leserecht auf Inhalte nötig */
  token: string
  /** Entwicklungszweig, dessen Commits gezeigt werden */
  branch: string
  /** Zweig, der ausgerollt ist; leer = keine Markierung „noch nicht live“ */
  liveBranch: string
  apiBase: string
}

export interface CommitEntry {
  sha: string
  shortSha: string
  url: string
  /** erste Zeile ohne „(#12)“ */
  title: string
  /** Rest der Nachricht ohne Trailer (Co-authored-by, Session-Links) */
  body: string
  pr: number | null
  prUrl: string | null
  author: string
  /** ISO-Zeitpunkt (Commit-Datum) */
  date: string
  /** false = auf dem Entwicklungszweig, aber noch nicht ausgerollt; null = unbekannt */
  live: boolean | null
}

export interface CommitPage {
  commits: CommitEntry[]
  hasMore: boolean
  /** Commits auf dem Entwicklungszweig, die noch nicht ausgerollt sind; null = unbekannt */
  pendingCount: number | null
  /** Zeitpunkt der Abfrage bei GitHub */
  fetchedAt: string
  /** GitHub war nicht erreichbar, das ist der letzte bekannte Stand */
  stale: boolean
  repoUrl: string
}

export class GithubError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message)
  }
}

export const PER_PAGE = 30
const TTL_MS = 10 * 60_000
const TIMEOUT_MS = 10_000

const TRAILER = /^(?:co-authored-by|signed-off-by|claude-session|reviewed-by|generated with|🤖)\b|^https:\/\/claude\.ai\/code\/session_/i

/** Zerlegt eine Commit-Nachricht in Titel, Text und PR-Nummer (Squash „Titel (#12)“ oder Merge „Merge pull request #12“). */
export function parseCommitMessage(message: string): { title: string, body: string, pr: number | null } {
  const lines = message.replace(/\r\n/g, '\n').split('\n')
  let title = (lines.shift() ?? '').trim()
  let rest = lines.filter(l => !TRAILER.test(l.trim()))
  let pr: number | null = null

  const merge = /^Merge pull request #(\d+)\b/.exec(title)
  if (merge) {
    pr = Number(merge[1])
    while (rest.length && !rest[0]!.trim()) rest.shift()
    title = (rest.shift() ?? title).trim()
  }
  else {
    const squash = /\s*\(#(\d+)\)\s*$/.exec(title)
    if (squash) {
      pr = Number(squash[1])
      title = title.slice(0, squash.index).trim()
    }
  }
  rest = rest.map(l => l.trimEnd())
  const body = rest.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  return { title, body, pr }
}

interface GhCommit {
  sha: string
  html_url: string
  commit: { message: string, author: { name: string, date: string } | null, committer: { date: string } | null }
  author: { login: string } | null
}

function headers(cfg: GithubConfig): Record<string, string> {
  const h: Record<string, string> = {
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'eudef-portal',
  }
  if (cfg.token) h.Authorization = `Bearer ${cfg.token}`
  return h
}

async function ghFetch(cfg: GithubConfig, path: string): Promise<Response> {
  let res: Response
  try {
    res = await fetch(`${cfg.apiBase}/repos/${cfg.repo}${path}`, { headers: headers(cfg), signal: AbortSignal.timeout(TIMEOUT_MS) })
  }
  catch {
    throw new GithubError('GitHub ist gerade nicht erreichbar.')
  }
  if (res.ok) return res
  if ((res.status === 403 || res.status === 429) && res.headers.get('x-ratelimit-remaining') === '0') {
    throw new GithubError('Das Abfragelimit von GitHub ist erreicht. Später erneut versuchen oder NUXT_GITHUB_TOKEN setzen.', 503)
  }
  if (res.status === 404) throw new GithubError(`Repo oder Zweig nicht gefunden (${cfg.repo}).`, 404)
  throw new GithubError(`GitHub antwortet mit Status ${res.status}.`)
}

function toEntry(cfg: GithubConfig, c: GhCommit): Omit<CommitEntry, 'live'> {
  const { title, body, pr } = parseCommitMessage(c.commit.message)
  return {
    sha: c.sha,
    shortSha: c.sha.slice(0, 7),
    url: c.html_url,
    title,
    body,
    pr,
    prUrl: pr ? `https://github.com/${cfg.repo}/pull/${pr}` : null,
    author: c.author?.login ?? c.commit.author?.name ?? 'unbekannt',
    date: c.commit.committer?.date ?? c.commit.author?.date ?? '',
  }
}

/** PR-Nummern, die in Nachrichten als „(#12)“ vorkommen (Squash-Titel, auch mehrfach, und Commit-Listen im Text) */
export function mentionedPrs(messages: readonly string[]): Set<number> {
  const out = new Set<number>()
  for (const m of messages) for (const x of m.matchAll(/\(#(\d+)\)/g)) out.add(Number(x[1]))
  return out
}

/**
 * Commits auf dem Entwicklungszweig, die noch nicht ausgerollt sind. main → netcup wird per Squash übernommen
 * („Titel (#50) (#53)“), die SHAs landen also nie auf dem ausgerollten Zweig. Deshalb gilt ein Commit als live,
 * wenn er dort erreichbar ist oder seine PR-Nummer in den letzten 100 Commits des ausgerollten Zweigs vorkommt.
 */
async function fetchPending(cfg: GithubConfig): Promise<Set<string> | null> {
  if (!cfg.liveBranch || cfg.liveBranch === cfg.branch) return null
  const cmp = await ghFetch(cfg, `/compare/${encodeURIComponent(cfg.liveBranch)}...${encodeURIComponent(cfg.branch)}`)
  const ahead = (await cmp.json() as { commits?: GhCommit[] }).commits ?? []
  if (!ahead.length) return new Set()
  const q = new URLSearchParams({ sha: cfg.liveBranch, per_page: '100' })
  const live = await (await ghFetch(cfg, `/commits?${q}`)).json() as GhCommit[]
  const prs = mentionedPrs(live.map(c => c.commit.message))
  return new Set(ahead.filter((c) => {
    const pr = parseCommitMessage(c.commit.message).pr
    return pr === null || !prs.has(pr)
  }).map(c => c.sha))
}

async function fetchCommits(cfg: GithubConfig, page: number): Promise<{ list: Omit<CommitEntry, 'live'>[], hasMore: boolean }> {
  const q = new URLSearchParams({ sha: cfg.branch, per_page: String(PER_PAGE), page: String(page) })
  const res = await ghFetch(cfg, `/commits?${q}`)
  const list = (await res.json() as GhCommit[]).map(c => toEntry(cfg, c))
  const link = res.headers.get('link') ?? ''
  return { list, hasMore: /rel="next"/.test(link) }
}

interface Cached<T> { at: number, value: T }
const cache = new Map<string, Cached<unknown>>()

/** Wert aus dem Speicher, sonst frisch; bei Fehler der letzte Stand (stale), sonst der Fehler. */
async function cached<T>(key: string, load: () => Promise<T>, now: number): Promise<{ value: T, at: number, stale: boolean }> {
  const hit = cache.get(key) as Cached<T> | undefined
  if (hit && now - hit.at < TTL_MS) return { value: hit.value, at: hit.at, stale: false }
  try {
    const value = await load()
    cache.set(key, { at: now, value })
    return { value, at: now, stale: false }
  }
  catch (e) {
    if (hit) return { value: hit.value, at: hit.at, stale: true }
    throw e
  }
}

export function clearGithubCache() {
  cache.clear()
}

export async function loadCommitPage(cfg: GithubConfig, page: number, now = Date.now()): Promise<CommitPage> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(cfg.repo)) throw new GithubError('NUXT_GITHUB_REPO ist nicht gesetzt (owner/name).', 500)
  const base = `${cfg.repo}@${cfg.branch}`
  const commits = await cached(`${base}#${page}`, () => fetchCommits(cfg, page), now)
  // Die Markierung ist Zusatz: scheitert der Vergleich, bleibt die Liste trotzdem sichtbar
  let pending: Set<string> | null = null
  let pendingStale = false
  try {
    const p = await cached(`${base}<${cfg.liveBranch}`, async () => [...(await fetchPending(cfg)) ?? []], now)
    pending = cfg.liveBranch && cfg.liveBranch !== cfg.branch ? new Set(p.value) : null
    pendingStale = p.stale
  }
  catch {
    pending = null
  }
  return {
    commits: commits.value.list.map(c => ({ ...c, live: pending ? !pending.has(c.sha) : null })),
    hasMore: commits.value.hasMore,
    pendingCount: pending ? pending.size : null,
    fetchedAt: new Date(commits.at).toISOString(),
    stale: commits.stale || pendingStale,
    repoUrl: `https://github.com/${cfg.repo}`,
  }
}

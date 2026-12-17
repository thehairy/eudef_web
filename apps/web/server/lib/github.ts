/**
 * Entwicklerportal › 03 GitHub (bisher 07.1): gemergte Pull Requests in den Entwicklungszweig über die GitHub-REST-API, ohne Zusatzbibliothek.
 * Ein PR ist ein Eintrag, seine Commits lassen sich nachladen. So erscheinen Merge-Commits, „main übernehmen“-Commits
 * und Deploy-PRs (main → netcup, die in einen anderen Zweig gehen) nicht als eigene Einträge.
 * Das Repo ist öffentlich, ein Token ist optional (hebt das Abfragelimit von 60 auf 5000 je Stunde).
 * Antworten werden 10 Minuten im Speicher gehalten; schlägt GitHub fehl, gilt der letzte Stand weiter.
 * Gestapelte PRs (GitHub Stacked PRs) tragen ihre Stelle im Stack („2/3“). Ein Stack-PR, der in den Zweig des PRs
 * darunter gemergt wurde, zählt mit, wenn er mit dem PR darunter in einem Zug in den Entwicklungszweig kam (Stack
 * gemergt: gleicher Merge-Commit oder Merge kurz nach dem PR darunter) oder ein tieferer PR des Stacks danach dorthin gemergt wurde;
 * offene Stack-PRs erscheinen bei den offenen PRs, auch wenn sie noch auf einen anderen Zweig zielen.
 */

export interface GithubConfig {
  /** owner/name */
  repo: string
  /** optional, nur Leserecht auf Inhalte nötig */
  token: string
  /** Entwicklungszweig: PRs in diesen Zweig sind Einträge */
  branch: string
  /** Zweig, der ausgerollt ist; leer = keine Markierung „noch nicht live“ */
  liveBranch: string
  apiBase: string
}

/** Absatz der PR-Beschreibung, ohne HTML: Überschrift, Listenpunkt oder Text */
export interface BodyBlock {
  kind: 'h' | 'li' | 'p'
  text: string
}

export interface PullEntry {
  number: number
  title: string
  url: string
  author: string
  /** ISO-Zeitpunkt des Merges */
  mergedAt: string
  body: BodyBlock[]
  /** false = gemergt, aber noch nicht ausgerollt; null = unbekannt */
  live: boolean | null
  /** Stelle im Stack; null = kein gestapelter PR */
  stack: StackPlace | null
}

/** Stelle eines PRs in einem Stack: Stack-Nummer, Position von unten (1 = unterster) und Anzahl der PRs */
export interface StackPlace {
  number: number
  position: number
  size: number
}

/** Offener PR in den Entwicklungszweig: Entwurf = „In Arbeit“, sonst „Im Test“ */
export interface OpenPullEntry {
  number: number
  title: string
  url: string
  author: string
  createdAt: string
  updatedAt: string
  draft: boolean
  body: BodyBlock[]
  stack: StackPlace | null
  /** aktueller Head-Commit (für Testvermerke „älterer Stand“) */
  headSha: string | null
}

/** Alle gemergten PRs mit Live-Abgleich (Grundlage für 07.1 und den Changelog-Eingang) */
export interface PullList {
  entries: PullEntry[]
  pendingCount: number | null
  /** Zeitpunkt des letzten Commits im ausgerollten Zweig (letzter Deploy); null = unbekannt */
  liveSince: string | null
  fetchedAt: string
  stale: boolean
  repoUrl: string
  /** Seite auf GitHub, um den Deploy-PR (Entwicklungszweig → ausgerollter Zweig) anzulegen; null ohne ausgerollten Zweig */
  deployUrl: string | null
}

/** Umfang eines PRs und seine neuen Migrationen */
export interface PullInfo {
  additions: number
  deletions: number
  changedFiles: number
  migrations: string[]
}

export interface PullPage {
  pulls: PullEntry[]
  /** Treffer insgesamt (mit Suche) */
  total: number
  hasMore: boolean
  /** gemergte PRs, die noch nicht ausgerollt sind; null = unbekannt */
  pendingCount: number | null
  /** Zeitpunkt der Abfrage bei GitHub */
  fetchedAt: string
  /** GitHub war nicht erreichbar, das ist der letzte bekannte Stand */
  stale: boolean
  repoUrl: string
}

export interface PullCommit {
  sha: string
  shortSha: string
  url: string
  title: string
  author: string
  date: string
}

export class GithubError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message)
  }
}

export const PER_PAGE = 30
export const TTL_MS = 10 * 60_000
/** Manuelles Aktualisieren holt frühestens nach so vielen ms neu, damit wiederholtes Klicken das Abfragelimit nicht aufbraucht */
export const MIN_REFRESH_MS = 30_000
export const TIMEOUT_MS = 10_000
/** höchstens so viele Seiten à 100 PRs (1000 PRs) */
const MAX_PULL_PAGES = 10

/* ---------- Texte ---------- */

/** Zeilen, die nur Zuordnung oder Werkzeug-Hinweise tragen */
const NOISE = /^(?:co-authored-by|signed-off-by|claude-session|reviewed-by)\b|^(?:🤖\s*)?_?generated (?:with|by)\b|^_requested by\b|^https:\/\/claude\.ai\/code\/session_|^-{3,}$|^\*{3,}$/i

/** Markdown-Inline auf Text: Links, Fett/Kursiv, Code-Ticks */
export function plainInline(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[\s(])[*_]([^*_\s][^*_]*?)[*_](?=[\s).,:;!?]|$)/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .trim()
}

/**
 * HTML-Kommentare entfernen: von jedem „<!--“ bis zum nächsten „-->“ bzw. „--!>“, ein offener Kommentar bis zum Ende.
 * Zeichenweise statt per Regex, damit nichts Verschachteltes übrig bleibt. Ausgegeben wird ohnehin nur als Text.
 */
export function stripComments(text: string): string {
  // Wiederholen, bis nichts mehr wegfällt: aus „<!-<!-- x -->- y -->“ entsteht sonst ein neuer Kommentar
  let cur = text
  for (;;) {
    const next = stripOnce(cur)
    if (next === cur) return next
    cur = next
  }
}

function stripOnce(text: string): string {
  let out = ''
  let i = 0
  while (i < text.length) {
    const start = text.indexOf('<!--', i)
    if (start < 0) {
      out += text.slice(i)
      break
    }
    out += text.slice(i, start)
    const rest = start + 4
    const ends = [text.indexOf('-->', rest), text.indexOf('--!>', rest)].filter(x => x >= 0)
    if (!ends.length) break
    const end = Math.min(...ends)
    i = end + (text.startsWith('--!>', end) ? 4 : 3)
  }
  return out
}

/** PR-Beschreibung (Markdown) in Überschriften, Listenpunkte und Absätze, ohne Zuordnungszeilen und HTML-Kommentare */
export function parseBody(markdown: string | null | undefined): BodyBlock[] {
  const text = stripComments(String(markdown ?? '').replace(/\r\n/g, '\n'))
  const blocks: BodyBlock[] = []
  let para: string[] = []
  let fence = false
  const flush = () => {
    if (para.length) blocks.push({ kind: 'p', text: plainInline(para.join(' ')) })
    para = []
  }
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (line.startsWith('```')) {
      flush()
      fence = !fence
      continue
    }
    if (fence) {
      if (line) blocks.push({ kind: 'p', text: line })
      continue
    }
    if (!line || NOISE.test(line)) {
      flush()
      continue
    }
    const h = /^#{1,6}\s+(.*)$/.exec(line)
    const li = /^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/.exec(line)
    if (h) {
      flush()
      blocks.push({ kind: 'h', text: plainInline(h[1]!) })
    }
    else if (li) {
      flush()
      blocks.push({ kind: 'li', text: plainInline(li[1]!) })
    }
    else {
      para.push(line)
    }
  }
  flush()
  return blocks.filter(b => b.text)
}

/** PR-Nummern, die in Nachrichten als „(#12)“ vorkommen (Squash-Titel, auch mehrfach, und Commit-Listen im Text) */
export function mentionedPrs(messages: readonly string[]): Set<number> {
  const out = new Set<number>()
  for (const m of messages) for (const x of m.matchAll(/\(#(\d+)\)/g)) out.add(Number(x[1]))
  return out
}

/* ---------- GitHub ---------- */

export interface GhPull {
  number: number
  title: string
  html_url: string
  body: string | null
  merged_at: string | null
  merge_commit_sha: string | null
  user: { login: string } | null
  created_at?: string
  updated_at?: string
  draft?: boolean
  base?: { ref: string }
  head?: { ref: string, sha?: string }
}

export interface GhStack {
  number: number
  base: { ref: string } | null
  open: boolean
  /** von unten nach oben */
  pull_requests: { number: number, state: string, merged_at: string | null }[]
}

interface GhPullDetail {
  additions: number
  deletions: number
  changed_files: number
}

interface GhFile {
  filename: string
  status: string
}

interface GhCommit {
  sha: string
  html_url: string
  commit: { message: string, author: { name: string, date: string } | null, committer: { date: string } | null }
  author: { login: string } | null
  parents?: { sha: string }[]
}

/** Kopfzeilen für die GitHub-API; `version` nur für neuere Endpunkte (z. B. merge-async) */
export function ghHeaders(cfg: GithubConfig, version = '2022-11-28'): Record<string, string> {
  const h: Record<string, string> = {
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': version,
    'User-Agent': 'eudef-portal',
  }
  if (cfg.token) h.Authorization = `Bearer ${cfg.token}`
  return h
}

export async function ghJson<T>(cfg: GithubConfig, path: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${cfg.apiBase}/repos/${cfg.repo}${path}`, { headers: ghHeaders(cfg), signal: AbortSignal.timeout(TIMEOUT_MS) })
  }
  catch {
    throw new GithubError('GitHub ist gerade nicht erreichbar.')
  }
  if (res.ok) return await res.json() as T
  if ((res.status === 403 || res.status === 429) && res.headers.get('x-ratelimit-remaining') === '0') {
    throw new GithubError('Das Abfragelimit von GitHub ist erreicht. Später erneut versuchen oder NUXT_GITHUB_TOKEN setzen.', 503)
  }
  if (res.status === 401) throw new GithubError(`Das Token für ${cfg.repo} ist ungültig oder abgelaufen.`, 502)
  if (res.status === 404) throw new GithubError(`Repo, Zweig oder PR nicht gefunden (${cfg.repo}).`, 404)
  throw new GithubError(`GitHub antwortet mit Status ${res.status}.`)
}

/** Wem gehört das Token? (GET /user; Entwicklerportal › 02 Deploy, eigenes Token prüfen) */
export async function ghTokenLogin(cfg: GithubConfig): Promise<string> {
  let res: Response
  try {
    res = await fetch(`${cfg.apiBase}/user`, { headers: ghHeaders(cfg), signal: AbortSignal.timeout(TIMEOUT_MS) })
  }
  catch {
    throw new GithubError('GitHub ist gerade nicht erreichbar.')
  }
  if (res.status === 401) throw new GithubError('GitHub kennt dieses Token nicht (ungültig oder abgelaufen).', 400)
  if (!res.ok) throw new GithubError(`GitHub antwortet mit Status ${res.status}.`)
  const user = await res.json() as { login?: string }
  return String(user.login ?? '')
}

/**
 * Schreibende Abfrage (Entwicklerportal › 02 Deploy: Deploy-PR anlegen, mergen). Fehler mit verständlicher Meldung:
 * fehlende Rechte des Tokens, oder was GitHub ablehnt (z. B. „Head branch was modified“).
 */
export async function ghWrite<T>(cfg: GithubConfig, method: 'POST' | 'PUT' | 'PATCH', path: string, body: unknown): Promise<T> {
  if (!cfg.token) throw new GithubError('Ohne GitHub-Token kann das Portal nichts auf GitHub ändern. In 02 Deploy ein eigenes Token hinterlegen.', 400)
  let res: Response
  try {
    res = await fetch(`${cfg.apiBase}/repos/${cfg.repo}${path}`, {
      method,
      headers: { ...ghHeaders(cfg), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS * 3),
    })
  }
  catch {
    throw new GithubError('GitHub ist gerade nicht erreichbar.')
  }
  const data = await res.json().catch(() => ({})) as { message?: string, errors?: { message?: string }[] } & T
  if (res.ok) return data
  if (res.status === 401) throw new GithubError('Das GitHub-Token ist ungültig oder abgelaufen.', 502)
  if ((res.status === 403 || res.status === 429) && res.headers.get('x-ratelimit-remaining') === '0') {
    throw new GithubError('Das Abfragelimit von GitHub ist erreicht. Später erneut versuchen.', 503)
  }
  if (res.status === 403 || res.status === 404) {
    throw new GithubError('Das GitHub-Token darf das nicht. Nötig sind „Pull requests: Read and write“ und zum Mergen „Contents: Read and write“.', 403)
  }
  const why = [data.message, ...(data.errors ?? []).map(e => e.message)].filter(Boolean).join(': ')
  throw new GithubError(`GitHub lehnt ab${why ? `: ${why}` : ` (Status ${res.status})`}.`, res.status === 422 ? 400 : 409)
}

function checkRepo(cfg: GithubConfig) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(cfg.repo)) throw new GithubError('NUXT_GITHUB_REPO ist nicht gesetzt (owner/name).', 500)
}

/**
 * Alle gemergten PRs, egal in welchen Zweig, zuletzt gemergte zuerst. Ohne Filter auf den Entwicklungszweig, weil die
 * oberen PRs eines gemergten Stacks auf den Zweig des PRs darunter zielen (siehe carriedStackPulls).
 */
async function fetchMergedPulls(cfg: GithubConfig): Promise<GhPull[]> {
  const all: GhPull[] = []
  for (let page = 1; page <= MAX_PULL_PAGES; page++) {
    const q = new URLSearchParams({ state: 'closed', sort: 'updated', direction: 'desc', per_page: '100', page: String(page) })
    const list = await ghJson<GhPull[]>(cfg, `/pulls?${q}`)
    all.push(...list)
    if (list.length < 100) break
  }
  return all.filter(p => p.merged_at).sort((a, b) => b.merged_at!.localeCompare(a.merged_at!))
}

/**
 * PR-Nummern, die gemergt, aber noch nicht ausgerollt sind. Live ist ein PR, wenn sein Merge-Commit vom ausgerollten
 * Zweig erreichbar ist oder seine Nummer als „(#NN)“ in dessen letzten 100 Commits steht (frühere Squash-Übernahmen
 * main → netcup wie „Titel (#50) (#53)“, bei denen die SHAs nie auf netcup landeten).
 */
async function fetchPendingPulls(cfg: GithubConfig, pulls: GhPull[]): Promise<{ pending: number[], liveSince: string | null }> {
  const q = new URLSearchParams({ sha: cfg.liveBranch, per_page: '100' })
  const live = await ghJson<GhCommit[]>(cfg, `/commits?${q}`)
  const liveSince = live[0]?.commit.committer?.date ?? live[0]?.commit.author?.date ?? null
  const cmp = await ghJson<{ commits?: GhCommit[] }>(cfg, `/compare/${encodeURIComponent(cfg.liveBranch)}...${encodeURIComponent(cfg.branch)}`)
  const ahead = new Set((cmp.commits ?? []).map(c => c.sha))
  if (!ahead.size) return { pending: [], liveSince }
  const named = mentionedPrs(live.map(c => c.commit.message))
  return { pending: pulls.filter(p => p.merge_commit_sha && ahead.has(p.merge_commit_sha) && !named.has(p.number)).map(p => p.number), liveSince }
}

/** Alle offenen PRs, egal in welchen Zweig (gefiltert wird mit den Stacks in fetchSnapshot) */
async function fetchOpenPulls(cfg: GithubConfig): Promise<GhPull[]> {
  const q = new URLSearchParams({ state: 'open', sort: 'updated', direction: 'desc', per_page: '100' })
  return ghJson<GhPull[]>(cfg, `/pulls?${q}`)
}

/** Stacks (GitHub Stacked PRs), neueste zuerst; ohne Stack-Funktion (z. B. ältere GitHub-Server) leer */
async function fetchStacks(cfg: GithubConfig): Promise<GhStack[]> {
  const all: GhStack[] = []
  try {
    for (let page = 1; page <= 3; page++) {
      const list = await ghJson<GhStack[]>(cfg, `/stacks?per_page=100&page=${page}`)
      if (!Array.isArray(list)) break
      all.push(...list)
      if (list.length < 100) break
    }
  }
  catch (e) {
    if (e instanceof GithubError && e.status === 404) return []
    throw e
  }
  return all
}

/** Höchster Abstand zwischen zwei PRs eines Stack-Merges (GitHub: etwa eine Sekunde je PR) */
const STACK_MERGE_GAP_MS = 2 * 60_000

export type MergedPull = Pick<GhPull, 'number' | 'merged_at' | 'merge_commit_sha' | 'base' | 'head'>

/**
 * Gemergte PRs, die nicht direkt in den Entwicklungszweig gingen, sondern in den Zweig eines tieferen Stack-PRs, und
 * deren Änderung trotzdem dort angekommen ist. `merged` sind alle gemergten PRs (jeder Zielzweig). Zwei Belege:
 * - Stack gemergt (merge-async auf den obersten PR): GitHub mergt von unten nach oben, je PR etwa eine Sekunde später,
 *   jeder obere PR zielt dabei noch auf den Zweig des PRs darunter. Früher trugen alle denselben Merge-Commit wie der
 *   unterste PR, seit Dezember 2026 bekommt jeder einen eigenen (Kette auf dem Entwicklungszweig). Erkannt wird das
 *   darum an Zielzweig = Kopfzweig eines PRs im Entwicklungszweig und gleichem Merge-Commit ODER Merge kurz danach.
 * - Laut Stack (GitHub Stacked PRs) kam ein tieferer PR erst danach in den Entwicklungszweig.
 */
export function carriedStackPulls(stacks: readonly GhStack[], merged: readonly MergedPull[], branch: string): number[] {
  const inBranch = new Map(merged.filter(p => p.merged_at && p.base?.ref === branch).map(p => [p.number, p]))
  const lowerOf = new Map<number, number[]>()
  for (const s of stacks) {
    if (s.base?.ref !== branch) continue
    s.pull_requests.forEach((p, i) => lowerOf.set(p.number, [...(lowerOf.get(p.number) ?? []), ...s.pull_requests.slice(0, i).map(lo => lo.number)]))
  }
  // Kopfzweig → PRs, die schon im Entwicklungszweig sind
  const byHead = new Map<string, MergedPull[]>()
  const addHead = (p: MergedPull) => {
    if (p.head?.ref) byHead.set(p.head.ref, [...(byHead.get(p.head.ref) ?? []), p])
  }
  inBranch.forEach(addHead)
  const sameMerge = (p: MergedPull) => (p.base?.ref ? byHead.get(p.base.ref) ?? [] : []).some((lo) => {
    if (p.merge_commit_sha && lo.merge_commit_sha === p.merge_commit_sha) return true
    const gap = Date.parse(p.merged_at!) - Date.parse(lo.merged_at!)
    return gap >= 0 && gap <= STACK_MERGE_GAP_MS
  })
  const laterLower = (p: MergedPull) => (lowerOf.get(p.number) ?? []).some(n => (inBranch.get(n)?.merged_at ?? '') >= p.merged_at!)
  const out: number[] = []
  // Wiederholen, bis nichts mehr dazukommt: ein Stack trägt PR für PR nach oben
  for (let grew = true; grew;) {
    grew = false
    for (const p of merged) {
      if (!p.merged_at || inBranch.has(p.number)) continue
      if (!sameMerge(p) && !laterLower(p)) continue
      inBranch.set(p.number, p)
      addHead(p)
      out.push(p.number)
      grew = true
    }
  }
  return out
}

/** Stelle je PR-Nummer; nur Stacks auf den Entwicklungszweig */
export function stackPlaces(stacks: readonly GhStack[], branch: string): Map<number, StackPlace> {
  const out = new Map<number, StackPlace>()
  for (const s of stacks) {
    if (s.base?.ref !== branch) continue
    s.pull_requests.forEach((p, i) => {
      if (!out.has(p.number)) out.set(p.number, { number: s.number, position: i + 1, size: s.pull_requests.length })
    })
  }
  return out
}

interface Snapshot {
  merged: GhPull[]
  open: GhPull[]
  places: [number, StackPlace][]
}

/**
 * Gemergte und offene PRs samt Stacks in einem Abruf, damit beide Listen denselben Stand zeigen
 * (sonst steht ein eben gemergter PR noch bis zu 10 Minuten unter „Im Test“ oder fehlt kurz in beiden).
 */
async function fetchSnapshot(cfg: GithubConfig): Promise<Snapshot> {
  const [all, openAll, stacks] = await Promise.all([fetchMergedPulls(cfg), fetchOpenPulls(cfg), fetchStacks(cfg)])
  const places = stackPlaces(stacks, cfg.branch)
  // Direkt in den Entwicklungszweig oder über den Stack darunter; Deploy-PRs (in den ausgerollten Zweig) nicht
  const carried = new Set(carriedStackPulls(stacks, all, cfg.branch))
  const merged = all.filter(p => p.base?.ref === cfg.branch || carried.has(p.number))
  const mergedNumbers = new Set(merged.map(p => p.number))
  // Offen: in den Entwicklungszweig oder Teil eines Stacks darauf; Deploy-PRs (in den ausgerollten Zweig) nicht
  const open = openAll.filter(p => !mergedNumbers.has(p.number) && (p.base?.ref === cfg.branch || places.has(p.number)))
  return { merged, open, places: [...places] }
}

/** Neue Migrationen eines PRs aus seinen Dateien: packages/db/migrations/0037_name.sql → „0037_name“ */
export function migrationsOf(files: readonly { filename: string, status: string }[]): string[] {
  const out: string[] = []
  for (const f of files) {
    if (f.status !== 'added') continue
    const slash = f.filename.lastIndexOf('/')
    const dir = f.filename.slice(0, slash + 1)
    const file = f.filename.slice(slash + 1)
    if (!dir.endsWith('migrations/') || !file.endsWith('.sql') || !/^\d{4}_/.test(file)) continue
    out.push(file.slice(0, -4))
  }
  return out.sort()
}

/** Umfang und neue Migrationen eines gemergten PRs (zwei Abfragen; ändert sich nach dem Merge nicht mehr) */
export async function fetchPullInfo(cfg: GithubConfig, number: number): Promise<PullInfo> {
  checkRepo(cfg)
  const d = await ghJson<GhPullDetail>(cfg, `/pulls/${number}`)
  const files = await ghJson<GhFile[]>(cfg, `/pulls/${number}/files?per_page=100`)
  return { additions: d.additions ?? 0, deletions: d.deletions ?? 0, changedFiles: d.changed_files ?? files.length, migrations: migrationsOf(files) }
}

/* ---------- Zwischenspeicher ---------- */

interface Cached<T> { at: number, value: T }
const cache = new Map<string, Cached<unknown>>()

/**
 * Wert aus dem Speicher, sonst frisch; bei Fehler der letzte Stand (stale), sonst der Fehler.
 * `force` (manuelles Aktualisieren) übergeht die 10 Minuten, nicht aber MIN_REFRESH_MS.
 */
export async function cached<T>(key: string, load: () => Promise<T>, now: number, force = false, ttl = TTL_MS): Promise<{ value: T, at: number, stale: boolean }> {
  const hit = cache.get(key) as Cached<T> | undefined
  if (hit && now - hit.at < (force ? Math.min(MIN_REFRESH_MS, ttl) : ttl)) return { value: hit.value, at: hit.at, stale: false }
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

/** Einträge vergessen, deren Schlüssel so beginnen (z. B. nach einem Deploy der Live-Abgleich des Portal-Repos) */
export function dropGithubCache(prefix: string) {
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) cache.delete(key)
  }
}

/** Commits aller PRs des Repos vergessen (manuelles Aktualisieren: offene PRs bekommen neue Commits) */
export function dropCommitCache(cfg: GithubConfig) {
  for (const key of cache.keys()) {
    if (key.startsWith(`${cfg.repo}#`) && key.endsWith(':commits')) cache.delete(key)
  }
}

/* ---------- Abfragen ---------- */

function toEntry(cfg: GithubConfig, p: GhPull, pending: Set<number> | null, places: Map<number, StackPlace>): PullEntry {
  return {
    number: p.number,
    title: p.title.trim(),
    url: p.html_url || `https://github.com/${cfg.repo}/pull/${p.number}`,
    author: p.user?.login ?? 'unbekannt',
    mergedAt: p.merged_at!,
    body: parseBody(p.body),
    live: pending ? !pending.has(p.number) : null,
    stack: places.get(p.number) ?? null,
  }
}

function matches(e: Pick<PullEntry, 'number' | 'title' | 'author' | 'body'>, q: string): boolean {
  const hay = `#${e.number}\n${e.title}\n${e.author}\n${e.body.map(b => b.text).join('\n')}`.toLowerCase()
  return q.split(/\s+/).filter(Boolean).every(w => hay.includes(w))
}

/** Alle gemergten PRs mit „noch nicht live“ und letztem Deploy; `force` = manuell aktualisieren (siehe cached) */
export async function loadPullList(cfg: GithubConfig, now = Date.now(), force = false): Promise<PullList> {
  checkRepo(cfg)
  const base = `${cfg.repo}@${cfg.branch}`
  const snap = await cached(`${base}:pulls`, () => fetchSnapshot(cfg), now, force)
  const pulls = { ...snap, value: snap.value.merged }
  const places = new Map(snap.value.places)
  // Die Markierung ist Zusatz: scheitert der Abgleich, bleibt die Liste trotzdem sichtbar
  let pending: Set<number> | null = null
  let liveSince: string | null = null
  let pendingStale = false
  const deploys = Boolean(cfg.liveBranch && cfg.liveBranch !== cfg.branch)
  if (deploys) {
    try {
      const p = await cached(`${base}<${cfg.liveBranch}`, () => fetchPendingPulls(cfg, pulls.value), now, force)
      pending = new Set(p.value.pending)
      liveSince = p.value.liveSince
      pendingStale = p.stale
    }
    catch {
      pending = null
    }
  }
  return {
    entries: pulls.value.map(p => toEntry(cfg, p, pending, places)),
    pendingCount: pending ? pending.size : null,
    liveSince,
    fetchedAt: new Date(pulls.at).toISOString(),
    stale: pulls.stale || pendingStale,
    repoUrl: `https://github.com/${cfg.repo}`,
    deployUrl: deploys ? `https://github.com/${cfg.repo}/compare/${encodeURIComponent(cfg.liveBranch)}...${encodeURIComponent(cfg.branch)}?expand=1` : null,
  }
}

/** Offene PRs in den Entwicklungszweig und offene Stack-PRs darauf, zuletzt geänderte zuerst */
export async function loadOpenPulls(cfg: GithubConfig, now = Date.now()): Promise<{ pulls: OpenPullEntry[], stale: boolean }> {
  checkRepo(cfg)
  const r = await cached(`${cfg.repo}@${cfg.branch}:pulls`, () => fetchSnapshot(cfg), now)
  const places = new Map(r.value.places)
  return {
    stale: r.stale,
    pulls: r.value.open.map(p => ({
      number: p.number,
      title: p.title.trim(),
      url: p.html_url || `https://github.com/${cfg.repo}/pull/${p.number}`,
      author: p.user?.login ?? 'unbekannt',
      createdAt: p.created_at ?? '',
      updatedAt: p.updated_at ?? p.created_at ?? '',
      draft: Boolean(p.draft),
      body: parseBody(p.body),
      stack: places.get(p.number) ?? null,
      headSha: p.head?.sha ?? null,
    })),
  }
}

/** Trifft die Suche (alle Wörter in Titel, Text, Nummer oder Autor)? */
export function matchesPull(e: { number: number, title: string, author: string, body: BodyBlock[] }, q: string): boolean {
  return matches(e, q.trim().toLowerCase())
}

/** Seite der gemergten PRs, optional gefiltert (Suche und Zusatzbedingung) */
export async function loadPullPage(cfg: GithubConfig, page: number, query = '', now = Date.now(), filter?: (e: PullEntry) => boolean): Promise<PullPage> {
  const list = await loadPullList(cfg, now)
  const q = query.trim().toLowerCase()
  const hits = list.entries.filter(e => (!q || matches(e, q)) && (!filter || filter(e)))
  const start = (page - 1) * PER_PAGE
  return {
    pulls: hits.slice(start, start + PER_PAGE),
    total: hits.length,
    hasMore: start + PER_PAGE < hits.length,
    pendingCount: list.pendingCount,
    fetchedAt: list.fetchedAt,
    stale: list.stale,
    repoUrl: list.repoUrl,
  }
}

/** Commits eines PRs ohne Merge-Commits („main übernehmen“, „Merge branch …“) und ohne doppelte Titel */
export async function loadPullCommits(cfg: GithubConfig, number: number, now = Date.now()): Promise<PullCommit[]> {
  checkRepo(cfg)
  const r = await cached(`${cfg.repo}#${number}:commits`, () => ghJson<GhCommit[]>(cfg, `/pulls/${number}/commits?per_page=100`), now)
  const seen = new Set<string>()
  const out: PullCommit[] = []
  for (const c of r.value) {
    if ((c.parents?.length ?? 1) > 1) continue
    const title = (c.commit.message.split('\n')[0] ?? '').trim()
    if (seen.has(title)) continue
    seen.add(title)
    out.push({
      sha: c.sha,
      shortSha: c.sha.slice(0, 7),
      url: c.html_url,
      title,
      author: c.author?.login ?? c.commit.author?.name ?? 'unbekannt',
      date: c.commit.committer?.date ?? c.commit.author?.date ?? '',
    })
  }
  return out
}

/* ---------- Weitere Repos: Commits als Änderungen, Repo prüfen ---------- */

/** Commit auf dem Hauptzweig (Repos ohne PRs, z. B. Server-Skripte, in die direkt gepusht wird) */
export interface CommitEntry {
  sha: string
  shortSha: string
  title: string
  url: string
  author: string
  /** ISO-Zeitpunkt des Commits */
  date: string
  /** Rest der Commit-Nachricht als Absätze (Abschnitt „Für Mitglieder“ wie bei PRs) */
  body: BodyBlock[]
  /** false = noch nicht im Release-Zweig; null = unbekannt; ohne Release-Zweig immer true */
  live: boolean | null
}

export interface CommitList {
  entries: CommitEntry[]
  pendingCount: number | null
  /** letzter Commit im Release-Zweig; null ohne Release-Zweig oder unbekannt */
  liveSince: string | null
  fetchedAt: string
  stale: boolean
  repoUrl: string
}

/** Zeitpunkt des letzten Commits im Release-Zweig und die Commits des Hauptzweigs, die dort noch fehlen */
async function fetchAhead(cfg: GithubConfig): Promise<{ ahead: string[], liveSince: string | null }> {
  const head = await ghJson<GhCommit[]>(cfg, `/commits?${new URLSearchParams({ sha: cfg.liveBranch, per_page: '1' })}`)
  const liveSince = head[0]?.commit.committer?.date ?? head[0]?.commit.author?.date ?? null
  const cmp = await ghJson<{ commits?: GhCommit[] }>(cfg, `/compare/${encodeURIComponent(cfg.liveBranch)}...${encodeURIComponent(cfg.branch)}`)
  return { ahead: (cmp.commits ?? []).map(c => c.sha), liveSince }
}

/** Die letzten 100 Commits auf dem Hauptzweig ohne Merge-Commits, neueste zuerst; live = im Release-Zweig */
export async function loadCommitList(cfg: GithubConfig, now = Date.now(), force = false): Promise<CommitList> {
  checkRepo(cfg)
  const base = `${cfg.repo}@${cfg.branch}`
  const list = await cached(`${base}:commits`, () => ghJson<GhCommit[]>(cfg, `/commits?${new URLSearchParams({ sha: cfg.branch, per_page: '100' })}`), now, force)
  const release = Boolean(cfg.liveBranch && cfg.liveBranch !== cfg.branch)
  let ahead: Set<string> | null = null
  let liveSince: string | null = null
  let aheadStale = false
  if (release) {
    try {
      const r = await cached(`${base}<${cfg.liveBranch}:ahead`, () => fetchAhead(cfg), now, force)
      ahead = new Set(r.value.ahead)
      liveSince = r.value.liveSince
      aheadStale = r.stale
    }
    catch {
      ahead = null
    }
  }
  const entries = list.value.filter(c => (c.parents?.length ?? 1) <= 1).map((c) => {
    const [first = '', ...rest] = c.commit.message.split('\n')
    return {
      sha: c.sha,
      shortSha: c.sha.slice(0, 7),
      title: first.trim() || c.sha.slice(0, 7),
      url: c.html_url || `https://github.com/${cfg.repo}/commit/${c.sha}`,
      author: c.author?.login ?? c.commit.author?.name ?? 'unbekannt',
      date: c.commit.committer?.date ?? c.commit.author?.date ?? new Date(now).toISOString(),
      body: parseBody(rest.join('\n')),
      live: release ? (ahead ? !ahead.has(c.sha) : null) : true,
    }
  })
  return {
    entries,
    pendingCount: release && ahead ? entries.filter(e => e.live === false).length : release ? null : 0,
    liveSince,
    fetchedAt: new Date(list.at).toISOString(),
    stale: list.stale || aheadStale,
    repoUrl: `https://github.com/${cfg.repo}`,
  }
}

/** Ergebnis von „Prüfen“ beim Eintragen eines Repos */
export interface RepoCheck {
  repo: string
  private: boolean
  defaultBranch: string
  branchOk: boolean
  releaseBranchOk: boolean | null
}

/** Darf das Token das Repo lesen, gibt es Haupt- und Release-Zweig? (bis zu drei Abfragen, ohne Zwischenspeicher) */
export async function checkGithubRepo(cfg: GithubConfig): Promise<RepoCheck> {
  checkRepo(cfg)
  const meta = await ghJson<{ full_name: string, private: boolean, default_branch: string }>(cfg, '')
  const branchExists = async (b: string) => {
    try {
      await ghJson(cfg, `/branches/${encodeURIComponent(b)}`)
      return true
    }
    catch (e) {
      if (e instanceof GithubError && e.status === 404) return false
      throw e
    }
  }
  return {
    repo: meta.full_name || cfg.repo,
    private: Boolean(meta.private),
    defaultBranch: meta.default_branch || 'main',
    branchOk: await branchExists(cfg.branch),
    releaseBranchOk: cfg.liveBranch ? await branchExists(cfg.liveBranch) : null,
  }
}

/**
 * Entwicklerportal › GitHub: Änderungen aller Repos in einer Liste. Das Portal-Repo liefert gemergte PRs wie bisher
 * (Eingang changelog_pr, Umfang und Migrationen je PR); weitere Repos liefern gemergte PRs oder Commits auf ihrem
 * Hauptzweig, ihr Eingang steht in github_change. „Live“ heißt: im Release-Zweig angekommen, ohne Release-Zweig
 * gleich beim Merge. Der Minutentakt gleicht die weiteren Repos ab (neue Änderungen in den Eingang, Live-Stand).
 */
import { and, eq, inArray, schema as s, sql } from '@eudef/db'
import { CHANGELOG_LIMITS, githubRefLabel, PORTAL_REPO_KEY, suggestFromPr } from '@eudef/domain'
import { type ExtraRepo, loadExtraRepos } from './github-repos.ts'
import {
  type BodyBlock, type GithubConfig, GithubError, loadCommitList, loadOpenPulls, loadPullList, type PullList,
  type StackPlace,
} from './github.ts'
import type { Db } from './people.ts'

/** Eine Änderung (PR oder Commit) in einem der Repos */
export interface DevChange {
  /** „portal:12“ bzw. „<repoId>:<ref>“ */
  key: string
  /** Repo-Kennung: „portal“ oder die ID als Text */
  repo: string
  kind: 'pull' | 'commit'
  /** PR-Nummer als Text oder volle SHA */
  ref: string
  label: string
  /** PR-Nummer (für Commits je PR); null bei Commits */
  number: number | null
  title: string
  url: string
  author: string
  /** ISO-Zeitpunkt des Merges bzw. Commits */
  at: string
  body: BodyBlock[]
  /** false = noch nicht im Release-Zweig; null = unbekannt */
  live: boolean | null
  stack: StackPlace | null
}

/** Offener PR (noch nicht gemergt) in einem Repo mit PR-Quelle */
export interface DevOpenPull {
  key: string
  repo: string
  number: number
  title: string
  url: string
  author: string
  createdAt: string
  updatedAt: string
  draft: boolean
  body: BodyBlock[]
  stack: StackPlace | null
  headSha: string | null
}

/** Stand eines Repos nach dem Laden */
export interface DevRepoState {
  key: string
  /** null = nicht geladen (Fehler ohne früheren Stand) */
  fetchedAt: string | null
  stale: boolean
  error: string
  /** noch nicht im Release-Zweig; null = unbekannt */
  pendingCount: number | null
  /** letzter Commit im Release-Zweig */
  liveSince: string | null
  total: number
}

export interface RepoChanges {
  changes: DevChange[]
  open: DevOpenPull[]
  state: DevRepoState
}

function pullChanges(repoKey: string, list: PullList, release: boolean): DevChange[] {
  return list.entries.map(e => ({
    key: `${repoKey}:${e.number}`,
    repo: repoKey,
    kind: 'pull' as const,
    ref: String(e.number),
    label: `#${e.number}`,
    number: e.number,
    title: e.title,
    url: e.url,
    author: e.author,
    at: e.mergedAt,
    body: e.body,
    live: release ? e.live : true,
    stack: e.stack,
  }))
}

function failed(key: string, e: unknown): RepoChanges {
  return { changes: [], open: [], state: { key, fetchedAt: null, stale: false, error: (e as Error).message, pendingCount: null, liveSince: null, total: 0 } }
}

/** Portal-Repo: gemergte und offene PRs, live = im ausgerollten Zweig (NUXT_GITHUB_LIVE_BRANCH) */
export async function loadPortalChanges(base: GithubConfig, now: number, force: boolean): Promise<RepoChanges & { list: PullList | null }> {
  try {
    const list = await loadPullList(base, now, force)
    let open: DevOpenPull[] = []
    try {
      open = (await loadOpenPulls(base, now)).pulls.map(p => ({ ...p, key: `${PORTAL_REPO_KEY}:${p.number}`, repo: PORTAL_REPO_KEY }))
    }
    catch {
      // offene PRs sind Zusatz
    }
    const changes = pullChanges(PORTAL_REPO_KEY, list, true)
    return {
      list,
      changes,
      open,
      state: { key: PORTAL_REPO_KEY, fetchedAt: list.fetchedAt, stale: list.stale, error: '', pendingCount: list.pendingCount, liveSince: list.liveSince, total: changes.length },
    }
  }
  catch (e) {
    if (!(e instanceof GithubError)) throw e
    return { ...failed(PORTAL_REPO_KEY, e), list: null }
  }
}

/** Weiteres Repo: gemergte PRs (mit offenen) oder Commits auf dem Hauptzweig */
export async function loadExtraChanges(x: ExtraRepo, now: number, force: boolean): Promise<RepoChanges> {
  const key = x.view.key
  if (x.tokenError) return failed(key, new Error(`Das eigene Token lässt sich nicht entschlüsseln (NUXT_SECRET_KEY geändert?). Bitte neu eintragen.`))
  const release = Boolean(x.cfg.liveBranch)
  try {
    if (x.row.source === 'commits') {
      const list = await loadCommitList(x.cfg, now, force)
      const changes: DevChange[] = list.entries.map(c => ({
        key: `${key}:${c.sha}`,
        repo: key,
        kind: 'commit',
        ref: c.sha,
        label: githubRefLabel('commit', c.sha),
        number: null,
        title: c.title,
        url: c.url,
        author: c.author,
        at: c.date,
        body: c.body,
        live: c.live,
        stack: null,
      }))
      return { changes, open: [], state: { key, fetchedAt: list.fetchedAt, stale: list.stale, error: '', pendingCount: list.pendingCount, liveSince: list.liveSince, total: changes.length } }
    }
    const list = await loadPullList(x.cfg, now, force)
    let open: DevOpenPull[] = []
    try {
      open = (await loadOpenPulls(x.cfg, now)).pulls.map(p => ({ ...p, key: `${key}:${p.number}`, repo: key }))
    }
    catch {
      // offene PRs sind Zusatz
    }
    const changes = pullChanges(key, list, release)
    return {
      changes,
      open,
      state: { key, fetchedAt: list.fetchedAt, stale: list.stale, error: '', pendingCount: release ? list.pendingCount : 0, liveSince: list.liveSince, total: changes.length },
    }
  }
  catch (e) {
    if (!(e instanceof GithubError)) throw e
    return failed(key, e)
  }
}

/* ---------- Eingang der weiteren Repos ---------- */

type ChangeRow = typeof s.githubChange.$inferInsert

function changeRow(x: ExtraRepo, c: DevChange, status: 'open' | 'internal' | null): ChangeRow {
  const sug = suggestFromPr(c.title, c.body)
  const internal = status === 'internal' || (status === null && (!x.row.inbox || sug.internal))
  return {
    repoId: x.row.id,
    ref: c.ref.slice(0, 40),
    kind: c.kind,
    title: c.title.slice(0, 255),
    author: c.author.slice(0, 64),
    url: c.url.slice(0, 255),
    mergedAt: new Date(c.at),
    suggestion: sug.text.slice(0, CHANGELOG_LIMITS.text) || c.title.slice(0, 255),
    type: sug.type,
    // Standard-Bereich des Repos, sonst aus dem PR; Sichtbarkeit aus dem PR, wenn dort enger angegeben
    area: (x.row.area || sug.area).slice(0, CHANGELOG_LIMITS.area),
    visibility: sug.visibility !== 'all' ? sug.visibility : x.row.visibility,
    fromSection: sug.fromSection,
    status: internal ? 'internal' : 'open',
    live: c.live === true,
  }
}

/**
 * Neue Änderungen eines Repos in den Eingang (ab inboxSince; ohne Eingang gleich als intern, damit sie sich trotzdem
 * verknüpfen lassen) und den Live-Stand bekannter Änderungen nachführen. Liefert die Zahl neuer offener Einträge.
 */
export async function syncExtraChanges(db: Db, x: ExtraRepo, changes: readonly DevChange[]): Promise<number> {
  if (!changes.length) return 0
  const refs = changes.map(c => c.ref)
  const known = new Map((await db.select({ ref: s.githubChange.ref, live: s.githubChange.live }).from(s.githubChange)
    .where(and(eq(s.githubChange.repoId, x.row.id), inArray(s.githubChange.ref, refs)))).map(r => [r.ref, r.live]))
  const since = x.row.inboxSince.getTime()
  const add = changes.filter(c => !known.has(c.ref) && new Date(c.at).getTime() >= since).map(c => changeRow(x, c, null))
  if (add.length) await db.insert(s.githubChange).values(add).onDuplicateKeyUpdate({ set: { ref: sql`ref` } })
  const nowLive = changes.filter(c => c.live === true && known.get(c.ref) === false).map(c => c.ref)
  const notLive = changes.filter(c => c.live === false && known.get(c.ref) === true).map(c => c.ref)
  if (nowLive.length) await db.update(s.githubChange).set({ live: true }).where(and(eq(s.githubChange.repoId, x.row.id), inArray(s.githubChange.ref, nowLive)))
  if (notLive.length) await db.update(s.githubChange).set({ live: false }).where(and(eq(s.githubChange.repoId, x.row.id), inArray(s.githubChange.ref, notLive)))
  return add.filter(r => r.status === 'open').length
}

/** Änderung im Eingang sicherstellen (auch ältere als der Abgleich), z. B. für „In Entwurf übernehmen“ und „Verknüpfen“ */
export async function ensureExtraChange(db: Db, x: ExtraRepo, c: DevChange): Promise<number> {
  const where = and(eq(s.githubChange.repoId, x.row.id), eq(s.githubChange.ref, c.ref))
  const [have] = await db.select({ id: s.githubChange.id }).from(s.githubChange).where(where)
  if (have) return have.id
  await db.insert(s.githubChange).values(changeRow(x, c, 'open')).onDuplicateKeyUpdate({ set: { ref: sql`ref` } })
  const [row] = await db.select({ id: s.githubChange.id }).from(s.githubChange).where(where)
  return row!.id
}

/** Stand im Changelog je Änderung eines weiteren Repos (Schlüssel: ref) */
export async function changelogStateOfChanges(db: Db, repoId: number, refs: readonly string[]) {
  if (!refs.length) return new Map<string, { id: number, status: 'open' | 'taken' | 'internal', entryId: number | null, edition: string | null, entryStatus: string | null }>()
  const rows = await db.select({
    id: s.githubChange.id,
    ref: s.githubChange.ref,
    status: s.githubChange.status,
    entryId: s.githubChange.entryId,
    edition: s.changelogEntry.edition,
    entryStatus: s.changelogEntry.status,
  }).from(s.githubChange).leftJoin(s.changelogEntry, eq(s.changelogEntry.id, s.githubChange.entryId))
    .where(and(eq(s.githubChange.repoId, repoId), inArray(s.githubChange.ref, [...refs])))
  return new Map(rows.map(r => [r.ref, { id: r.id, status: r.status, entryId: r.entryId, edition: r.edition, entryStatus: r.entryStatus }]))
}

/** Takt: alle weiteren Repos abgleichen; Fehler eines Repos halten die anderen nicht auf */
export async function syncAllExtraRepos(db: Db, base: GithubConfig, secretKey: string, now: number): Promise<{ added: number, errors: number }> {
  let added = 0
  let errors = 0
  for (const x of await loadExtraRepos(db, base, secretKey)) {
    const r = await loadExtraChanges(x, now, false)
    if (r.state.error) {
      errors++
      continue
    }
    added += await syncExtraChanges(db, x, r.changes)
  }
  return { added, errors }
}

/* ---------- Alle Repos zusammen ---------- */

export interface DevChangeSet {
  /** Änderungen aller gewählten Repos, zuletzt gemergte zuerst */
  changes: DevChange[]
  open: DevOpenPull[]
  states: DevRepoState[]
  /** Liste des Portal-Repos (Deploy-Link, „sobald live“); null, wenn nicht geladen */
  portal: PullList | null
  extras: ExtraRepo[]
}

/** Änderungen laden: alle Repos (`repo` leer oder „all“) oder nur eines („portal“ bzw. ID) */
export async function loadDevChanges(db: Db, base: GithubConfig, secretKey: string, opts: { repo?: string, force?: boolean } = {}, now = Date.now()): Promise<DevChangeSet> {
  const want = (key: string) => !opts.repo || opts.repo === 'all' || opts.repo === key
  const force = Boolean(opts.force)
  const extras = await loadExtraRepos(db, base, secretKey)
  const jobs: Promise<RepoChanges & { list?: PullList | null }>[] = []
  if (base.repo && want(PORTAL_REPO_KEY)) jobs.push(loadPortalChanges(base, now, force))
  for (const x of extras) if (want(x.view.key)) jobs.push(loadExtraChanges(x, now, force))
  const results = await Promise.all(jobs)
  return {
    changes: results.flatMap(r => r.changes).sort((a, b) => b.at.localeCompare(a.at)),
    open: results.flatMap(r => r.open).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    states: results.map(r => r.state),
    portal: results.find(r => r.state.key === PORTAL_REPO_KEY)?.list ?? null,
    extras,
  }
}

/** Eine Änderung über Repo-Kennung und Verweis finden (für Übernehmen und Verknüpfen) */
export async function findDevChange(db: Db, base: GithubConfig, secretKey: string, repo: string, ref: string, now = Date.now()) {
  const set = await loadDevChanges(db, base, secretKey, { repo }, now)
  const state = set.states[0]
  if (!state) return { error: 'Repo nicht gefunden.' as const }
  const change = set.changes.find(c => c.ref === ref)
  if (!change) return { error: state.error || 'Änderung nicht gefunden (nur gemergte PRs bzw. die letzten 100 Commits).' }
  const extra = set.extras.find(x => x.view.key === repo) ?? null
  return { change, extra, portal: set.portal }
}

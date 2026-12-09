/**
 * Entwicklerportal › 02 Deploy (nur Superuser): der Weg vom Entwicklungszweig ins Live-Portal.
 * GitHub liefert die Köpfe von main, netcup und deploy-netcup, den offenen Deploy-PR (main → netcup) mit seinen Checks,
 * die gemergten Deploy-PRs und die Läufe des Workflows „Deploy netcup Webhosting“. Das Portal selbst kennt seinen Stand
 * aus der Datei VERSION des Pakets (app.cjs → EUDEF_BUILD) und hält je Stand den ersten Start in deploy_run fest.
 * Daraus entstehen Lage und Schritte (Regeln in @eudef/domain/deploy). Mit Token fragt die Seite GitHub höchstens jede
 * Minute, ohne Token alle 10 Minuten. Anlegen und Mergen des Deploy-PRs braucht ein Token mit Schreibrecht; gemergt wird
 * nur per Merge-Commit (sonst laufen main und netcup auseinander) und nur über den Knopf, nie automatisch. Jeder
 * Superuser kann sein eigenes Token hinterlegen (deploy-token.ts); das geht dann vor dem Token aus der Umgebung.
 */
import { desc, schema as s, sql } from '@eudef/db'
import {
  checksState, DEPLOY_HISTORY, type DeployScene, deployContents, deploysInFlight, deployPullBody, deployPullTitle, deployScene, findTicketRefs,
  type DeployStep, deploySteps, packageSource, parseBuildVersion, sameSha,
} from '@eudef/domain'
import { z } from 'zod'
import { changelogInboxAction, changelogStateOfPulls, createChangelogDraft } from './changelog.ts'
import { fillPullInfos, loadPullInfos } from './changelog-github.ts'
import {
  cached, dropGithubCache, type GhPull, ghJson, ghWrite, type GithubConfig, GithubError, loadOpenPulls, loadPullList,
  type PullList, type StackPlace, TTL_MS,
} from './github.ts'
import { type Actor, ServiceError } from './member-admin.ts'
import type { Db } from './people.ts'
import { checkDeployTickets, DeployTicketInput, linkDeployTicket } from './portal-wishes.ts'

export interface DeployConfig {
  /** Zweig mit dem fertigen Paket, den Plesk holt */
  packageBranch: string
  /** Datei des Workflows, der das Paket baut */
  workflow: string
  /** Token mit Schreibrecht; leer = Portal-Token */
  token: string
  /** Link „Plesk öffnen“; leer = kein Knopf */
  pleskUrl: string
  /** Eigenes Token der Person, die gerade schaut oder klickt (geht vor), mit ihrem GitHub-Konto */
  own?: { token: string, login: string | null }
}

/** Womit Anlegen und Mergen laufen: eigenes Token, NUXT_DEPLOY_TOKEN, NUXT_GITHUB_TOKEN oder gar nicht */
export type DeployTokenSource = 'own' | 'deploy' | 'portal' | null
export function deployTokenSource(cfg: GithubConfig, d: DeployConfig): DeployTokenSource {
  if (d.own?.token) return 'own'
  if (d.token) return 'deploy'
  return cfg.token ? 'portal' : null
}

/* ---------- eigener Stand ---------- */

/** Startzeit des Prozesses (einmal beim Laden des Moduls, also beim Start des Servers) */
const STARTED_AT = new Date(Math.round(performance.timeOrigin)).toISOString()

export interface BuildInfo {
  /** Quell-Commit des Pakets; null = ohne VERSION gestartet (lokal, Docker ohne EUDEF_BUILD) */
  commit: string | null
  builtAt: string | null
  startedAt: string
  migrateMs: number | null
  node: string
}

export function buildInfo(env: Record<string, string | undefined> = process.env): BuildInfo {
  const { commit, builtAt } = parseBuildVersion(env.EUDEF_BUILD)
  const ms = env.EUDEF_MIGRATE_MS ? Number(env.EUDEF_MIGRATE_MS) : Number.NaN
  return { commit, builtAt, startedAt: STARTED_AT, migrateMs: Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : null, node: process.version }
}

/** Ersten Start mit diesem Stand festhalten (spätere Neustarts ändern nichts) */
export async function recordDeployRun(db: Db, info: BuildInfo) {
  if (!info.commit) return
  await db.insert(s.deployRun).values({
    sha: info.commit,
    builtAt: info.builtAt ? new Date(info.builtAt) : null,
    startedAt: new Date(info.startedAt),
    migrateMs: info.migrateMs,
  }).onDuplicateKeyUpdate({ set: { sha: sql`sha` } })
}

/* ---------- GitHub ---------- */

interface GhBranch {
  commit: { sha: string, commit: { message: string, committer: { date: string } | null } }
}

interface GhPullFull extends GhPull {
  state?: string
  head: { ref: string, sha: string }
  mergeable: boolean | null
  mergeable_state?: string
}

interface GhRun {
  id: number
  status: string
  conclusion: string | null
  head_sha: string
  html_url: string
  created_at: string
  updated_at: string
  run_started_at?: string
}

interface Snapshot {
  main: string
  live: { sha: string, at: string | null }
  pkg: { source: string | null, at: string | null } | null
  open: { pull: GhPullFull, checks: ReturnType<typeof checksState>, failedChecks: string[] } | null
  /** gemergte Deploy-PRs, zuletzt gemergte zuerst */
  deploys: GhPull[]
  /** die Liste reicht bis zum ersten Deploy */
  complete: boolean
  runs: GhRun[]
}

const DEPLOY_PAGE = 30

/** Gerade angelegter Deploy-PR je Repo (2 Minuten), bis die Liste offener PRs ihn auch zeigt */
const justCreated = new Map<string, { number: number, until: number }>()

async function branchHead(cfg: GithubConfig, name: string): Promise<GhBranch | null> {
  try {
    return await ghJson<GhBranch>(cfg, `/branches/${encodeURIComponent(name)}`)
  }
  catch (e) {
    if (e instanceof GithubError && e.status === 404) return null
    throw e
  }
}

async function fetchSnapshot(cfg: GithubConfig, d: DeployConfig): Promise<Snapshot> {
  const owner = cfg.repo.split('/')[0]
  const openQ = new URLSearchParams({ state: 'open', base: cfg.liveBranch, head: `${owner}:${cfg.branch}`, per_page: '10' })
  const doneQ = new URLSearchParams({ state: 'closed', base: cfg.liveBranch, sort: 'updated', direction: 'desc', per_page: String(DEPLOY_PAGE) })
  const [main, live, pkg, openList, closed, runs] = await Promise.all([
    branchHead(cfg, cfg.branch),
    branchHead(cfg, cfg.liveBranch),
    branchHead(cfg, d.packageBranch),
    ghJson<GhPullFull[]>(cfg, `/pulls?${openQ}`),
    ghJson<GhPull[]>(cfg, `/pulls?${doneQ}`),
    ghJson<{ workflow_runs?: GhRun[] }>(cfg, `/actions/workflows/${encodeURIComponent(d.workflow)}/runs?per_page=10`)
      .then(r => r.workflow_runs ?? [])
      .catch((e) => {
        if (e instanceof GithubError && e.status === 404) return []
        throw e
      }),
  ])
  if (!main || !live) throw new GithubError(`Zweig ${!main ? cfg.branch : cfg.liveBranch} gibt es in ${cfg.repo} nicht.`, 404)
  // Deploy-PR: Kopf ist der Entwicklungszweig (ältere GitHub-Antworten ohne head gelten auch). Die Liste offener PRs
  // hinkt bei GitHub nach dem Anlegen ein paar Sekunden hinterher: einen gerade angelegten PR fragen wir direkt ab.
  const listed = openList.find(p => !p.head || p.head.ref === cfg.branch)?.number
  const expected = justCreated.get(cfg.repo)
  if (expected && (expected.until < Date.now() || expected.number === listed)) justCreated.delete(cfg.repo)
  const number = listed ?? (expected && expected.until >= Date.now() ? expected.number : undefined)
  let open: Snapshot['open'] = null
  const pull = number ? await ghJson<GhPullFull>(cfg, `/pulls/${number}`) : null
  // Gerade gemergt, Liste noch alt: der einzelne PR weiß es schon
  if (pull && pull.state !== 'closed') {
    const checks = await ghJson<{ check_runs?: { name: string, status: string, conclusion: string | null }[] }>(cfg, `/commits/${pull.head.sha}/check-runs?per_page=100`)
    const list = checks.check_runs ?? []
    open = {
      pull,
      checks: checksState(list),
      failedChecks: list.filter(c => c.status === 'completed' && checksState([c]) === 'failed').map(c => c.name).slice(0, 5),
    }
  }
  const deploys = closed.filter(p => p.merged_at).sort((a, b) => b.merged_at!.localeCompare(a.merged_at!))
  return {
    main: main.commit.sha,
    live: { sha: live.commit.sha, at: live.commit.commit.committer?.date ?? null },
    pkg: pkg ? { source: packageSource(pkg.commit.commit.message), at: pkg.commit.commit.committer?.date ?? null } : null,
    open,
    deploys,
    complete: closed.length < DEPLOY_PAGE,
    runs,
  }
}

/** Köpfe aus dem letzten Abruf: ändern sie sich, ist der Live-Abgleich der PR-Liste veraltet */
const lastHeads = new Map<string, string>()

/* ---------- Lage ---------- */

export interface WaitingPull {
  number: number
  title: string
  url: string
  author: string
  mergedAt: string
  additions: number | null
  deletions: number | null
  migrations: string[]
  /** Stand im Changelog: open = für Mitglieder, noch im Eingang · taken = steht in einer Ausgabe · internal · null = unbekannt */
  changelog: 'open' | 'taken' | 'internal' | null
  stack: StackPlace | null
  /** Ticketnummern aus Titel und Beschreibung (WUN-12, BUG-7 …), für „Deploy-PR anlegen“ */
  refs: string[]
}

/** PR in einem Deploy (laufend oder unterwegs) */
export interface DeployPull {
  number: number
  title: string
  url: string
  migrations: string[]
}

/** Deploy-PR, der gemergt ist, dessen Stand aber noch nicht läuft */
export interface DeployInFlight {
  number: number
  title: string
  url: string
  mergedAt: string
  /** null = unbekannt */
  prs: DeployPull[] | null
  migrations: string[]
}

export interface DeployHistoryRow {
  number: number
  title: string
  url: string
  mergedAt: string
  author: string
  /** enthaltene PRs; null = unbekannt (ältester Eintrag ohne Untergrenze) */
  prs: number[] | null
  migrations: string[]
  /** vom Merge bis zum ersten Start mit diesem Stand; null = unbekannt */
  liveAfterMs: number | null
  current: boolean
}

export interface DeployState {
  scene: DeployScene
  steps: DeployStep[]
  branches: { branch: string, liveBranch: string, packageBranch: string }
  running: BuildInfo & { short: string | null, number: number | null, prs: DeployPull[], migrations: number | null }
  heads: { main: string, live: string, package: string | null }
  waiting: WaitingPull[] | null
  migrations: string[]
  /** Gemergte Deploy-PRs, deren Stand noch nicht läuft (Workflow baut, Plesk holt …), neueste zuerst */
  deploying: DeployInFlight[]
  open: {
    number: number
    title: string
    url: string
    createdAt: string | null
    headSha: string
    checks: ReturnType<typeof checksState>
    failedChecks: string[]
    mergeable: boolean | null
  } | null
  run: { status: string, conclusion: string | null, url: string, startedAt: string | null, updatedAt: string } | null
  packageAt: string | null
  history: DeployHistoryRow[]
  /** offene PRs, die noch nicht im Entwicklungszweig sind */
  openPulls: number
  canWrite: boolean
  /** Woher das Schreib-Token kommt; `ownLogin` = GitHub-Konto des eigenen Tokens */
  writeToken: { source: DeployTokenSource, ownLogin: string | null }
  pleskUrl: string
  repoUrl: string
  fetchedAt: string
  stale: boolean
}

export function writeConfig(cfg: GithubConfig, d: DeployConfig): GithubConfig {
  return { ...cfg, token: d.own?.token || d.token || cfg.token }
}

async function appliedMigrations(db: Db): Promise<number | null> {
  try {
    const [rows] = await db.execute(sql`SELECT COUNT(*) AS n FROM __drizzle_migrations`) as unknown as [Array<{ n: number }>]
    return Number(rows[0]?.n ?? 0)
  }
  catch {
    return null
  }
}

export async function loadDeployState(db: Db, cfg: GithubConfig, d: DeployConfig, now = Date.now(), force = false): Promise<DeployState> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(cfg.repo)) throw new ServiceError('NUXT_GITHUB_REPO ist nicht gesetzt (owner/name).', 500)
  if (!cfg.liveBranch || cfg.liveBranch === cfg.branch) throw new ServiceError('Ohne ausgerollten Zweig (NUXT_GITHUB_LIVE_BRANCH) gibt es keinen Deploy.', 400)
  const snap = await cached(`${cfg.repo}:deploy`, () => fetchSnapshot(cfg, d), now, force, cfg.token ? 60_000 : TTL_MS)
  const sn = snap.value
  // Neuer Kopf von main oder netcup: PR-Liste und Live-Abgleich sofort neu, nicht erst nach 10 Minuten
  const heads = `${sn.main}<${sn.live.sha}`
  if (lastHeads.has(cfg.repo) && lastHeads.get(cfg.repo) !== heads) dropGithubCache(`${cfg.repo}@`)
  lastHeads.set(cfg.repo, heads)
  const list: PullList | null = await loadPullList(cfg, now, force).catch(() => null)
  const info = buildInfo()
  const byNumber = new Map((list?.entries ?? []).map(e => [e.number, e]))

  // Wartend: gemergt, aber noch nicht im ausgerollten Zweig
  const waitingEntries = list && list.pendingCount !== null ? list.entries.filter(e => e.live === false) : null
  const waitingNumbers = (waitingEntries ?? []).map(e => e.number)
  if (waitingNumbers.length) {
    try {
      await fillPullInfos(db, cfg, waitingNumbers, cfg.token ? 10 : 0)
    }
    catch {
      // Umfang und Migrationen sind Zusatz; der Takt holt sie nach
    }
  }
  const contents = deployContents(sn.deploys.slice(0, DEPLOY_HISTORY + 1).map(p => ({ number: p.number, mergedAt: p.merged_at! })), list?.entries ?? [], sn.complete)
  const historyNumbers = [...new Set([...contents.values()].flat())]
  const [infos, states, runs, migrations] = await Promise.all([
    loadPullInfos(db, [...waitingNumbers, ...historyNumbers]),
    changelogStateOfPulls(db, waitingNumbers),
    db.select().from(s.deployRun).orderBy(desc(s.deployRun.id)).limit(100),
    appliedMigrations(db),
  ])

  const waiting: WaitingPull[] | null = waitingEntries
    ? waitingEntries.map((e) => {
        const pi = infos.get(e.number)
        return {
          number: e.number,
          title: e.title,
          url: e.url,
          author: e.author,
          mergedAt: e.mergedAt,
          additions: pi?.additions ?? null,
          deletions: pi?.deletions ?? null,
          migrations: pi?.migrations ?? [],
          changelog: states.get(e.number)?.status ?? null,
          stack: e.stack,
          refs: findTicketRefs([e.title, ...e.body.map(b => b.text)].join('\n')),
        }
      })
    : null
  const waitingMigrations = [...new Set((waiting ?? []).flatMap(w => w.migrations))].sort()

  const liveDeploy = info.commit ? sn.deploys.find(p => sameSha(p.merge_commit_sha, info.commit)) ?? null : null
  const firstStart = (sha: string | null) => sha ? runs.find(r => sameSha(r.sha, sha)) ?? null : null
  const history: DeployHistoryRow[] = sn.deploys.slice(0, DEPLOY_HISTORY).map((p) => {
    const prs = contents.get(p.number) ?? null
    const start = firstStart(p.merge_commit_sha)
    return {
      number: p.number,
      title: p.title.trim(),
      url: p.html_url,
      mergedAt: p.merged_at!,
      author: p.user?.login ?? 'unbekannt',
      prs,
      migrations: [...new Set((prs ?? []).flatMap(n => infos.get(n)?.migrations ?? []))].sort(),
      liveAfterMs: start ? Math.max(0, start.startedAt.getTime() - Date.parse(p.merged_at!)) : null,
      current: p === liveDeploy,
    }
  })

  const run = sn.runs.find(r => sameSha(r.head_sha, sn.live.sha)) ?? null
  const open = sn.open
    ? {
        number: sn.open.pull.number,
        title: sn.open.pull.title.trim(),
        url: sn.open.pull.html_url,
        createdAt: sn.open.pull.created_at ?? null,
        headSha: sn.open.pull.head.sha,
        checks: sn.open.checks,
        failedChecks: sn.open.failedChecks,
        mergeable: sn.open.pull.mergeable,
      }
    : null
  const scene = deployScene({
    running: info.commit,
    liveHead: sn.live.sha,
    packageSource: sn.pkg?.source ?? null,
    packageAt: sn.pkg?.at ?? null,
    run: run ? { status: run.status, conclusion: run.conclusion } : null,
    open: !!open,
    waiting: waiting ? waiting.length : null,
  }, new Date(now))
  const branches = { branch: cfg.branch, liveBranch: cfg.liveBranch, packageBranch: d.packageBranch }
  const runView = run ? { status: run.status, conclusion: run.conclusion, url: run.html_url, startedAt: run.run_started_at ?? run.created_at, updatedAt: run.updated_at } : null
  const lastDeploy = sn.deploys[0] ? { number: sn.deploys[0].number, mergedAt: sn.deploys[0].merged_at! } : null
  const steps = deploySteps(scene, {
    liveNumber: liveDeploy?.number ?? null,
    waiting: waiting ? waiting.length : null,
    open: open ? { number: open.number, checks: open.checks, mergeable: open.mergeable } : null,
    lastDeploy,
    run: runView,
    packageAt: sn.pkg?.at ?? null,
    startedAt: info.startedAt,
    migrateMs: info.migrateMs,
  }, branches, new Date(now))

  const openPulls = await loadOpenPulls(cfg, now).then(r => r.pulls.length, () => 0)
  const livePrs = liveDeploy ? contents.get(liveDeploy.number) ?? [] : []
  const pullView = (n: number): DeployPull => {
    const e = byNumber.get(n)
    return { number: n, title: e?.title ?? '', url: e?.url ?? `https://github.com/${cfg.repo}/pull/${n}`, migrations: infos.get(n)?.migrations ?? [] }
  }
  const deploying = deploysInFlight(history, scene).map(h => ({
    number: h.number,
    title: h.title,
    url: h.url,
    mergedAt: h.mergedAt,
    prs: h.prs === null ? null : h.prs.map(pullView),
    migrations: h.migrations,
  }))
  return {
    scene,
    steps,
    branches,
    running: {
      ...info,
      short: info.commit ? info.commit.slice(0, 7) : null,
      number: liveDeploy?.number ?? null,
      prs: livePrs.map(pullView),
      migrations,
    },
    heads: { main: sn.main, live: sn.live.sha, package: sn.pkg?.source ?? null },
    waiting,
    migrations: waitingMigrations,
    deploying,
    open,
    run: runView,
    packageAt: sn.pkg?.at ?? null,
    history,
    openPulls,
    canWrite: deployTokenSource(cfg, d) !== null,
    writeToken: { source: deployTokenSource(cfg, d), ownLogin: d.own?.token ? d.own.login : null },
    pleskUrl: d.pleskUrl,
    repoUrl: `https://github.com/${cfg.repo}`,
    fetchedAt: new Date(snap.at).toISOString(),
    stale: snap.stale || !!list?.stale,
  }
}

/** Kurzfassung für Kopfzeile, Navigation und Übersicht (aus dem Zwischenspeicher) */
export async function loadDeploySummary(db: Db, cfg: GithubConfig, d: DeployConfig, now = Date.now()) {
  const st = await loadDeployState(db, cfg, d, now)
  return {
    scene: st.scene,
    liveNumber: st.running.number,
    waiting: st.waiting?.length ?? null,
    migrations: st.migrations,
    open: st.open?.number ?? null,
    /** Deploy-PR, der gerade ausgerollt wird (building … stuck) */
    deploying: st.deploying[0]?.number ?? null,
    failedRun: st.scene === 'failed' ? st.run?.url ?? null : null,
    packageAt: st.packageAt,
    startedAt: st.running.startedAt,
  }
}

/* ---------- Aktionen ---------- */

export const DeployAction = z.discriminatedUnion('op', [
  /** Deploy-PR main → netcup anlegen; `notes` = Patchnotes-Entwurf aus den PRs für Mitglieder */
  z.object({
    op: z.literal('create'),
    title: z.string().trim().max(200).optional(),
    backup: z.boolean().default(false),
    notes: z.boolean().default(false),
    /** Tickets aus dem Ticket-Board, die dieser Deploy schließt oder bearbeitet */
    tickets: z.array(DeployTicketInput).max(30).default([]),
  }),
  /** Offenen Deploy-PR per Merge-Commit mergen; `force` = trotz roter Checks */
  z.object({
    op: z.literal('merge'),
    number: z.number().int().positive(),
    backup: z.boolean().default(false),
    force: z.boolean().default(false),
  }),
])
export type DeployAction = z.input<typeof DeployAction>

function dropDeployCache(cfg: GithubConfig) {
  dropGithubCache(`${cfg.repo}:deploy`)
  dropGithubCache(`${cfg.repo}@`)
}

async function auditDeploy(db: Db, actor: Actor, action: string, number: number, data: Record<string, unknown>, token: { source: DeployTokenSource, login: string | null }) {
  await db.insert(s.auditLog).values({ actorId: actor.id, action, entity: 'deploy', entityId: String(number), data: { ...data, token: token.source, tokenLogin: token.login } })
}

export async function deployAction(db: Db, actor: Actor, cfg: GithubConfig, d: DeployConfig, raw: DeployAction, now = new Date(), origin = '') {
  const a = DeployAction.parse(raw)
  // Immer der aktuelle Stand, nicht der aus dem Zwischenspeicher
  dropDeployCache(cfg)
  const st = await loadDeployState(db, cfg, d, now.getTime())
  const write = writeConfig(cfg, d)
  const used = { source: deployTokenSource(cfg, d), login: d.own?.token ? d.own.login : null }
  if (a.op === 'create') {
    if (st.open) throw new ServiceError(`Es ist schon ein Deploy-PR offen (#${st.open.number}).`, 409)
    if (!st.waiting) throw new ServiceError('Der Abgleich mit GitHub fehlt gerade. Bitte gleich erneut versuchen.', 503)
    if (!st.waiting.length) throw new ServiceError(`${cfg.branch} ist komplett live, es gibt nichts zu deployen.`, 400)
    if (st.migrations.length && !a.backup) throw new ServiceError(`Vor der Migration (${st.migrations.join(', ')}) bitte erst eine Datenbank-Sicherung herunterladen (oder in Plesk anlegen) und bestätigen.`, 400)
    const tickets = await checkDeployTickets(db, a.tickets, st.waiting.map(w => w.number))
    const title = a.title || deployPullTitle(st.waiting.map(w => w.number))
    const body = deployPullBody(st.branches, st.waiting, tickets)
    const pr = await ghWrite<{ number: number, html_url: string }>(write, 'POST', '/pulls', {
      title, head: cfg.branch, base: cfg.liveBranch, body, maintainer_can_modify: false,
    })
    let notes: { entryId: number, count: number } | null = null
    const forMembers = st.waiting.filter(w => w.changelog === 'open')
    if (a.notes && forMembers.length) {
      const { id } = await createChangelogDraft(db, actor, now, `Patchnotes Deploy #${pr.number}`)
      let count = 0
      for (const w of forMembers) {
        try {
          await changelogInboxAction(db, actor, { op: 'take', number: w.number, entryId: id }, now)
          count++
        }
        catch {
          // schon übernommen oder nicht mehr im Eingang
        }
      }
      notes = { entryId: id, count }
    }
    justCreated.set(cfg.repo, { number: pr.number, until: Date.now() + 120_000 })
    // Der PR steht schon: scheitert ein Ticket, bleibt der Deploy trotzdem angelegt und die Meldung nennt es
    const ticketErrors: string[] = []
    for (const t of a.tickets) {
      try {
        await linkDeployTicket(db, actor, t, pr.number, now, { cfg: write, origin })
      }
      catch (e) {
        ticketErrors.push(`${tickets.find(x => x.id === t.id)?.key ?? t.id}: ${(e as Error).message}`)
      }
    }
    await auditDeploy(db, actor, 'deploy.create', pr.number, { prs: st.waiting.map(w => w.number), migrations: st.migrations, backup: a.backup, tickets: tickets.map(t => `${t.mode}:${t.key}`) }, used)
    dropDeployCache(cfg)
    return { number: pr.number, url: pr.html_url, notes, tickets: tickets.length, ticketErrors }
  }
  const open = st.open
  if (!open || open.number !== a.number) throw new ServiceError(`Der Deploy-PR #${a.number} ist nicht mehr offen.`, 409)
  if (open.checks === 'running') throw new ServiceError('Die Checks laufen noch. Bitte warten, bis sie durch sind.', 409)
  if (open.checks === 'failed' && !a.force) throw new ServiceError(`Checks sind rot (${open.failedChecks.join(', ') || 'siehe GitHub'}). Nur mit „Trotzdem mergen“.`, 409)
  if (open.mergeable === false) throw new ServiceError('GitHub meldet einen Konflikt. Bitte auf GitHub lösen.', 409)
  if (st.migrations.length && !a.backup) throw new ServiceError(`Vor der Migration (${st.migrations.join(', ')}) bitte erst eine Datenbank-Sicherung herunterladen (oder in Plesk anlegen) und bestätigen.`, 400)
  const res = await ghWrite<{ merged?: boolean, sha?: string }>(write, 'PUT', `/pulls/${open.number}/merge`, { merge_method: 'merge', sha: open.headSha })
  await auditDeploy(db, actor, 'deploy.merge', open.number, { sha: res.sha ?? null, migrations: st.migrations, backup: a.backup, force: a.force }, used)
  dropDeployCache(cfg)
  return { merged: res.merged !== false, sha: res.sha ?? null }
}

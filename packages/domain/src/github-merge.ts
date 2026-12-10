/**
 * Entwicklerportal › 03 GitHub › PR im Detail: darf das Portal diesen PR (samt Stack darunter) mergen?
 * GitHub merged bei gestapelten PRs alles bis einschließlich des gewählten PRs auf einmal (merge-async). Darum zählen
 * die offenen PRs darunter mit: Entwurf, Konflikt oder rote Checks bei einem von ihnen betreffen den ganzen Merge.
 */
import type { ChecksState } from './deploy.ts'

export type PullState = 'open' | 'closed' | 'merged'

export interface MergeMember {
  number: number
  state: PullState
  draft: boolean
  /** null = GitHub rechnet noch */
  mergeable: boolean | null
  checks: ChecksState
  /** neuester Testvermerk „fehlerhaft“ (03 GitHub › Test) */
  broken?: boolean
}

export interface MergeInput {
  /** der gewählte PR */
  pull: MergeMember & { base: string }
  /** Entwicklungszweig (NUXT_GITHUB_BRANCH) */
  branch: string
  /** Stack, von unten nach oben; null = kein Stack */
  stack: { base: string, members: readonly MergeMember[] } | null
  /** Token mit Schreibrecht vorhanden */
  hasToken: boolean
}

export interface MergePlan {
  /** PRs, die mit dem Merge in den Entwicklungszweig gehen, von unten nach oben */
  numbers: number[]
  /** harte Gründe, warum es nicht geht */
  blockers: string[]
  /** geht, aber nur mit „Trotzdem mergen“ */
  warnings: string[]
}

const list = (ns: readonly number[]) => ns.map(n => `#${n}`).join(', ')

export function mergePlan(input: MergeInput): MergePlan {
  const { pull, branch, stack } = input
  const blockers: string[] = []
  const warnings: string[] = []
  if (pull.state === 'merged') return { numbers: [], blockers: ['Der PR ist schon gemergt.'], warnings }
  if (pull.state === 'closed') return { numbers: [], blockers: ['Der PR ist geschlossen.'], warnings }

  let members: MergeMember[] = [pull]
  if (stack) {
    const at = stack.members.findIndex(m => m.number === pull.number)
    if (at < 0) blockers.push('Der PR steht nicht mehr in seinem Stack. Bitte neu laden.')
    else members = stack.members.slice(0, at + 1).map(m => (m.number === pull.number ? pull : m))
    if (stack.base !== branch) blockers.push(`Der Stack zielt auf ${stack.base}, nicht auf ${branch}. Hier geht nur der Entwicklungszweig.`)
    const broken = members.filter(m => m.state === 'closed')
    if (broken.length) blockers.push(`Im Stack darunter ist ${list(broken.map(m => m.number))} geschlossen, ohne gemergt zu sein.`)
  }
  else if (pull.base !== branch) {
    blockers.push(`Der PR zielt auf ${pull.base}. Hier geht nur ${branch}; Deploys laufen über 02 Deploy.`)
  }
  const open = members.filter(m => m.state === 'open')
  const drafts = open.filter(m => m.draft)
  if (drafts.length) blockers.push(`${drafts.length === 1 && drafts[0]!.number === pull.number ? 'Der PR ist' : `${list(drafts.map(m => m.number))} ${drafts.length === 1 ? 'ist' : 'sind'}`} noch Entwurf. Erst auf GitHub „Ready for review“.`)
  const conflicts = open.filter(m => m.mergeable === false)
  if (conflicts.length) blockers.push(`GitHub meldet einen Konflikt bei ${list(conflicts.map(m => m.number))}. Bitte auf GitHub lösen.`)
  if (!input.hasToken) blockers.push('Ohne GitHub-Token mit Schreibrecht geht es nicht. In 02 Deploy ein eigenes Token hinterlegen.')

  const red = open.filter(m => m.checks === 'failed')
  if (red.length) warnings.push(`Checks rot bei ${list(red.map(m => m.number))}.`)
  const running = open.filter(m => m.checks === 'running')
  if (running.length) warnings.push(`Checks laufen noch bei ${list(running.map(m => m.number))}.`)
  const broken = open.filter(m => m.broken)
  if (broken.length) warnings.push(`Als fehlerhaft markiert: ${list(broken.map(m => m.number))}.`)
  if (open.some(m => m.mergeable === null)) warnings.push('GitHub prüft noch, ob es Konflikte gibt.')
  return { numbers: open.map(m => m.number), blockers, warnings }
}

/** Antwort von merge-async in Worte: pending/enqueued = läuft, merged = fertig, failed = mit Grund */
export type MergeRunState = 'pending' | 'enqueued' | 'merged' | 'failed'

export function mergeRunText(state: MergeRunState, count: number, message: string | null): string {
  const what = count > 1 ? `Die ${count} PRs` : 'Der PR'
  if (state === 'merged') return `${what} ${count > 1 ? 'sind' : 'ist'} gemergt.`
  if (state === 'enqueued') return `${what} ${count > 1 ? 'stehen' : 'steht'} in der Merge-Warteschlange von GitHub.`
  if (state === 'pending') return 'GitHub merged gerade …'
  return `GitHub hat nicht gemergt${message ? `: ${message}` : '.'}`
}

/* ---------- Testvermerke ---------- */

export type PullVerdict = 'tested' | 'broken'

export const PULL_VERDICT_LABEL: Record<PullVerdict, string> = { tested: 'Getestet', broken: 'Fehlerhaft' }

export interface PullReviewMark {
  verdict: PullVerdict
  headSha: string
}

/**
 * Was die Liste und die Schublade zum Testen zeigen: der neueste Vermerk und ob er noch für den aktuellen Stand gilt.
 * `current` = aktueller Head-Commit des PRs (unbekannt: null, dann gilt der Vermerk als aktuell).
 */
export function pullTestState(latest: PullReviewMark | null, current: string | null): { verdict: PullVerdict, outdated: boolean } | null {
  if (!latest) return null
  const outdated = !!current && latest.headSha.toLowerCase() !== current.toLowerCase()
  return { verdict: latest.verdict, outdated }
}

/** 03 GitHub: Filter nach Testvermerk. Gilt nur für Portal-PRs; Commits und andere Repos fallen bei allem außer „Alle“ raus. */
export const PULL_TEST_FILTERS = ['all', 'untested', 'tested', 'broken'] as const
export type PullTestFilter = (typeof PULL_TEST_FILTERS)[number]
export const PULL_TEST_FILTER_LABEL: Record<PullTestFilter, string> = { all: 'Alle', untested: 'Ungetestet', tested: 'Getestet', broken: 'Fehlerhaft' }

/**
 * Einordnung eines PRs für den Testfilter: ohne Vermerk oder mit Vermerk auf einem älteren Stand (seitdem neue
 * Commits) gilt er als ungetestet, sonst zählt der neueste Vermerk.
 */
export function pullTestBucket(test: { verdict: PullVerdict, outdated: boolean } | null): Exclude<PullTestFilter, 'all'> {
  if (!test || test.outdated) return 'untested'
  return test.verdict
}

export interface PullBugDraftInput {
  number: number
  title: string
  url: string
  sha: string
  comment: string
}

/** BUG-Ticket aus einem Vermerk „fehlerhaft“: Titel mit PR-Nummer, Beschreibung = Kommentar + Rückweg zum PR */
export function pullBugDraft(p: PullBugDraftInput): { title: string, body: string } {
  const head = `PR #${p.number}: `
  const room = 150 - head.length
  const title = head + (p.title.length > room ? `${p.title.slice(0, room - 1)}…` : p.title)
  const body = [
    p.comment.trim() || 'Beim Test als fehlerhaft markiert (ohne Kommentar).',
    '',
    `Gefunden beim Test von PR #${p.number} (Stand ${p.sha.slice(0, 7)}): ${p.url}`,
    `→ PR im Entwicklerportal: /entwickler/github?pr=${p.number}`,
  ].join('\n')
  return { title, body: body.slice(0, 5000) }
}

/*
 * Entwicklerportal › 02 Deploy: Regeln ohne Netzwerk und Datenbank. Der Weg ins Live-Portal hat fünf Schritte:
 * Entwicklungszweig (main) → Deploy-PR main → netcup → Workflow baut das Paket in deploy-netcup → Plesk holt das Paket →
 * Portal startet neu. Das Portal kennt seinen eigenen Stand (Commit aus der Datei VERSION des Pakets, beim Start
 * gelesen) und vergleicht ihn mit dem Kopf des ausgerollten Zweigs. Liegt das Paket bereit, das Portal läuft aber nach
 * DEPLOY_STUCK_MIN Minuten noch mit dem alten Stand, hat Plesk vermutlich den Webhook verpasst.
 */
import { toBerlin } from './time.ts'

/** Ab so vielen Minuten nach dem fertigen Paket gilt „Plesk hat nicht geholt“ */
export const DEPLOY_STUCK_MIN = 15
/** So viele Deploys zeigt der Verlauf */
export const DEPLOY_HISTORY = 6

export type DeployStepState = 'ok' | 'run' | 'err' | 'idle'
export const DEPLOY_STEP_KEYS = ['main', 'pr', 'build', 'pull', 'start'] as const
export type DeployStepKey = (typeof DEPLOY_STEP_KEYS)[number]

/**
 * clean = alles live · waiting = PRs warten, kein Deploy-PR offen · pr = Deploy-PR offen · building = Workflow baut
 * (oder startet gleich) · failed = Workflow fehlgeschlagen · pulling = Paket liegt bereit, Plesk holt · stuck = Plesk
 * hat nach DEPLOY_STUCK_MIN Minuten nicht geholt · unknown = das Portal kennt seinen eigenen Stand nicht (ohne VERSION)
 */
export type DeployScene = 'clean' | 'waiting' | 'pr' | 'building' | 'failed' | 'pulling' | 'stuck' | 'unknown'
export const DEPLOY_IN_FLIGHT: readonly DeployScene[] = ['building', 'failed', 'pulling', 'stuck']

export type ChecksState = 'none' | 'running' | 'ok' | 'failed'

export interface DeployBranches {
  /** Entwicklungszweig, z. B. main */
  branch: string
  /** ausgerollter Zweig, z. B. netcup */
  liveBranch: string
  /** Zweig mit dem fertigen Paket, den Plesk holt, z. B. deploy-netcup */
  packageBranch: string
}

export function deployStepLabels(b: DeployBranches): Record<DeployStepKey, string> {
  return {
    main: b.branch,
    pr: `Deploy-PR ${b.branch} → ${b.liveBranch}`,
    build: `Workflow baut ${b.packageBranch}`,
    pull: `Plesk holt ${b.packageBranch}`,
    start: 'Portal neu gestartet',
  }
}

/** Gleicher Commit? Kurze SHAs (mind. 7 Zeichen) gelten, wenn sie der Anfang der langen sind. */
export function sameSha(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b || a.length < 7 || b.length < 7) return false
  const x = a.toLowerCase()
  const y = b.toLowerCase()
  return x.startsWith(y) || y.startsWith(x)
}

/** Inhalt der Datei VERSION im Paket: „<commit> <ISO-Zeit>“ */
export function parseBuildVersion(value: string | null | undefined): { commit: string | null, builtAt: string | null } {
  const [sha = '', at = ''] = (value ?? '').trim().split(/\s+/)
  const time = at ? Date.parse(at) : Number.NaN
  return {
    commit: /^[0-9a-f]{7,40}$/i.test(sha) ? sha.toLowerCase() : null,
    builtAt: Number.isNaN(time) ? null : new Date(time).toISOString(),
  }
}

/**
 * Quell-Commit aus der Nachricht des Paket-Commits: „Paket aus 1a2b3c4 (<VERSION>)“. VERSION trägt seit 02 Deploy die
 * volle SHA, ältere Pakete nur die kurze.
 */
export function packageSource(message: string | null | undefined): string | null {
  const msg = (message ?? '').slice(0, 500)
  const full = /\(([0-9a-f]{40})\s/i.exec(msg)
  if (full?.[1]) return full[1].toLowerCase()
  const short = /Paket aus ([0-9a-f]{7,40})\b/i.exec(msg)
  return short?.[1] ? short[1].toLowerCase() : null
}

const FAILED = new Set(['failure', 'timed_out', 'cancelled', 'action_required', 'startup_failure', 'stale'])

/** Checks eines Commits (je Name der neueste Lauf): rot geht vor „läuft“, ohne Checks = none */
export function checksState(runs: readonly { status: string, conclusion: string | null }[]): ChecksState {
  if (!runs.length) return 'none'
  if (runs.some(r => r.status === 'completed' && FAILED.has(r.conclusion ?? ''))) return 'failed'
  if (runs.some(r => r.status !== 'completed')) return 'running'
  return 'ok'
}

export interface DeployFacts {
  /** Commit, mit dem das Portal läuft; null = unbekannt */
  running: string | null
  /** Kopf des ausgerollten Zweigs */
  liveHead: string
  /** Quell-Commit des Pakets im Paket-Zweig */
  packageSource: string | null
  /** Zeitpunkt des Paket-Commits */
  packageAt: string | null
  /** Workflow-Lauf für den Kopf des ausgerollten Zweigs */
  run: { status: string, conclusion: string | null } | null
  /** Deploy-PR offen */
  open: boolean
  /** gemergte PRs, die noch nicht ausgerollt sind; null = unbekannt */
  waiting: number | null
}

export function deployScene(f: DeployFacts, now: Date): DeployScene {
  if (!f.running) return 'unknown'
  if (!sameSha(f.running, f.liveHead)) {
    if (!f.run || f.run.status !== 'completed') return 'building'
    if (f.run.conclusion !== 'success') return 'failed'
    if (!sameSha(f.packageSource, f.liveHead)) return 'building'
    const age = f.packageAt ? now.getTime() - Date.parse(f.packageAt) : 0
    return age >= DEPLOY_STUCK_MIN * 60_000 ? 'stuck' : 'pulling'
  }
  if (f.open) return 'pr'
  return f.waiting ? 'waiting' : 'clean'
}

/* ---------- Texte ---------- */

const pad = (n: number) => String(n).padStart(2, '0')

/** Uhrzeit in Berlin, an einem anderen Tag mit Datum: „19:33“ bzw. „06.12. 19:33“ */
export function deployWhen(iso: string | null | undefined, now: Date): string {
  if (!iso) return '–'
  const t = toBerlin(new Date(iso))
  const n = toBerlin(now)
  const time = `${pad(t.hour)}:${pad(t.minute)}`
  return t.year === n.year && t.month === n.month && t.day === n.day ? time : `${pad(t.day)}.${pad(t.month)}. ${time}`
}

/** Dauer kurz: „42 s“, „2:38 min“, „1 h 05 min“, „2 T 3 h“ */
export function deployDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) return '–'
  const s = Math.round(ms / 1000)
  if (s < 60) return ms < 1000 ? `${(ms / 1000).toFixed(1).replace('.', ',')} s` : `${s} s`
  const min = Math.floor(s / 60)
  if (min < 60) return `${min}:${pad(s % 60)} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} h ${pad(min % 60)} min`
  return `${Math.floor(h / 24)} T ${h % 24} h`
}

export interface DeployStepData {
  /** Deploy-PR, mit dem das Portal läuft */
  liveNumber: number | null
  waiting: number | null
  open: { number: number, checks: ChecksState, mergeable: boolean | null } | null
  /** zuletzt gemergter Deploy-PR */
  lastDeploy: { number: number, mergedAt: string } | null
  run: { status: string, conclusion: string | null, startedAt: string | null, updatedAt: string | null } | null
  packageAt: string | null
  /** Start des laufenden Portals */
  startedAt: string | null
  /** Dauer der Migrationen beim Start; null = unbekannt */
  migrateMs: number | null
}

export interface DeployStep {
  key: DeployStepKey
  label: string
  state: DeployStepState
  text: string
}

/** Die fünf Schritte mit Zustand und Kurztext; in Arbeit (building … stuck) beschreiben sie den laufenden Deploy */
export function deploySteps(scene: DeployScene, d: DeployStepData, b: DeployBranches, now: Date): DeployStep[] {
  const labels = deployStepLabels(b)
  const when = (iso: string | null | undefined) => deployWhen(iso, now)
  const live = d.liveNumber ? `#${d.liveNumber}` : 'der alte Stand'
  const inFlight = DEPLOY_IN_FLIGHT.includes(scene)
  const step = (key: DeployStepKey, state: DeployStepState, text: string): DeployStep => ({ key, label: labels[key], state, text })

  const main = d.waiting === null
    ? step('main', 'idle', 'Abgleich mit GitHub fehlt')
    : d.waiting
      ? step('main', 'ok', `${d.waiting} ${d.waiting === 1 ? 'PR' : 'PRs'} seit ${d.liveNumber ? `#${d.liveNumber}` : 'dem letzten Deploy'}`)
      : step('main', 'ok', `nichts Neues${d.liveNumber ? ` seit #${d.liveNumber}` : ''}`)

  let pr: DeployStep
  if (inFlight && d.lastDeploy) pr = step('pr', 'ok', `#${d.lastDeploy.number} gemergt ${when(d.lastDeploy.mergedAt)}`)
  else if (d.open) {
    const o = d.open
    if (o.checks === 'running') pr = step('pr', 'run', `#${o.number} offen · Checks laufen`)
    else if (o.checks === 'failed') pr = step('pr', 'err', `#${o.number} offen · Checks rot`)
    else if (o.mergeable === false) pr = step('pr', 'err', `#${o.number} offen · Konflikt`)
    else pr = step('pr', 'ok', `#${o.number} offen · ${o.checks === 'ok' ? 'Checks grün' : 'ohne Checks'}`)
  }
  else if (d.waiting) pr = step('pr', 'idle', 'noch keiner offen')
  else pr = step('pr', d.lastDeploy ? 'ok' : 'idle', d.lastDeploy ? `#${d.lastDeploy.number} gemergt ${when(d.lastDeploy.mergedAt)}` : '–')

  const r = d.run
  const built = r && r.status === 'completed' && r.conclusion === 'success'
  const buildTook = r?.startedAt && r.updatedAt ? deployDuration(Date.parse(r.updatedAt) - Date.parse(r.startedAt)) : null
  let build: DeployStep
  if (inFlight) {
    if (!r) build = step('build', 'run', 'wartet auf den Workflow')
    else if (r.status !== 'completed') build = step('build', 'run', r.startedAt ? `baut seit ${when(r.startedAt)}` : 'in der Warteschlange')
    else if (!built) build = step('build', 'err', 'Workflow fehlgeschlagen')
    else build = step('build', 'ok', `gebaut ${when(r.updatedAt)}${buildTook ? ` · ${buildTook}` : ''}`)
  }
  else if (scene === 'waiting' || scene === 'pr') build = step('build', 'idle', 'nach dem Mergen')
  else build = built ? step('build', 'ok', `gebaut ${when(r!.updatedAt)}${buildTook ? ` · ${buildTook}` : ''}`) : step('build', 'idle', '–')

  let pull: DeployStep
  if (scene === 'pulling') pull = step('pull', 'run', `Paket bereit ${when(d.packageAt)} · wartet auf Plesk`)
  else if (scene === 'stuck') {
    const min = d.packageAt ? Math.floor((now.getTime() - Date.parse(d.packageAt)) / 60_000) : DEPLOY_STUCK_MIN
    pull = step('pull', 'err', `seit ${min} min nicht geholt`)
  }
  else if (scene === 'clean') pull = step('pull', 'ok', `geholt ${when(d.startedAt)}`)
  else if (scene === 'unknown') pull = step('pull', 'idle', 'Stand des Portals unbekannt')
  else pull = step('pull', 'idle', 'per Webhook')

  const took = d.migrateMs !== null ? ` · Migrationen ${deployDuration(d.migrateMs)}` : ''
  let start: DeployStep
  if (scene === 'clean') start = step('start', 'ok', `läuft seit ${when(d.startedAt)}${took}`)
  else if (scene === 'waiting' || scene === 'pr') start = step('start', 'ok', `${live} läuft seit ${when(d.startedAt)}`)
  else if (scene === 'unknown') start = step('start', 'idle', 'ohne Versionsangabe gestartet')
  else start = step('start', 'idle', `läuft noch ${live}`)

  return [main, pr, build, pull, start]
}

/* ---------- Inhalt der Deploys ---------- */

/**
 * PRs je Deploy-PR: Der Deploy-PR hat den Entwicklungszweig als Kopf, enthält also alles, was bis zu seinem Merge dort
 * gemergt war, aber nach dem vorigen Deploy. `deploys` neueste zuerst; `complete` = die Liste reicht bis zum ersten
 * Deploy (sonst bleibt der älteste ohne Angabe, weil seine Untergrenze fehlt).
 */
export function deployContents(
  deploys: readonly { number: number, mergedAt: string }[],
  pulls: readonly { number: number, mergedAt: string }[],
  complete: boolean,
): Map<number, number[]> {
  const out = new Map<number, number[]>()
  deploys.forEach((d, i) => {
    const prev = deploys[i + 1]
    if (!prev && !complete) return
    const from = prev ? prev.mergedAt : ''
    const prs = pulls.filter(p => p.mergedAt > from && p.mergedAt <= d.mergedAt)
      .sort((a, b) => b.mergedAt.localeCompare(a.mergedAt)).map(p => p.number)
    out.set(d.number, prs)
  })
  return out
}

/** Titel des Deploy-PRs: „Deploy: #161, #160, #159“, bei vielen gekürzt */
/**
 * Deploys, die schon in den ausgerollten Zweig gemergt sind, aber noch nicht laufen (neueste zuerst): alles im
 * Verlauf vor dem laufenden Deploy. Kennt der Verlauf den laufenden Deploy nicht, zählt beim laufenden Deploy-Vorgang
 * nur der neueste.
 */
export function deploysInFlight<T extends { current: boolean }>(history: readonly T[], scene: DeployScene): T[] {
  const live = history.findIndex(h => h.current)
  if (live >= 0) return history.slice(0, live)
  return DEPLOY_IN_FLIGHT.includes(scene) ? history.slice(0, 1) : []
}

export function deployPullTitle(numbers: readonly number[]): string {
  if (!numbers.length) return 'Deploy'
  if (numbers.length <= 6) return `Deploy: ${numbers.map(n => `#${n}`).join(', ')}`
  return `Deploy: ${numbers.slice(0, 5).map(n => `#${n}`).join(', ')} … (${numbers.length} PRs)`
}

/** Beschreibung des Deploy-PRs: je PR eine Zeile, Migrationen am Ende */
/** Ticket beim Deploy: „Schließt“ = Umgesetzt, sobald die gewählten PRs live sind; „Bearbeitet“ = In Arbeit, bleibt offen */
export const DEPLOY_TICKET_MODES = ['close', 'work'] as const
export type DeployTicketMode = (typeof DEPLOY_TICKET_MODES)[number]

export function deployPullBody(
  b: DeployBranches,
  pulls: readonly { number: number, title: string, migrations: readonly string[] }[],
  /** Tickets aus dem Ticket-Board, nur mit Nummer (das Repo ist öffentlich, Titel stammen von Mitgliedern) */
  tickets: readonly { key: string, mode: DeployTicketMode }[] = [],
): string {
  const lines = [`${b.branch} → ${b.liveBranch}`, '']
  for (const p of pulls) lines.push(`- #${p.number} ${p.title}${p.migrations.length ? ` (Migration ${p.migrations.join(', ')})` : ''}`)
  const migs = [...new Set(pulls.flatMap(p => p.migrations))].sort()
  lines.push('', migs.length ? `Migrationen: ${migs.join(', ')}` : 'Keine Migrationen.')
  const closes = tickets.filter(t => t.mode === 'close').map(t => t.key)
  const works = tickets.filter(t => t.mode === 'work').map(t => t.key)
  if (closes.length || works.length) {
    lines.push('', `Tickets: ${[closes.length ? `schließt ${closes.join(', ')}` : '', works.length ? `bearbeitet ${works.join(', ')}` : ''].filter(Boolean).join(' · ')}`)
  }
  lines.push('', '_Angelegt im Entwicklerportal › 02 Deploy (Merge nur per Merge-Commit)._')
  return lines.join('\n')
}

/* ---------- Tickets im Deploy erkennen ---------- */

/**
 * Ticketnummern in einem Text (PR-Titel oder -Beschreibung): „WUN-12“, „bug-7“, „FED-3“. Nur mit Bindestrich, damit
 * „Bug 7“ im Fließtext nicht als Verweis zählt. Ergebnis in Großbuchstaben, ohne Doppelte, in der Reihenfolge im Text.
 */
export function findTicketRefs(text: string | null | undefined): string[] {
  const out: string[] = []
  for (const m of String(text ?? '').matchAll(/\b(WUN|BUG|FED)-(\d{1,6})\b/gi)) {
    const key = `${m[1]!.toUpperCase()}-${Number(m[2])}`
    if (!out.includes(key)) out.push(key)
  }
  return out
}

/**
 * Welche Tickets nennen die PRs eines Deploys ausdrücklich? Je Ticket die PRs, in deren Titel oder Beschreibung die
 * Nummer steht (auch die frühere Nummer nach einem Wechsel der Art). `refs` = Ergebnis von findTicketRefs je PR.
 */
export function ticketsReferenced<T extends { id: number, key: string, formerKey?: string | null }>(
  pulls: readonly { number: number, refs: readonly string[] }[],
  tickets: readonly T[],
): Map<number, number[]> {
  const out = new Map<number, number[]>()
  for (const p of pulls) {
    for (const ref of p.refs) {
      const t = tickets.find(x => x.key === ref || x.formerKey === ref)
      if (!t) continue
      const list = out.get(t.id) ?? []
      if (!list.includes(p.number)) out.set(t.id, [...list, p.number].sort((a, b) => a - b))
    }
  }
  return out
}

/** Füllwörter, die nichts über den Inhalt sagen (deutsch und die üblichen englischen aus PR-Titeln) */
const STOPWORDS = new Set([
  'aber', 'alle', 'allem', 'allen', 'aller', 'alles', 'also', 'auch', 'beim', 'bitte', 'damit', 'dann', 'dass', 'dein', 'deine', 'dem',
  'denn', 'dies', 'diese', 'diesem', 'diesen', 'dieser', 'dieses', 'doch', 'durch', 'eine', 'einem', 'einen', 'einer', 'eines', 'etwas',
  'fuer', 'für', 'gibt', 'haben', 'hatte', 'hier', 'ihre', 'immer', 'jetzt', 'kann', 'keine', 'kein', 'mehr', 'muss', 'nach', 'nicht',
  'noch', 'oder', 'ohne', 'schon', 'sein', 'seine', 'sich', 'sind', 'soll', 'sollte', 'sowie', 'über', 'ueber', 'unter', 'viel', 'wenn',
  'werden', 'wird', 'wieder', 'will', 'weil', 'wurde', 'wäre', 'zwischen', 'neue', 'neuer', 'neues', 'neuen', 'geht', 'gehen', 'statt',
  'with', 'from', 'into', 'this', 'that', 'when', 'update', 'updates', 'refactor', 'chore', 'feat', 'merge', 'pull', 'request', 'branch',
])
const ENDINGS = ['ern', 'en', 'er', 'es', 'e', 'n', 's']

/** Einfacher Wortstamm: Endungen abschneiden, solange vier Buchstaben bleiben („Slotlisten“ = „Slotliste“) */
function stem(word: string): string {
  let w = word
  for (let changed = true; changed;) {
    changed = false
    for (const e of ENDINGS) {
      if (w.endsWith(e) && w.length - e.length >= 4) {
        w = w.slice(0, -e.length)
        changed = true
        break
      }
    }
  }
  return w
}

/** Inhaltswörter eines Titels: klein, ohne Satzzeichen, Ticket- und PR-Nummern, Füllwörter und Wörter unter vier Zeichen */
export function titleWords(text: string): string[] {
  const clean = text.normalize('NFC').toLowerCase().replace(/\b(wun|bug|fed)-\d+\b/g, ' ').replace(/[^\p{L}\d]+/gu, ' ')
  const words = clean.split(' ').filter(w => w.length >= 4 && !/^\d+$/.test(w) && !STOPWORDS.has(w))
  return [...new Set(words.map(stem))]
}

export interface TicketSuggestion {
  id: number
  /** PRs, deren Titel passt */
  pulls: number[]
  /** gemeinsame Wörter (Stämme) mit dem besten PR */
  words: string[]
}

/** So viele Vorschläge höchstens */
export const TICKET_SUGGEST_MAX = 5

/**
 * Vorschläge (nie automatisch verknüpft): Tickets, deren Titel zu einem PR-Titel passt. Passt = mindestens zwei
 * gemeinsame Inhaltswörter oder mindestens 60 % der Wörter des Ticket-Titels. Beste zuerst, höchstens fünf.
 */
export function suggestTickets(
  pulls: readonly { number: number, title: string }[],
  tickets: readonly { id: number, title: string }[],
): TicketSuggestion[] {
  const prWords = pulls.map(p => ({ number: p.number, words: new Set(titleWords(p.title)) }))
  const hits: (TicketSuggestion & { score: number, ratio: number })[] = []
  for (const t of tickets) {
    const tw = titleWords(t.title)
    if (!tw.length) continue
    let best: { words: string[], ratio: number } | null = null
    const matched: number[] = []
    for (const p of prWords) {
      const shared = tw.filter(w => p.words.has(w))
      const ratio = shared.length / tw.length
      if (shared.length >= 2 || (shared.length >= 1 && ratio >= 0.6)) {
        matched.push(p.number)
        if (!best || shared.length > best.words.length || (shared.length === best.words.length && ratio > best.ratio)) best = { words: shared, ratio }
      }
    }
    if (best) hits.push({ id: t.id, pulls: matched.sort((a, b) => a - b), words: best.words, score: best.words.length, ratio: best.ratio })
  }
  return hits.sort((a, b) => b.score - a.score || b.ratio - a.ratio || a.id - b.id).slice(0, TICKET_SUGGEST_MAX)
    .map(({ id, pulls, words }) => ({ id, pulls, words }))
}

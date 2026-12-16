/**
 * Entwicklerportal › 05 Fehlerprotokoll: das Portal sammelt seine eigenen Fehler (Server: unbehandelte Fehler und
 * 500er, Browser: Abstürze), ohne fremden Dienst. Gleiche Ursache = eine Gruppe: Schlüssel aus der bereinigten Meldung
 * und der obersten eigenen Code-Zeile (Datei + Funktion). 400er (Eingabe, 401/403/404) sind keine Fehler.
 * Datenschutz: keine IP, kein Inhalt der Anfrage, von der Seite nur der Pfad, vom Browser nur Name + Version + System.
 * Reine Regeln ohne Datenbank: Bereinigen, Stacktrace lesen, Stände, Stundenbalken, Ticket-Entwurf.
 */

export const ERROR_SOURCES = ['server', 'browser'] as const
export type ErrorSource = (typeof ERROR_SOURCES)[number]
export const ERROR_SOURCE_LABEL: Record<ErrorSource, string> = { server: 'Server', browser: 'Browser' }

/**
 * open = offen · expected = nach einem Deploy erwartet (alter Tab lädt eine Datei, die es nicht mehr gibt; zählt nicht
 * mit, schließt sich nach 2 h ohne neues Vorkommen) · ticket = BUG-Ticket angelegt · ignored · fixed = behoben
 */
export const ERROR_STATES = ['open', 'expected', 'ticket', 'ignored', 'fixed'] as const
export type ErrorState = (typeof ERROR_STATES)[number]
export const ERROR_STATE_LABEL: Record<ErrorState, string> = {
  open: 'Offen', expected: 'Nach Deploy erwartet', ticket: 'Ticket', ignored: 'Ignoriert', fixed: 'Behoben',
}

export const ERROR_LIMITS = {
  /** Meldung (erste Zeile) höchstens so lang */
  messageChars: 300,
  /** gespeicherter Stacktrace (letztes Vorkommen) */
  stackChars: 8000,
  stackFrames: 40,
  /** Größe einer Meldung aus dem Browser (Bytes) */
  bodyBytes: 16 * 1024,
  /** Einzelne Vorkommen so lange, Gruppen bleiben */
  keepDays: 30,
  /** „Nach Deploy erwartet“ schließt sich nach so langer Ruhe */
  expectedCloseMs: 2 * 3600_000,
  /** Ladefehler so lange nach dem Start eines neuen Stands gelten als erwartet */
  expectedWindowMs: 6 * 3600_000,
  /** Stundenbalken */
  sparkHours: 24,
  /** Browser: je Sitzung höchstens so viele Meldungen je Minute, ohne Anmeldung je Adresse (nur im Speicher) */
  perMinuteMember: 10,
  perMinuteAnonymous: 3,
  /** ohne Anmeldung insgesamt je Minute (gegen Fluten aus vielen Adressen) */
  perMinuteAnonymousTotal: 60,
  /** gleiche Meldung derselben Quelle so lange nur einmal */
  dedupeMs: 10_000,
  /** je Gruppe höchstens so viele gespeicherte Vorkommen je Minute; darüber zählt nur der Zähler */
  eventsPerGroupMinute: 30,
} as const

/** Diese Stände zählen in den Zahlen oben (24 h, Personen) nicht mit */
export const ERROR_UNCOUNTED: readonly ErrorState[] = ['expected', 'ignored']
export const countsAsError = (s: ErrorState) => !ERROR_UNCOUNTED.includes(s)

/* ---------- Meldung bereinigen ---------- */

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi
/** Begrenzte Wiederholungen und Start nur an einer Wortgrenze, damit lange Zeichenketten nicht quadratisch laufen (CodeQL) */
const EMAIL = /(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,8}/g
/** Eine Zeile höchstens so lang, bevor Regeln darüber laufen (Meldung und Stacktrace kommen aus dem Browser) */
const LINE_CHARS = 1000

/** Abfragen in Adressen weglassen: in jedem Wort alles ab dem ersten ? oder # nach dem ersten / */
function stripQueries(text: string): string {
  return text.replace(/[^\s'"]+/g, (tok) => {
    const slash = tok.indexOf('/')
    if (slash < 0) return tok
    const q = tok.slice(slash).search(/[?#]/)
    return q < 0 ? tok : tok.slice(0, slash + q)
  })
}
/** Wörter aus Buchstaben UND Ziffern ab 8 Zeichen (Hashes, Chunk-Namen, Token) */
const MIXED_TOKEN = /\b(?=[\w-]*\d)(?=[\w-]*[a-z])[\w-]{8,}\b/gi
const NUMBER = /\b0x[0-9a-f]+\b|\b\d+(?:[.,]\d+)*\b/gi
/** Inhalt in Anführungszeichen: Bezeichner (Eigenschaft, Variable) bleiben, Werte werden zu … */
const QUOTED = /(['"`„“‚‘])([^'"`„“‚‘\n]{0,200})(['"`“”‘’])/g
const IDENT = /^[A-Za-z_$][\w$.]{0,39}$/

/** Erste Zeile der Meldung, ohne personenbezogene Angaben (E-Mail, Abfrage-Werte in Adressen) */
export function cleanMessage(message: string): string {
  const first = (String(message ?? '').split('\n').map(l => l.trim()).find(Boolean) ?? '').slice(0, LINE_CHARS)
  const clean = stripQueries(first.replace(EMAIL, '<E-Mail>')).replace(/\s+/g, ' ').trim()
  return clean.length > ERROR_LIMITS.messageChars ? `${clean.slice(0, ERROR_LIMITS.messageChars - 1)}…` : clean || 'Unbekannter Fehler'
}

/**
 * Meldung für den Gruppenschlüssel: Zahlen, IDs, UUIDs, Hashes und Werte in Anführungszeichen fallen weg, damit
 * „Mission 412 nicht gefunden“ und „Mission 7 nicht gefunden“ eine Gruppe sind. Bezeichner in Anführungszeichen
 * („reading 'target'“) bleiben, sie unterscheiden Ursachen.
 */
export function normalizeMessage(message: string): string {
  return cleanMessage(message)
    .replace(QUOTED, (_m, a: string, inner: string, b: string) => `${a}${IDENT.test(inner) ? inner : '…'}${b}`)
    .replace(UUID, '<id>')
    .replace(MIXED_TOKEN, '<id>')
    .replace(NUMBER, 'N')
    .replace(/\s+/g, ' ')
    .trim()
}

/* ---------- Stacktrace ---------- */

export interface StackFrame {
  fn: string | null
  /** Pfad ab Projektwurzel (eigener Code) bzw. ab node_modules */
  file: string
  line: number | null
  col: number | null
  /** eigener Code (app/, server/, packages/ …), nicht Bibliothek, Laufzeit oder gebündelter Browser-Chunk */
  own: boolean
}

const DIGITS = /^\d+$/
const OWN_DIRS = new Set(['app', 'server', 'shared', 'layers'])

/** „datei:12:3“ → Datei, Zeile, Spalte (Zahlen am Ende abschneiden, ohne Regex über die ganze Zeile) */
function splitLocation(loc: string): { file: string, line: number | null, col: number | null } {
  const nums: number[] = []
  let file = loc
  while (nums.length < 2) {
    const i = file.lastIndexOf(':')
    if (i <= 0 || !DIGITS.test(file.slice(i + 1))) break
    nums.unshift(Number(file.slice(i + 1)))
    file = file.slice(0, i)
  }
  return { file, line: nums[0] ?? null, col: nums[1] ?? null }
}

/** Datei eines Frames: Pfad ab Projekt bzw. node_modules, und ob es eigener Code ist */
export function frameFile(raw: string): { file: string, own: boolean } {
  let f = raw.trim().replace(/^file:\/\//, '').replace(/^async\s+/, '')
  // Adresse → nur der Pfad, ohne Abfrage
  const url = /^[a-z][\w+.-]*:\/\/[^/]+(\/[^?#]*)/i.exec(f)
  if (url) f = url[1]!
  const q = f.search(/[?#]/)
  if (q >= 0) f = f.slice(0, q)
  f = f.replace(/\\/g, '/')
  if (!f || f === '<anonymous>' || f === 'native' || /^(?:node|internal|bun|deno):/.test(f) || f.startsWith('internal/') || !f.includes('/')) {
    return { file: f || '<anonymous>', own: false }
  }
  const nm = f.lastIndexOf('node_modules/')
  if (nm >= 0) return { file: f.slice(nm), own: false }
  const nuxt = f.indexOf('/_nuxt/')
  if (nuxt >= 0) {
    const rest = f.slice(nuxt + '/_nuxt/'.length)
    // Gebündelter Chunk (Name ändert sich mit jedem Build) → nicht zuordenbar
    if (!rest.includes('/')) return { file: `_nuxt/${rest}`, own: false }
    f = `/${rest.replace(/^@fs\//, '')}`
  }
  const web = f.lastIndexOf('/apps/web/')
  if (web >= 0) return { file: f.slice(web + '/apps/web/'.length), own: true }
  const out = f.lastIndexOf('.output/server/')
  if (out >= 0) return { file: f.slice(out + '.output/server/'.length), own: true }
  const pkg = f.lastIndexOf('/packages/')
  if (pkg >= 0) return { file: f.slice(pkg + 1), own: true }
  const parts = f.split('/')
  const k = parts.findIndex((seg, i) => OWN_DIRS.has(seg) && parts.slice(i + 1).join('/') !== '')
  if (k >= 0) return { file: parts.slice(k).join('/'), own: true }
  return { file: f.replace(/^\/+/, ''), own: false }
}

/** Eine Zeile des Stacktraces (V8: „at fn (datei:1:2)“, Firefox/Safari: „fn@datei:1:2“) */
export function parseFrame(line: string): StackFrame | null {
  const t = line.slice(0, LINE_CHARS).trim()
  let fnRaw: string
  let loc: string
  if (/^at\s/.test(t)) {
    const rest = t.slice(2).trim()
    const open = rest.lastIndexOf(' (')
    if (open > 0 && rest.endsWith(')')) {
      fnRaw = rest.slice(0, open)
      loc = rest.slice(open + 2, -1)
    }
    else {
      fnRaw = ''
      loc = rest.endsWith(')') ? rest.slice(0, -1) : rest
    }
  }
  else {
    const at = t.indexOf('@')
    if (at < 0) return null
    fnRaw = t.slice(0, at)
    if (/\s/.test(fnRaw)) return null
    loc = t.slice(at + 1)
  }
  loc = loc.trim()
  if (!loc) return null
  const fn = fnRaw.replace(/^async\s+/, '').trim() || null
  const where = splitLocation(loc)
  const { file, own } = frameFile(where.file)
  return { fn, file, line: where.line, col: where.col, own }
}

export function stackFrames(stack: string | null | undefined): StackFrame[] {
  return String(stack ?? '').split('\n').map(parseFrame).filter((f): f is StackFrame => !!f)
}

/** Oberste eigene Code-Zeile, z. B. „server/lib/aar-questions.ts:184“ */
export function topOwnFrame(stack: string | null | undefined): StackFrame | null {
  return stackFrames(stack).find(f => f.own) ?? null
}

export const frameLabel = (f: StackFrame | null) => (f ? `${f.file}${f.line ? `:${f.line}` : ''}` : null)

/** Stacktrace kürzen (Zeilen und Zeichen) für die Gruppe */
export function truncateStack(stack: string | null | undefined): string {
  const lines = String(stack ?? '').split('\n').slice(0, ERROR_LIMITS.stackFrames + 3)
  const text = lines.join('\n')
  return text.length > ERROR_LIMITS.stackChars ? `${text.slice(0, ERROR_LIMITS.stackChars)}\n…` : text
}

/** Zeilen für die Anzeige: Meldung, eigene Frames hell, Bibliotheken grau; Abfragen in Adressen fallen weg */
export function stackView(stack: string | null | undefined): { text: string, kind: 'err' | 'app' | 'dim' }[] {
  const lines = String(stack ?? '').split('\n').filter(l => l.trim())
  let inFrames = false
  return lines.map((raw) => {
    const text = stripQueries(raw.slice(0, LINE_CHARS)).replace(EMAIL, '<E-Mail>')
    const f = parseFrame(raw)
    if (f) {
      inFrames = true
      return { text, kind: f.own ? 'app' : 'dim' }
    }
    return { text, kind: inFrames ? 'dim' : 'err' }
  })
}

/** Funktionsname taugt als Teil des Schlüssels (nicht anonym, nicht verkürzt) */
const stableFn = (fn: string | null) => !!fn && fn.length >= 3 && !/anonymous/.test(fn)

/**
 * Text des Gruppenschlüssels (der Server bildet daraus einen Hash): Quelle, bereinigte Meldung, oberste eigene Zeile.
 * Von der Zeile zählt Datei + Funktion statt der Zeilennummer, damit eine Gruppe über Deploys hinweg dieselbe bleibt,
 * auch wenn sich darüber Code ändert. Ohne Funktionsnamen zählt die Zeilennummer.
 */
export function errorGroupKey(i: { source: ErrorSource, message: string, stack?: string | null }): string {
  const f = topOwnFrame(i.stack)
  const where = f ? `${f.file}#${stableFn(f.fn) ? f.fn : f.line ?? ''}` : '-'
  return `${i.source}\n${normalizeMessage(i.message)}\n${where}`
}

/* ---------- Herkunft ---------- */

/** Pfad einer Anfrage als Muster: Zahlen, UUIDs und lange Kennungen werden zu :id */
export function routePattern(path: string): string {
  const p = (String(path ?? '').split(/[?#]/)[0] ?? '').replace(/\/{2,}/g, '/') || '/'
  return p.split('/').map(seg => (/^\d+$/.test(seg) || /^[0-9a-f-]{32,36}$/i.test(seg) || (seg.length >= 16 && /\d/.test(seg) && /^[\w-]+$/.test(seg)) ? ':id' : seg)).join('/').slice(0, 200)
}

/** Seite: nur der Pfad (ohne Abfrage und Anker, die persönliche Angaben enthalten können); fremde Adressen → null */
export function cleanPagePath(value: string | null | undefined, host?: string | null): string | null {
  const v = String(value ?? '').trim()
  if (!v) return null
  let path = v
  const abs = /^https?:\/\/([^/?#]+)([^?#]*)/i.exec(v)
  if (abs) {
    if (host && abs[1]!.toLowerCase() !== host.toLowerCase()) return null
    path = abs[2] || '/'
  }
  if (!path.startsWith('/') || path.startsWith('//')) return null
  path = path.split(/[?#]/)[0]!
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001F\s]/.test(path)) return null
  return path.slice(0, 255)
}

/** Ort der Gruppe: „POST /api/missions/:id/aar → 500“ bzw. „Browser · /portal/missionen/:id“ */
export function errorWhere(i: { source: ErrorSource, method?: string | null, route?: string | null, status?: number | null, page?: string | null }): string {
  if (i.source === 'server') {
    if (!i.route) return 'Server · ohne Anfrage'
    return `${(i.method ?? 'GET').toUpperCase()} ${routePattern(i.route)}${i.status ? ` → ${i.status}` : ''}`
  }
  return `Browser · ${i.page ? routePattern(i.page) : 'unbekannte Seite'}`
}

/** Browser auf Name + Hauptversion + System verkürzt, z. B. „Firefox 146 · Windows“ */
export function uaBrief(ua: string | null | undefined): string | null {
  const s = String(ua ?? '')
  if (!s.trim()) return null
  const browsers: [RegExp, string][] = [
    [/\bEdg(?:e|A|iOS)?\/(\d+)/, 'Edge'],
    [/\bOPR\/(\d+)/, 'Opera'],
    [/\bSamsungBrowser\/(\d+)/, 'Samsung Internet'],
    [/\bFirefox\/(\d+)/, 'Firefox'],
    [/\bFxiOS\/(\d+)/, 'Firefox'],
    [/\bCriOS\/(\d+)/, 'Chrome'],
    [/\bChrome\/(\d+)/, 'Chrome'],
    [/\bVersion\/(\d+)[\d.]*\s.*Safari\//, 'Safari'],
  ]
  let browser = /bot|crawl|spider|headless/i.test(s) ? 'Bot' : 'Unbekannt'
  if (browser !== 'Bot') {
    for (const [re, name] of browsers) {
      const m = re.exec(s)
      if (m) {
        browser = `${name} ${m[1]}`
        break
      }
    }
  }
  const os = /Windows/.test(s)
    ? 'Windows'
    : /iPhone|iPad|iPod/.test(s)
      ? 'iOS'
      : /Android/.test(s)
        ? 'Android'
        : /CrOS/.test(s)
          ? 'ChromeOS'
          : /Mac OS X|Macintosh/.test(s)
            ? 'macOS'
            : /Linux/.test(s) ? 'Linux' : null
  return os ? `${browser} · ${os}` : browser
}

/* ---------- Was nicht zählt ---------- */

/** Ladefehler eines alten Tabs nach einem Deploy (Datei des alten Stands gibt es nicht mehr) */
export function isDeployArtifact(message: string): boolean {
  return /ChunkLoadError|Loading (?:CSS )?chunk [\w-]+ failed|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|Failed to load module script/i.test(message)
}

/**
 * Datei hinter einem Ladefehler (Skript- oder CSS-Chunk), nur wenn sie zur eigenen Seite gehört; sonst null.
 * Damit prüft der Browser vor dem Melden, ob die Datei wirklich fehlt (alter Stand nach einem Deploy) oder ob nur das
 * Laden abgebrochen wurde (Firefox meldet abgebrochenes Vorladen beim Neuladen/Verlassen als „error loading dynamically
 * imported module“, obwohl die Datei da ist).
 */
export function chunkErrorUrl(message: string, origin: string): string | null {
  if (!isDeployArtifact(message)) return null
  const m = /(https?:\/\/[^\s'"`)]+|\/_nuxt\/[^\s'"`)]+)/.exec(message)
  if (!m) return null
  try {
    let raw = m[1]!
    // Satzzeichen am Ende abschneiden (ohne Regex mit $: bliebe bei vielen Kommas sonst langsam)
    while (raw && '.,;:'.includes(raw.at(-1)!)) raw = raw.slice(0, -1)
    const url = new URL(raw, origin)
    return url.origin === origin ? url.href : null
  }
  catch {
    return null
  }
}

/**
 * Browser-Meldungen, die keine Fehler des Portals sind: Antworten mit Status (400er sind keine Fehler, 500er meldet
 * der Server selbst), abgebrochene Anfragen, Netz weg, fremde Skripte ohne Angaben, ResizeObserver-Hinweise.
 */
export function skipBrowserError(i: { name?: string | null, message?: string | null, statusCode?: number | null }): boolean {
  if (i.statusCode && i.statusCode >= 400) return true
  const msg = String(i.message ?? '').trim()
  if (!msg) return true
  if (i.name === 'AbortError' || /^AbortError\b|aborted a request|The operation was aborted/i.test(msg)) return true
  if (msg === 'Script error.' || msg === 'Script error') return true
  if (/ResizeObserver loop/i.test(msg)) return true
  // ofetch ohne Antwort: Netz weg / Gerät offline
  if (/<no response>/.test(msg)) return true
  return false
}

/* ---------- Stände ---------- */

export interface OccurrenceFacts {
  /** Ladefehler kurz nach einem Deploy bzw. aus einem Tab mit altem Stand */
  expected: boolean
  /** Stand des Servers beim Vorkommen (Commit), null = unbekannt */
  release: string | null
}

/**
 * Fehler gilt als erwartet: Ladefehler in einem Tab mit anderem Stand als der Server oder kurz nach dem Start eines
 * neuen Stands. Dazu jeder Serverfehler, während auf der Platte schon ein neues Paket liegt, der Prozess aber noch
 * mit dem alten läuft (staleServer): Nachgeladene Teile passen dann nicht zum geladenen Kern, die Meldungen sind
 * zufällig („Cannot read properties of undefined“, „Invalid lazy handler result“) und verschwinden mit dem Neustart.
 */
export function expectedAfterDeploy(i: { message: string, staleClient?: boolean, staleServer?: boolean, deployStartedAt?: Date | null }, now: Date): boolean {
  if (i.staleServer) return true
  if (!isDeployArtifact(i.message)) return false
  if (i.staleClient) return true
  return !!i.deployStartedAt && now.getTime() - i.deployStartedAt.getTime() < ERROR_LIMITS.expectedWindowMs
}

/**
 * Stand nach einem neuen Vorkommen. Neue Gruppe: offen bzw. erwartet. Ignoriert und Ticket bleiben. Behoben geht
 * erst nach dem NÄCHSTEN Deploy wieder auf (anderer Stand als beim Markieren); im selben Stand ist der Fix noch nicht live.
 */
export function stateAfterOccurrence(
  g: { state: ErrorState, fixedRelease: string | null, hasTicket?: boolean } | null,
  o: OccurrenceFacts,
): { state: ErrorState, reopened: boolean } {
  const fresh: ErrorState = o.expected ? 'expected' : 'open'
  if (!g) return { state: fresh, reopened: false }
  switch (g.state) {
    case 'ignored':
    case 'ticket':
    case 'open':
      return { state: g.state, reopened: false }
    case 'expected':
      return { state: fresh, reopened: false }
    case 'fixed':
      if ((o.release ?? null) !== (g.fixedRelease ?? null)) return { state: g.hasTicket ? 'ticket' : fresh, reopened: true }
      return { state: 'fixed', reopened: false }
  }
}

/** „Nach Deploy erwartet“ ohne neues Vorkommen seit 2 h → schließt sich (wird behoben) */
export function expectedExpired(state: ErrorState, lastSeenAt: Date, now: Date): boolean {
  return state === 'expected' && now.getTime() - lastSeenAt.getTime() >= ERROR_LIMITS.expectedCloseMs
}

export type ErrorAction = 'ignore' | 'unignore' | 'fixed' | 'reopen' | 'ticket'

/** Welche Knöpfe im Drawer gehen (der Server prüft dasselbe) */
export function errorActions(state: ErrorState, hasTicket: boolean): ErrorAction[] {
  const out: ErrorAction[] = []
  if (!hasTicket) out.push('ticket')
  if (state === 'ignored') out.push('unignore')
  else out.push('ignore')
  if (state !== 'fixed' && state !== 'ignored') out.push('fixed')
  if (state === 'fixed') out.push('reopen')
  return out
}

/** Stand nach einer Aktion im Drawer (mit Ticket geht „wieder öffnen“ zurück auf Ticket); null = geht in diesem Stand nicht */
export function stateAfterAction(state: ErrorState, action: Exclude<ErrorAction, 'ticket'>, hasTicket: boolean): ErrorState | null {
  if (!errorActions(state, hasTicket).includes(action)) return null
  switch (action) {
    case 'ignore': return 'ignored'
    case 'fixed': return 'fixed'
    case 'unignore':
    case 'reopen': return hasTicket ? 'ticket' : 'open'
  }
}

/** Gruppe ist seit dem Start des laufenden Stands neu (Chip „NEU SEIT #N“) */
export function newSinceDeploy(firstSeenAt: Date, deployStartedAt: Date | null): boolean {
  return !!deployStartedAt && firstSeenAt.getTime() >= deployStartedAt.getTime()
}

/* ---------- Begrenzung ---------- */

/**
 * Gleitendes Fenster: `times` sind die Zeitpunkte bisher (wird gekürzt und ergänzt). true = noch erlaubt.
 */
export function takeSlot(times: number[], now: number, limit: number, windowMs = 60_000): boolean {
  while (times.length && times[0]! <= now - windowMs) times.shift()
  if (times.length >= limit) return false
  times.push(now)
  return true
}

/* ---------- Stundenbalken ---------- */

/** Stunden seit dem Vorkommen (0 = in der letzten Stunde) */
export const hourAge = (at: Date, now: Date) => Math.floor((now.getTime() - at.getTime()) / 3600_000)

/** Vorkommen je Stunde der letzten 24 h, älteste zuerst; `ages` = [Stunden-Alter, Anzahl] */
export function sparkBuckets(ages: readonly (readonly [number, number])[], hours: number = ERROR_LIMITS.sparkHours): number[] {
  const out = Array.from({ length: hours }, () => 0)
  for (const [age, n] of ages) {
    if (age >= 0 && age < hours) out[hours - 1 - age]! += n
  }
  return out
}

/** Balkenhöhen in Prozent: 0 → flacher Strich (4), sonst mindestens 15 */
export function sparkHeights(values: readonly number[]): number[] {
  const max = Math.max(1, ...values)
  return values.map(v => (v ? Math.max(15, Math.round(v / max * 100)) : 4))
}

/* ---------- Anzeige und Ticket ---------- */

/** „#158 · b47c354“, „b47c354“ oder „unbekannt“ */
export function releaseLabel(sha: string | null | undefined, deployNo?: number | null): string {
  const short = sha ? sha.slice(0, 7) : null
  if (deployNo && short) return `#${deployNo} · ${short}`
  if (deployNo) return `#${deployNo}`
  return short ?? 'unbekannt'
}

export interface BugDraftInput {
  id: number
  title: string
  where: string
  file: string | null
  page: string | null
  count: number
  people: number
  firstSeen: string
  release: string
  stack: string | null
}

/** Vorausgefüllter Titel und Text für „BUG-Ticket anlegen“ (bearbeitbar) */
export function bugTicketDraft(g: BugDraftInput): { title: string, body: string } {
  const title = g.title.length > 150 ? `${g.title.slice(0, 149)}…` : g.title
  const frames = stackView(g.stack).slice(0, 6).map(l => l.text)
  const body = [
    `${g.count}× seit ${g.firstSeen} (${g.release}), ${g.people} ${g.people === 1 ? 'Person' : 'Personen'}.`,
    `Ort: ${g.where}`,
    ...(g.file ? [`Datei: ${g.file}`] : []),
    ...(g.page ? [`Seite: ${g.page}`] : []),
    ...(frames.length ? ['', ...frames] : []),
    '',
    `→ Fehlergruppe im Entwicklerportal: /entwickler/fehler?g=${g.id}`,
  ].join('\n')
  return { title, body: body.slice(0, 5000) }
}

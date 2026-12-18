/*
 * Entwicklerportal › 04 Jobs: Regeln ohne Datenbank. Die Jobs selbst und ihr Takt stehen in apps/web/server/lib/jobs.ts
 * (ein Takt jede Minute, Tagesjobs mit Uhrzeit in UTC, Sperre in job_run). Jeder Lauf landet als Zeile in job_run_log
 * (7 Tage). Hier: Beschreibung und Takt als Text, Ergebnis eines Laufs als kurzer Text, Zustand und „scheitert seit“,
 * der nächste Lauf aus der Takt-Definition, die Balken der letzten Läufe und ob der Takt selbst noch läuft.
 */
import { toBerlin } from './time.ts'

/** So lange bleiben Läufe in job_run_log */
export const JOB_LOG_KEEP_DAYS = 7
/** So viele Läufe zeigt der Balkenstreifen je Job */
export const JOB_LOG_BARS = 40
/** Kein Takt seit so langer Zeit: „Takt läuft nicht“ */
export const JOB_TICK_LATE_MS = 3 * 60_000
/** Längen in job_run_log */
export const JOB_RESULT_MAX = 160
export const JOB_ERROR_MAX = 1000

const MIN = 60_000
const DAY = 24 * 60 * MIN
const pad = (n: number) => String(n).padStart(2, '0')

/** Takt-Definition eines Jobs wie in JobDef (server/lib/jobs.ts) */
export interface JobSchedule {
  /** Tagesjob: Uhrzeit in UTC als 'HH:MM' */
  dailyAtUtc?: string
  /** Takt-Job, aber höchstens so oft */
  everyMs?: number
}

/** Stand aus job_run */
export interface JobRunState {
  lastRunAt: Date | null
  lastOkAt: Date | null
  lastError: string | null
  lockedUntil?: Date | null
}

/** Ein Lauf aus job_run_log */
export interface JobRunEntry {
  startedAt: Date
  durationMs: number
  ok: boolean
  result?: string | null
  error?: string | null
  manual?: boolean
}

/* ---------- Texte ---------- */

interface JobInfo {
  text: string
  /** Felder des Rückgabewerts mit Bezeichnung, in dieser Reihenfolge */
  fields?: Record<string, string>
  /** Rückgabewert ist eine Zahl: Einheit dahinter */
  unit?: string
  /** Eigene Auswertung (null = allgemeine Regel) */
  format?: (result: unknown) => string | null
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : Array.isArray(v) ? v.length : null)
const de = (n: number) => n.toLocaleString('de-DE')

/** Beschreibung und Auswertung je Job (Namen wie in server/lib/jobs.ts) */
const JOB_INFO: Record<string, JobInfo> = {
  'missions:autoassign': {
    text: '„Ja“ ohne Slot zum Missionsbeginn verteilen',
    format: (r) => {
      if (!Array.isArray(r)) return null
      if (!r.length) return 'nichts fällig'
      const placed = r.reduce((sum: number, x) => sum + (num((x as { placed?: unknown }).placed) ?? 0), 0)
      return `${de(placed)} verteilt in ${r.length} ${r.length === 1 ? 'Mission' : 'Missionen'}`
    },
  },
  'missions:close': { text: 'Missionen automatisch abschließen (wenn eingestellt)', fields: { closed: 'abgeschlossen' } },
  'discord:outbox': { text: 'Discord-Nachrichten verschicken', fields: { sent: 'verschickt', failed: 'verworfen' } },
  'push:send': { text: 'Glocke als Web-Push', fields: { sent: 'zugestellt', removed: 'Abos gelöscht', errors: 'Fehler' } },
  'discord:roles': { text: 'Discord-Rollen abgleichen', fields: { applied: 'Rollen geändert', errors: 'Fehler' } },
  'discord:missions': { text: 'Missions-Channels, UPs, Archiv', fields: { created: 'Channels angelegt', posted: 'Posts', archived: 'archiviert', stats: 'Abschlussstatistiken', errors: 'Fehler' } },
  'bingo:tick': { text: 'Missions-Bingo austeilen und abschließen', fields: { dealt: 'ausgeteilt', finished: 'abgeschlossen', posted: 'auf Discord' } },
  'teamspeak:sync': {
    text: 'TeamSpeak: Online-Stand und Servergruppen',
    format: (r) => {
      const x = r as { status?: string, online?: number, added?: number, removed?: number, errors?: number } | null
      if (!x || typeof x !== 'object' || x.status === 'ok' || !x.status) return null
      return x.status === 'disabled' ? 'ausgeschaltet' : 'nicht eingerichtet'
    },
    fields: { online: 'online', added: 'Gruppen gesetzt', removed: 'entzogen', errors: 'Fehler' },
  },
  'status:check': {
    text: 'Serverstatus prüfen',
    format: (r) => {
      const x = r as { states?: Record<string, unknown>, posted?: number } | null
      if (!x || typeof x !== 'object' || !x.states) return null
      const n = Object.keys(x.states).length
      return `${n} ${n === 1 ? 'Dienst' : 'Dienste'} geprüft${x.posted ? `, ${x.posted} auf Discord` : ''}`
    },
  },
  'arma:sync': {
    text: 'Arsenal: Ränge und Shop-Items in die Arma-DB',
    format: (r) => {
      const x = r as { skipped?: string } | null
      if (!x || typeof x !== 'object' || !x.skipped) return null
      return ({ 'off': 'ausgeschaltet', 'wait': 'wartet nach Fehler', 'no-connection': 'keine Verbindung', 'not-ready': 'Tabellen nicht eingerichtet' } as Record<string, string>)[x.skipped] ?? null
    },
    fields: { planned: 'offen', written: 'geschrieben', reset: 'zurückgesetzt', moved: 'umgezogen', purged: 'gelöscht', failed: 'Fehler', shopInserted: 'Shop-Items neu', shopUpdated: 'Shop-Items geändert', shopRemoved: 'Shop-Items entfernt' },
  },
  'credits:holds': { text: 'Credits: Slot-Pfand vormerken und freigeben', fields: { placed: 'vorgemerkt', released: 'freigegeben' } },
  'credits:reconcile': { text: 'Credits: Konten eröffnen und Einsätze abrechnen', fields: { opened: 'Konten eröffnet', operations: 'Einsätze geprüft', entries: 'Buchungen', sum: 'Summe', slotCharged: 'Slot-Pfand einbehalten', milestones: 'Meilensteine ausgezahlt' } },
  'credits:milestones': { text: 'Credits: Meilenstein-Regeln prüfen und auszahlen', fields: { checked: 'Prüfungen', baselined: 'Grundstufen gesetzt', paid: 'ausgezahlt', sum: 'Summe' } },
  'credits:monthly': {
    text: 'Credits: Monatsabschluss (Zinsen, Verfall, Inflationsindex, Preisautomatik)',
    format: (r) => {
      if (r == null) return 'nichts fällig'
      const x = r as { period?: string, interest?: { count: number, sum: number }, decay?: { count: number, sum: number }, index?: number | null, priceChanges?: number }
      if (typeof x !== 'object' || !x.period) return null
      return `${x.period}: Zinsen ${x.interest?.count ?? 0} (+${de(x.interest?.sum ?? 0)}), Verfall ${x.decay?.count ?? 0} (−${de(x.decay?.sum ?? 0)}), Index ${x.index != null ? de(x.index) : '–'}, ${x.priceChanges ?? 0} Preise geändert`
    },
  },
  'credits:deposits': { text: 'Credits: fälliges Festgeld auszahlen (Zinsen, Neuanlage)', fields: { paid: 'ausgezahlt', interest: 'Zinsen', renewed: 'neu angelegt' } },
  'shop:tick': { text: 'Shop: Fristen, Abos, Anfragen, Geschenke und Warenkorb-Erinnerung', fields: { autoRejected: 'automatisch abgelehnt', renewed: 'Abos verlängert', paused: 'pausiert', resumed: 'fortgesetzt', expired: 'abgelaufen', notices: 'Erinnerungen', cartReminders: 'Warenkorb-Erinnerungen', requestsExpired: 'Anfragen ohne Antwort abgelehnt', requestReminders: 'Anfrage-Fristen erinnert', giftsExpired: 'Geschenke abgelaufen' } },
  'credits:verify': { text: 'Credits: Kontostände gegen das Journal prüfen', fields: { checked: 'Konten geprüft', fixed: 'korrigiert' } },
  'arma:reconcile': { text: 'Arsenal: nächtlicher Abgleich mit der Arma-DB', fields: { rewritten: 'Abweichungen', reset: 'fremde Ränge zurückgesetzt', expired: 'abgelaufene Spieler-Items' } },
  'aar:reminders': { text: 'AAR-Erinnerungen vor dem Stufenwechsel', unit: 'Erinnerungen' },
  'training:grants': { text: 'Freigaben aus dem Ausbildungscenter', unit: 'Freigaben vergeben' },
  'skilltree:milestones': { text: 'LMS hakt Meilensteine ab', fields: { awarded: 'Meilensteine', skills: 'Skills für Regeln', granted: 'Freigaben', checked: 'geprüft', errors: 'Fehler' } },
  'skilltree:revocations': { text: 'Im LMS zurückgenommene Skills austragen', fields: { revoked: 'zurückgenommen', held: 'angehalten', unknown: 'im LMS unbekannt', items: 'geprüft', errors: 'Fehler' } },
  'skilltree:reports': { text: 'Skills ins LMS melden', fields: { sent: 'gemeldet', approval: 'zur Genehmigung', deferred: 'zurückgestellt', errors: 'Fehler' } },
  'changelog:tick': { text: 'Changelog-Eingang aus GitHub', fields: { inbox: 'im Eingang', published: 'veröffentlicht' } },
  'wishes:ship': { text: 'Wünsche automatisch umsetzen', fields: { shipped: 'umgesetzt', purged: 'Uploads gelöscht' } },
  'sanctions:decay': { text: 'Punkteabbau der Sanktionsmatrix', unit: 'Vergehen abgebaut' },
  'privacy:retention': { text: 'Löschfristen (IPs, Sitzungen, Akten)', fields: { loginIps: 'Login-IPs', sessions: 'Sitzungen', sessionIps: 'Sitzungs-IPs', former: 'Ehemalige', interviews: 'Terminanfragen' } },
  'gallery:trash': { text: 'Galerie-Papierkorb leeren', unit: 'Bilder gelöscht' },
  'uploads:prune': { text: 'Verwaiste hochgeladene Dateien löschen', unit: 'Dateien gelöscht' },
  'status:prune': { text: 'Serverstatus-Messwerte kürzen', fields: { samples: 'Messwerte', notices: 'Meldungen' } },
  'errors:prune': { text: 'Fehlerprotokoll kürzen', fields: { events: 'Vorkommen gelöscht', closed: 'erwartete geschlossen' } },
  'db:snapshot': { text: 'Tabellengrößen messen', fields: { tables: 'Tabellen', pruned: 'alte Messungen', migrations: 'neue Migrationen' } },
  'db:log-prune': { text: 'Datenbank-Protokoll und Änderungen kürzen (180 Tage)', fields: { deleted: 'Einträge gelöscht', writes: 'Änderungen gelöscht' } },
  'presence:tick': { text: '11 Im Portal: Verlauf zählen, Tabs und Spuren nach 30 min löschen' },
  'dev:view-as': { text: 'Abgelaufene „Als Mitglied ansehen“ schließen', unit: 'Ansichten geschlossen' },
}

/** Deutsche Kurzbeschreibung eines Jobs ('' = unbekannt) */
export function jobText(name: string): string {
  return JOB_INFO[name]?.text ?? ''
}

/** Kennt diese Datei den Job? (Test in apps/web: jeder Job hat eine Beschreibung) */
export function jobKnown(name: string): boolean {
  return name in JOB_INFO
}

export function jobTruncate(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

/**
 * Was ein Lauf zurückgab, als kurzer Text („2 verschickt“). Ohne brauchbaren Rückgabewert '' (die Seite zeigt dann „ok“).
 * Nullwerte fallen weg; ist alles null: „nichts fällig“.
 */
export function jobResultText(name: string, result: unknown): string {
  const info = JOB_INFO[name]
  const custom = info?.format?.(result)
  if (custom) return jobTruncate(custom, JOB_RESULT_MAX)
  if (result === null || result === undefined || typeof result === 'boolean') return ''
  if (typeof result === 'number') {
    if (!Number.isFinite(result)) return ''
    return result ? jobTruncate(`${de(result)}${info?.unit ? ` ${info.unit}` : ''}`, JOB_RESULT_MAX) : 'nichts fällig'
  }
  if (typeof result === 'string') return jobTruncate(result, JOB_RESULT_MAX)
  if (Array.isArray(result)) return result.length ? `${de(result.length)} Einträge` : 'nichts fällig'
  if (typeof result !== 'object') return ''
  const r = result as Record<string, unknown>
  if (r.skipped === true) return 'übersprungen (ausgeschaltet)'
  const labels = info?.fields ?? Object.fromEntries(Object.keys(r).map(k => [k, k]))
  const parts: string[] = []
  let any = false
  for (const [key, label] of Object.entries(labels)) {
    const n = num(r[key])
    if (n === null) continue
    any = true
    if (n) parts.push(`${de(n)} ${label}`)
  }
  if (r.truncated === true) parts.push('Rest beim nächsten Takt')
  if (parts.length) return jobTruncate(parts.join(', '), JOB_RESULT_MAX)
  return any ? 'nichts fällig' : ''
}

/* ---------- Takt ---------- */

/** Der letzte Termin eines Tagesjobs, der nicht nach `now` liegt (wie lastSlot in server/lib/jobs.ts) */
export function jobDailySlot(dailyAtUtc: string, now: Date): Date {
  const [h, m] = dailyAtUtc.split(':').map(Number)
  const slot = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), h, m))
  if (slot > now) slot.setUTCDate(slot.getUTCDate() - 1)
  return slot
}

/** Takt als Text: „jede Minute“, „alle 5 min“, „täglich 04:15“ (Berliner Zeit, am Tag von `now`) */
export function jobScheduleText(def: JobSchedule, now: Date): string {
  if (def.dailyAtUtc) {
    const b = toBerlin(jobDailySlot(def.dailyAtUtc, now))
    return `täglich ${pad(b.hour)}:${pad(b.minute)}`
  }
  if (def.everyMs && def.everyMs > MIN) {
    const m = Math.round(def.everyMs / MIN)
    return m % 60 === 0 ? `alle ${m / 60} h` : `alle ${m} min`
  }
  return 'jede Minute'
}

/** Der nächste Minutentakt nach `now` */
function nextTick(now: Date): Date {
  return new Date((Math.floor(now.getTime() / MIN) + 1) * MIN)
}

/**
 * Wann der Job voraussichtlich wieder läuft, nach denselben Regeln wie isDue (server/lib/jobs.ts):
 * Takt-Jobs beim nächsten Takt, mit Abstand frühestens Abstand nach dem letzten Lauf, Tagesjobs zum nächsten Termin
 * (oder, nach einem Fehler, nach der Wartezeit `retryMs` = backoff). Setzt voraus, dass der Takt läuft.
 */
export function jobNextRun(def: JobSchedule, st: JobRunState | undefined, now: Date, retryMs: number): { at: Date, backoff: boolean } {
  if (def.dailyAtUtc) {
    const slot = jobDailySlot(def.dailyAtUtc, now)
    if (st?.lastOkAt && st.lastOkAt >= slot) return { at: new Date(slot.getTime() + DAY), backoff: false }
    if (st?.lastRunAt && st.lastRunAt >= slot && now.getTime() - st.lastRunAt.getTime() < retryMs) {
      return { at: new Date(Math.ceil((st.lastRunAt.getTime() + retryMs) / MIN) * MIN), backoff: true }
    }
    return { at: nextTick(now), backoff: false }
  }
  if (def.everyMs && st?.lastRunAt) {
    const due = st.lastRunAt.getTime() + def.everyMs
    if (due > now.getTime()) return { at: new Date(Math.ceil(due / MIN) * MIN), backoff: false }
  }
  return { at: nextTick(now), backoff: false }
}

/* ---------- Zustand ---------- */

export type JobHealthState = 'ok' | 'err' | 'never'

/**
 * Zustand eines Jobs: err, wenn der letzte Lauf scheiterte (job_run hält den Fehler, bis ein Lauf gelingt), ok nach
 * einem Erfolg, never, solange er nie lief. running = die Sperre gilt gerade (der Job läuft in diesem Moment).
 * `runs` neueste zuerst.
 */
export function jobState(st: JobRunState | undefined, runs: readonly JobRunEntry[], now: Date): { state: JobHealthState, running: boolean } {
  const running = !!st?.lockedUntil && st.lockedUntil > now
  if (st?.lastError || (runs[0] && !runs[0].ok)) return { state: 'err', running }
  if (st?.lastOkAt || runs.length) return { state: 'ok', running }
  return { state: 'never', running }
}

/**
 * Fehlerserie: wie viele Läufe zuletzt hintereinander scheiterten und seit wann (Start des ersten davon).
 * `runs` neueste zuerst. complete = false, wenn die Serie bis an den Anfang der Liste reicht (vielleicht älter).
 */
export function jobFailStreak(runs: readonly JobRunEntry[]): { count: number, since: Date | null, complete: boolean } {
  let i = 0
  while (i < runs.length && !runs[i]!.ok) i++
  return { count: i, since: i ? runs[i - 1]!.startedAt : null, complete: i < runs.length }
}

/** Lauf ab 1 s mit einer Nachkommastelle: „212 ms“, „1,8 s“, „2:05 min“ */
export function jobMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) return '–'
  if (ms < 1000) return `${Math.round(ms)} ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1).replace('.', ',')} s`
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${pad(s % 60)} min`
}

const clock = (d: Date) => {
  const b = toBerlin(d)
  return `${pad(b.hour)}:${pad(b.minute)}`
}

export interface JobBar {
  /** Höhe in Prozent (8–100), gescheiterte Läufe immer 100 */
  h: number
  ok: boolean
  manual: boolean
  /** „ok · 212 ms · 19:46“ bzw. „Fehler · Timeout · 19:46“ */
  tip: string
}

/** Balkenstreifen der letzten Läufe, älteste links. Höhe = Dauer im Verhältnis zum längsten Lauf. `runs` neueste zuerst. */
export function jobBars(runs: readonly JobRunEntry[], n = JOB_LOG_BARS): JobBar[] {
  const list = runs.slice(0, n).reverse()
  const max = Math.max(1, ...list.map(r => r.durationMs))
  return list.map(r => ({
    h: r.ok ? Math.max(8, Math.round((r.durationMs / max) * 100)) : 100,
    ok: r.ok,
    manual: !!r.manual,
    tip: r.ok
      ? `ok · ${jobMs(r.durationMs)}${r.result ? ` · ${r.result}` : ''} · ${clock(r.startedAt)}${r.manual ? ' (von Hand)' : ''}`
      : `Fehler · ${jobTruncate(r.error || 'unbekannt', 80)} · ${clock(r.startedAt)}${r.manual ? ' (von Hand)' : ''}`,
  }))
}

/* ---------- Takt und Übersicht ---------- */

/** Läuft der Takt? late = seit JOB_TICK_LATE_MS kein Takt mehr, never = noch nie einer (neue Datenbank) */
export function jobTickState(lastTickAt: Date | null, now: Date): 'ok' | 'late' | 'never' {
  if (!lastTickAt) return 'never'
  return now.getTime() - lastTickAt.getTime() > JOB_TICK_LATE_MS ? 'late' : 'ok'
}

/** „vor 18 s“, „vor 4 min“, sonst Uhrzeit (Berlin) bzw. Datum mit Uhrzeit */
export function jobAgo(at: Date, now: Date): string {
  const s = Math.max(0, Math.round((now.getTime() - at.getTime()) / 1000))
  if (s < 60) return `vor ${s} s`
  if (s < 3600) return `vor ${Math.floor(s / 60)} min`
  return jobClock(at, now)
}

/** Uhrzeit in Berlin, an einem anderen Tag mit Datum („06.12. 03:15“) */
export function jobClock(at: Date, now: Date): string {
  const t = toBerlin(at)
  const n = toBerlin(now)
  const time = `${pad(t.hour)}:${pad(t.minute)}`
  return t.year === n.year && t.month === n.month && t.day === n.day ? time : `${pad(t.day)}.${pad(t.month)}. ${time}`
}

export interface JobsTileInput {
  total: number
  failing: { name: string, since: Date | null }[]
  tickAt: Date | null
}

/** Kachel „Jobs“ der Übersicht: Wert „N/M“ (ok von allen), Zustand und Unterzeile */
export function jobsTile(x: JobsTileInput, now: Date): { value: string, state: 'ok' | 'warn' | 'err', sub: string } {
  const value = `${x.total - x.failing.length}/${x.total}`
  const tick = jobTickState(x.tickAt, now)
  const first = x.failing[0]
  if (first) {
    const more = x.failing.length > 1 ? ` (+${x.failing.length - 1} weitere)` : ''
    return { value, state: 'err', sub: `${first.name} scheitert${first.since ? ` seit ${jobClock(first.since, now)}` : ''}${more}` }
  }
  if (tick !== 'ok') return { value, state: 'warn', sub: tick === 'never' ? 'Takt lief noch nie' : `Takt läuft nicht (zuletzt ${jobClock(x.tickAt!, now)})` }
  return { value, state: 'ok', sub: `alle ok · Takt ${jobAgo(x.tickAt!, now)}` }
}

/*
 * Serverstatus (05.3, Wunsch thehairy 07.12.2026): Das Portal prüft jede Minute TeamSpeak, Gameserver, Skilltree und
 * sich selbst. Hier nur die Regeln ohne Datenbank und Netzwerk: Zustand aus einer Prüfung, Ausfall erst nach mehreren
 * Fehlversuchen in Folge, Verlauf je Tag, Verfügbarkeit, Gesamtstatus und Meldungen (Störung, Wartung, Hinweis).
 */
import { berlinDate, type IsoDate, toBerlin } from './time.ts'

export const STATUS_SETTING = 'status'

/**
 * Feste Dienste. Dazu kommt je Arma-3-Server mit „Status prüfen“ ein eigener Dienst `gs:<id>` (gameserver.ts), seit
 * 09.12.2026 statt des einen Dienstes „gameserver“.
 */
export const STATUS_SERVICES = ['teamspeak', 'skilltree', 'portal'] as const
export type StatusServiceKey = (typeof STATUS_SERVICES)[number]
export const STATUS_SERVICE_LABEL: Record<StatusServiceKey, string> = {
  teamspeak: 'TeamSpeak',
  skilltree: 'Skilltree',
  portal: 'Portal',
}

/** Bisheriger Schlüssel des einen Gameservers (vor 09.12.2026); wird beim ersten Lauf auf `gs:<id>` umgeschrieben */
export const LEGACY_GAMESERVER_KEY = 'gameserver'

/** Reihenfolge auf der Statusseite: TeamSpeak, Gameserver (in Server-Reihenfolge), Skilltree, Portal */
export function statusKeyRank(key: string): number {
  if (key === 'teamspeak') return 0
  if (key.startsWith('gs:')) return 1
  if (key === 'skilltree') return 2
  if (key === 'portal') return 3
  return 4
}

/**
 * ok = antwortet normal · slow = erreichbar, aber langsam oder ein Teil hängt · down = ausgefallen (nach Fehlversuchen)
 * maint = Wartung läuft · off = planmäßig aus (Gameserver ohne Einsatz) · unknown = Prüfung selbst scheitert
 */
export const STATUS_STATES = ['ok', 'slow', 'down', 'maint', 'off', 'unknown'] as const
export type StatusState = (typeof STATUS_STATES)[number]
export const STATUS_STATE_LABEL: Record<StatusState, string> = {
  ok: 'Betriebsbereit',
  slow: 'Eingeschränkt',
  down: 'Ausgefallen',
  maint: 'Wartung',
  off: 'Aus',
  unknown: 'Unbekannt',
}

/** So viele Fehlversuche in Folge, dann gilt ein Dienst als ausgefallen (bei Takt je Minute: 3 Minuten) */
export const FAILS_UNTIL_DOWN = 3
/** Verlauf auf der Statusseite */
export const STATUS_HISTORY_DAYS = 30
/** Messwerte so lange aufheben (etwas mehr als der Verlauf) */
export const STATUS_SAMPLE_RETENTION_DAYS = 35

/** Ergebnis einer einzelnen Prüfung */
export type ProbeOutcome = 'ok' | 'slow' | 'fail' | 'unknown'

export interface ServiceRuntime {
  state: StatusState
  /** Fehlversuche in Folge */
  failCount: number
}

export interface ProbeContext {
  /** Eine Wartungsmeldung für diesen Dienst läuft gerade */
  maintenance: boolean
  /** Ausfall ist gerade normal (Gameserver ohne Einsatz) */
  offAllowed: boolean
}

/**
 * Nächster Zustand nach einer Prüfung. Ein Fehlversuch allein ändert nichts (außer bei Wartung oder „aus ist normal“);
 * erst nach FAILS_UNTIL_DOWN in Folge gilt der Dienst als ausgefallen. Während einer Wartung zeigt der Dienst „Wartung“,
 * auch wenn er antwortet. Eine gescheiterte Prüfung (unknown) zählt nicht als Ausfall.
 */
export function nextServiceState(prev: ServiceRuntime | null, outcome: ProbeOutcome, ctx: ProbeContext): ServiceRuntime {
  const before = prev ?? { state: 'unknown', failCount: 0 }
  if (outcome === 'unknown') return { state: ctx.maintenance ? 'maint' : 'unknown', failCount: 0 }
  if (outcome !== 'fail') {
    if (ctx.maintenance) return { state: 'maint', failCount: 0 }
    return { state: outcome, failCount: 0 }
  }
  const failCount = before.failCount + 1
  if (ctx.maintenance) return { state: 'maint', failCount }
  if (ctx.offAllowed) return { state: 'off', failCount }
  if (failCount >= FAILS_UNTIL_DOWN) return { state: 'down', failCount }
  // Noch in der Schonfrist: bisherigen Zustand halten; aus „Wartung“ und „aus“ heraus zählt die Lücke als unbekannt
  const keep: StatusState = before.state === 'maint' || before.state === 'off' ? 'unknown' : before.state
  return { state: keep, failCount }
}

/** Wechsel, die Discord und Glocke auslösen */
export function statusTransition(prev: StatusState | null, next: StatusState): 'down' | 'recovered' | null {
  if (next === 'down' && prev !== 'down') return 'down'
  if (prev === 'down' && next !== 'down') return 'recovered'
  return null
}

/** Ein Tag im Verlauf: o ohne Störung, w eingeschränkt, d Ausfall, m Wartung, n keine Daten bzw. aus */
export type HistoryCode = 'o' | 'w' | 'd' | 'm' | 'n'
const SEVERITY: Record<HistoryCode, number> = { n: 0, o: 1, m: 2, w: 3, d: 4 }

export function historyCodeOf(state: StatusState): HistoryCode {
  switch (state) {
    case 'ok': return 'o'
    case 'slow': return 'w'
    case 'down': return 'd'
    case 'maint': return 'm'
    default: return 'n'
  }
}

export interface StatusSample {
  at: Date
  state: StatusState
  /** Anzahl Messungen (zusammengefasst, z. B. je Stunde); Standard 1 */
  count?: number
}

export interface HistoryDay {
  date: IsoDate
  code: HistoryCode
  /** Minuten mit Ausfall bzw. Einschränkung (je Messung eine Minute) */
  downMinutes: number
  slowMinutes: number
  maintMinutes: number
}

/** Letzte `days` Kalendertage (Berlin), ältester zuerst, je Tag der schlimmste Zustand */
export function dailyHistory(samples: readonly StatusSample[], now: Date, days = STATUS_HISTORY_DAYS): HistoryDay[] {
  const out: HistoryDay[] = []
  const index = new Map<string, HistoryDay>()
  for (let i = days - 1; i >= 0; i--) {
    const d = berlinDate(new Date(now.getTime() - i * 86_400_000))
    if (index.has(d)) continue
    const day: HistoryDay = { date: d, code: 'n', downMinutes: 0, slowMinutes: 0, maintMinutes: 0 }
    out.push(day)
    index.set(d, day)
  }
  for (const smp of samples) {
    const day = index.get(berlinDate(smp.at))
    if (!day) continue
    const code = historyCodeOf(smp.state)
    const n = smp.count ?? 1
    if (n <= 0) continue
    if (SEVERITY[code] > SEVERITY[day.code]) day.code = code
    if (code === 'd') day.downMinutes += n
    else if (code === 'w') day.slowMinutes += n
    else if (code === 'm') day.maintMinutes += n
  }
  return out
}

/**
 * Verfügbarkeit in Prozent: erreichbare Messungen (ok, eingeschränkt) durch alle, die zählen. Wartung, „aus“ und
 * gescheiterte Prüfungen zählen nicht mit. null ohne Messungen.
 */
export function availability(samples: readonly StatusSample[]): number | null {
  let up = 0
  let total = 0
  for (const smp of samples) {
    const n = smp.count ?? 1
    if (smp.state === 'ok' || smp.state === 'slow') {
      up += n
      total += n
    }
    else if (smp.state === 'down') total += n
  }
  return total ? Math.floor((up / total) * 10_000) / 100 : null
}

export type OverallState = 'ok' | 'slow' | 'down' | 'maint' | 'partial-unknown' | 'unknown'

/** Gesamtstatus über alle geprüften Dienste: der schlimmste zählt; „aus“ ist kein Problem */
export function overallState(states: readonly StatusState[]): OverallState {
  if (!states.length) return 'unknown'
  if (states.includes('down')) return 'down'
  if (states.includes('maint')) return 'maint'
  if (states.includes('slow')) return 'slow'
  if (states.every(st => st === 'unknown')) return 'unknown'
  if (states.includes('unknown')) return 'partial-unknown'
  return 'ok'
}

/* ── Meldungen ─────────────────────────────────────────────────────────── */

export const NOTICE_KINDS = ['maintenance', 'incident', 'info'] as const
export type NoticeKind = (typeof NOTICE_KINDS)[number]
export const NOTICE_KIND_LABEL: Record<NoticeKind, string> = { maintenance: 'Wartung', incident: 'Störung', info: 'Hinweis' }

export interface NoticeTiming {
  kind: NoticeKind
  startsAt: Date
  /** Geplantes Ende (Wartung) bzw. ungefähres Ende; null = offen */
  endsAt: Date | null
  /** Beendet bzw. behoben */
  resolvedAt: Date | null
}

export type NoticePhase = 'planned' | 'active' | 'past'

/**
 * Geplant, laufend oder vorbei. Eine Wartung endet von selbst zum geplanten Ende, eine Störung erst, wenn sie
 * jemand (oder die automatische Prüfung) als behoben markiert. Ein Hinweis läuft bis zum Ende oder bis er beendet wird.
 */
export function noticePhase(n: NoticeTiming, now: Date): NoticePhase {
  if (n.resolvedAt && n.resolvedAt <= now) return 'past'
  if (n.startsAt > now) return 'planned'
  if (n.kind !== 'incident' && n.endsAt && n.endsAt <= now) return 'past'
  return 'active'
}

/** Ende einer Meldung für die Anzeige: behoben, sonst das geplante Ende, wenn es schon vorbei ist */
export function noticeEnd(n: NoticeTiming, now: Date): Date | null {
  if (n.resolvedAt) return n.resolvedAt
  if (n.kind !== 'incident' && n.endsAt && n.endsAt <= now) return n.endsAt
  return null
}

/** Läuft für diesen Dienst gerade eine Wartung? */
export function maintenanceActive(notices: readonly (NoticeTiming & { services: readonly string[] })[], service: string, now: Date): boolean {
  return notices.some(n => n.kind === 'maintenance' && n.services.includes(service) && noticePhase(n, now) === 'active')
}

/** Reihenfolge auf der Statusseite: laufend, geplant (früheste zuerst), vorbei (neueste zuerst) */
export function sortNotices<T extends NoticeTiming>(list: readonly T[], now: Date): T[] {
  const rank: Record<NoticePhase, number> = { active: 0, planned: 1, past: 2 }
  return [...list].sort((a, b) => {
    const pa = noticePhase(a, now)
    const pb = noticePhase(b, now)
    if (pa !== pb) return rank[pa] - rank[pb]
    if (pa === 'planned') return a.startsAt.getTime() - b.startsAt.getTime()
    return b.startsAt.getTime() - a.startsAt.getTime()
  })
}

/** Dauer für Texte wie „18 min“ oder „2 h 05 min“ */
export function formatOutage(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000))
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  if (h < 48) return `${h} h ${String(min % 60).padStart(2, '0')} min`
  return `${Math.floor(h / 24)} T ${h % 24} h`
}

/**
 * Gameserver ohne Einsatz: Aus ist normal, außer von `leadHours` vor Beginn bis zum Ende eines Einsatzes.
 * Ohne die Einstellung „aus ohne Einsatz ist normal“ immer false.
 */
export function gameserverOffAllowed(missions: readonly { startsAt: Date, endsAt: Date }[], now: Date, leadHours: number): boolean {
  const lead = leadHours * 3_600_000
  return !missions.some(m => m.startsAt.getTime() - lead <= now.getTime() && now.getTime() <= m.endsAt.getTime())
}

/** „host:port“ mit Spielport → Abfrage-Port (Arma 3: Spielport + 1) */
export function gameserverQueryTarget(address: string): { host: string, port: number } | null {
  const m = /^\s*([^\s:]+)(?::(\d{1,5}))?\s*$/.exec(address)
  if (!m) return null
  const gamePort = m[2] ? Number(m[2]) : 2302
  if (gamePort < 1 || gamePort > 65534) return null
  return { host: m[1]!, port: gamePort + 1 }
}

/* ── Statussymbol im Seitenkopf ────────────────────────────────────────── */

export interface HeaderStatusInput {
  services: readonly { key: string, label: string, state: StatusState }[]
  /** Laufende Meldungen */
  notices: readonly { kind: NoticeKind, services: readonly string[], endsAt: string | null }[]
  /** Geplante Wartungen (noch nicht begonnen) */
  planned: readonly { startsAt: string }[]
}

export interface HeaderStatus {
  /** Farbe des Symbols; „planned“ = alles läuft, aber eine Wartung steht bevor */
  state: OverallState | 'planned'
  /** Kurztext neben dem Symbol; null = nur das Symbol (alles läuft) */
  text: string | null
  /** Ein Satz für Tooltip und Screenreader */
  sentence: string
}

const hhmm = (d: Date) => {
  const b = toBerlin(d)
  return `${String(b.hour).padStart(2, '0')}:${String(b.minute).padStart(2, '0')}`
}

/** „heute 20:00“, „morgen 20:00“ oder „Mi. 20:00“ in Berliner Zeit */
export function relativeDayTime(at: Date, now: Date): string {
  const days = Math.round((Date.parse(berlinDate(at)) - Date.parse(berlinDate(now))) / 86_400_000)
  const day = days === 0 ? 'heute' : days === 1 ? 'morgen' : new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short' }).format(at)
  return `${day} ${hhmm(at)}`
}

/**
 * Was das Statussymbol oben rechts zeigt. Reihenfolge: Ausfall, laufende Wartung, langsam, Wartung in den nächsten
 * 24 Stunden, sonst nur das Symbol.
 */
export function headerStatus(input: HeaderStatusInput, now: Date): HeaderStatus {
  const list = (xs: readonly { label: string }[]) => xs.map(x => x.label).join(', ')
  const down = input.services.filter(s => s.state === 'down')
  if (down.length) {
    const text = down.length === 1 ? `${down[0]!.label} gestört` : `${down.length} Dienste gestört`
    return { state: 'down', text, sentence: `Störung: ${list(down)} nicht erreichbar.` }
  }
  const maintNotice = input.notices.find(n => n.kind === 'maintenance')
  const maintSvc = input.services.filter(s => s.state === 'maint')
  if (maintNotice || maintSvc.length) {
    const end = maintNotice?.endsAt ? new Date(maintNotice.endsAt) : null
    const text = end && end > now ? `Wartung bis ${hhmm(end)}` : 'Wartung'
    const which = maintSvc.length ? list(maintSvc) : maintNotice!.services.map(k => input.services.find(s => s.key === k)?.label ?? STATUS_SERVICE_LABEL[k as StatusServiceKey] ?? k).join(', ')
    return { state: 'maint', text, sentence: `${text}${which ? `: ${which}` : ''}.` }
  }
  const incident = input.notices.find(n => n.kind === 'incident')
  if (incident) return { state: 'down', text: 'Störung gemeldet', sentence: 'Eine Störung ist gemeldet. Details auf der Statusseite.' }
  const slow = input.services.filter(s => s.state === 'slow')
  if (slow.length) {
    const text = slow.length === 1 ? `${slow[0]!.label} langsam` : `${slow.length} Dienste langsam`
    return { state: 'slow', text, sentence: `${list(slow)} ${slow.length > 1 ? 'antworten' : 'antwortet'} gerade langsam.` }
  }
  const overall = overallState(input.services.map(s => s.state))
  const next = input.planned.map(p => new Date(p.startsAt)).filter(d => d > now && d.getTime() - now.getTime() <= 86_400_000).sort((a, b) => a.getTime() - b.getTime())[0]
  if (next) return { state: 'planned', text: `Wartung ${relativeDayTime(next, now)}`, sentence: `Alle Dienste laufen. Wartung ${relativeDayTime(next, now)}.` }
  if (overall === 'unknown') return { state: 'unknown', text: null, sentence: 'Serverstatus: noch keine Prüfung.' }
  if (overall === 'partial-unknown') return { state: 'partial-unknown', text: null, sentence: 'Alle geprüften Dienste laufen; eine Prüfung fehlt gerade.' }
  return { state: 'ok', text: null, sentence: 'Alle Dienste laufen.' }
}

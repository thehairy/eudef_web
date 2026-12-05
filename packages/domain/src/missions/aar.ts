/*
 * After Action Report (AAR): Gutschrift, Frist, Fehlen, Pflicht-Feedback. Reine Regeln ohne Datenbank.
 * Vorbild ist die Demo (Abschnitt 18/19: endMission, aarAbsentees, publishAar, partCredit, pendingFb, fbEditUntil).
 */
import { berlinDate, fromBerlin, parseIsoDate, parseTime } from '../time.ts'
import type { EventType } from './event.ts'

export const AAR_RESULTS = [
  { key: 'fulfilled', label: 'Auftrag erfüllt' },
  { key: 'partial', label: 'Teilweise erfüllt' },
  { key: 'failed', label: 'Nicht erfüllt' },
] as const
export type AarResult = typeof AAR_RESULTS[number]['key']

export function aarResultLabel(r: string | null | undefined): string {
  return AAR_RESULTS.find(x => x.key === r)?.label ?? ''
}

/* ------------------------------------------------------------------ Vorzeitig beenden, abbrechen */

/**
 * Stunden bei abgebrochener Mission: Normale Zeit = geplante Dauer wie ohne Abbruch; Keine Zeit = nichts;
 * Anteilig = gespielte Zeit bis zum Abbruch; Nur Kern-Infanterie = gespielte Zeit, für alle im Bereich KI.
 */
export const ABORT_HOURS = [
  { key: 'normal', label: 'Normale Zeit', hint: 'Volle geplante Missionszeit, als wäre die Mission regulär zu Ende gegangen.' },
  { key: 'none', label: 'Keine Zeit', hint: 'Niemand erhält Einsatz- oder Ausbildungszeit für diese Mission.' },
  { key: 'partial', label: 'Anteilig', hint: 'Nur die gespielte Zeit bis zum Abbruch, im Bereich des jeweiligen Slots.' },
  { key: 'core_inf', label: 'Nur Kern-Infanterie', hint: 'Die gespielte Zeit bis zum Abbruch, für alle im Bereich Kern-Infanterie statt im Slot-Bereich.' },
] as const
export type AbortHours = typeof ABORT_HOURS[number]['key']

export function abortHoursLabel(k: string | null | undefined): string {
  return ABORT_HOURS.find(x => x.key === k)?.label ?? ''
}

/** Welche Stundenregeln es je Art gibt: Offduty schreibt ohnehin nichts gut, Ausbildung kennt kein „Nur KI“ */
export function abortHoursFor(type: EventType): readonly (typeof ABORT_HOURS[number])[] {
  if (type === 'off_duty') return []
  return type === 'training' ? ABORT_HOURS.filter(x => x.key !== 'core_inf') : ABORT_HOURS
}

/** Darf die Mission jetzt beendet werden? Nur veröffentlicht, nach Beginn und vor dem geplanten Ende. */
export function canEndEarly(m: { status: string, startsAt: Date, endsAt: Date }, now: Date): boolean {
  return m.status === 'published' && now.getTime() >= m.startsAt.getTime() && now.getTime() < m.endsAt.getTime()
}

/** Ende auf die volle Minute abgerundet (AAR rechnet in HH:MM) */
export function endInstant(now: Date): Date {
  return new Date(Math.floor(now.getTime() / 60_000) * 60_000)
}

/**
 * Vorschlag für „Ende“ im AAR: bei „Normale Zeit“ das geplante Ende, sonst das tatsächliche Ende
 * (vorzeitig beendet oder abgebrochen); ohne vorzeitiges Ende einfach das Missionsende.
 */
export function aarDefaultEnd(m: { endsAt: Date, plannedEndsAt: Date | null }, abort: AbortHours | null): Date {
  return abort === 'normal' && m.plannedEndsAt ? m.plannedEndsAt : m.endsAt
}

/** Frist 24 h nach Missionsende – nur Hauptevents und Manöver (AA-02) */
export const AAR_DEADLINE_HOURS = 24
export function aarHasDeadline(type: EventType): boolean {
  return type === 'main_event' || type === 'drill'
}

export function aarDeadline(type: EventType, endsAt: Date): Date | null {
  return aarHasDeadline(type) ? new Date(endsAt.getTime() + AAR_DEADLINE_HOURS * 3_600_000) : null
}

/** Zustand eines ausstehenden AAR: offen (Restzeit) oder überfällig */
export function aarDueState(type: EventType, endsAt: Date, now: Date): { due: boolean, deadline: Date | null, overdue: boolean, msLeft: number | null } {
  const due = now.getTime() >= endsAt.getTime()
  const deadline = aarDeadline(type, endsAt)
  const overdue = due && !!deadline && now.getTime() > deadline.getTime()
  return { due, deadline, overdue, msLeft: due && deadline ? deadline.getTime() - now.getTime() : null }
}

/** Faktor auf die Missionszeit: über 0 bis 5, sonst (ungültig, leer) 1 (AA-08) */
export function factorOf(v: string | number | null | undefined): number {
  const f = typeof v === 'number' ? v : Number.parseFloat(String(v ?? '1').replace(',', '.'))
  return f > 0 && f <= 5 ? f : 1
}

/** Ist die Eingabe ein gültiger Faktor? (für den Hinweis „Faktor ungültig – es wird 1 verwendet“) */
export function factorValid(v: string | number | null | undefined): boolean {
  const f = typeof v === 'number' ? v : Number.parseFloat(String(v ?? '').replace(',', '.'))
  return f > 0 && f <= 5
}

const minutes = (s: string | null | undefined): number | null => {
  if (!s) return null
  const t = parseTime(s)
  return t ? t.hour * 60 + t.minute : null
}

const round2 = (n: number) => Math.round(n * 100) / 100

/**
 * Anteilige Einsatzzeit: Überschneidung von [kam, ging] mit [Beginn, Ende] × Faktor, auf 0,01 h gerundet.
 * Ende vor oder gleich Beginn heißt: Ende am nächsten Tag (AA-10). Kommen/Gehen mehr als 3 h vor dem Beginn
 * liegen ebenfalls am nächsten Tag (z. B. Beginn 21:00, gegangen 00:30). Leer = ab Beginn bzw. bis Ende.
 */
export function partCredit(start: string, end: string, from: string | null | undefined, to: string | null | undefined, factor = 1): number {
  const s = minutes(start)
  let e = minutes(end)
  if (s == null || e == null) return 0
  if (e <= s) e += 1440
  const norm = (x: string | null | undefined) => {
    const m = minutes(x)
    if (m == null) return null
    return m < s - 180 ? m + 1440 : m
  }
  let f = norm(from) ?? s
  let t = norm(to) ?? e
  f = Math.max(f, s)
  t = Math.min(t, e)
  return round2(Math.max(0, t - f) / 60 * factor)
}

/** Dauer der Mission in Stunden (über Mitternacht korrekt), ohne Faktor */
export function aarDuration(start: string, end: string): number {
  return partCredit(start, end, null, null, 1)
}

/**
 * Gutschrift je Art (AA-14): Hauptevent und Manöver → Einsatzzeit (Dauer × Faktor);
 * Ausbildung → Ausbildungszeit (Dauer × Faktor), keine Einsatzzeit; Offduty → nichts, außer gewertet (AA-15).
 * Abgebrochen mit „Keine Zeit“ → nichts. Die übrigen Regeln wirken über Ende (Vorschlag) und Bereich.
 */
export function aarCredit(type: EventType, start: string, end: string, factor: string | number | null | undefined, offDutyCounted = false, abort: AbortHours | null = null) {
  const fac = (type === 'off_duty' && !offDutyCounted) || abort === 'none' ? 0 : factorOf(factor)
  const credit = partCredit(start, end, null, null, fac)
  return {
    factor: fac,
    duration: aarDuration(start, end),
    /** Pro Teilnehmer bei voller Zeit */
    credit,
    /** Was auf die Einsatzzeit geht (Ausbildung: 0) */
    operationCredit: type === 'training' ? 0 : credit,
    trainingCredit: type === 'training' ? credit : 0,
  }
}

/** Zeitpunkte der Mission aus Kalendertag (Berlin) und „HH:MM“; Ende ≤ Beginn → nächster Tag (AA-10) */
export function aarWindow(day: string, start: string, end: string): { startsAt: Date, endsAt: Date } {
  const d = parseIsoDate(day)
  const s = parseTime(start)
  const e = parseTime(end)
  if (!d || !s || !e) throw new RangeError('Beginn und Ende bitte als Uhrzeit eintragen.')
  const startsAt = fromBerlin({ ...d, ...s })
  let endsAt = fromBerlin({ ...d, ...e })
  if (endsAt.getTime() <= startsAt.getTime()) {
    const next = new Date(Date.UTC(d.year, d.month - 1, d.day + 1))
    endsAt = fromBerlin({ year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate(), ...e })
  }
  return { startsAt, endsAt }
}

/** Kommen/Gehen als Zeitpunkt (für die Datenbank), bezogen auf den Missionsbeginn */
export function attendanceInstant(day: string, start: string, hm: string | null | undefined): Date | null {
  if (!hm || !parseTime(hm)) return null
  const s = minutes(start)!
  const m = minutes(hm)!
  const d = parseIsoDate(day)!
  const plus = m < s - 180 ? 1 : 0
  const dd = new Date(Date.UTC(d.year, d.month - 1, d.day + plus))
  const t = parseTime(hm)!
  return fromBerlin({ year: dd.getUTCFullYear(), month: dd.getUTCMonth() + 1, day: dd.getUTCDate(), ...t })
}

/* ------------------------------------------------------------------ Fehlen */

export type AbsenceStatus = 'unexcused' | 'excused' | 'open'
export const ABSENCE_LABELS: Record<AbsenceStatus, string> = { unexcused: 'Unentschuldigt', excused: 'Entschuldigt', open: 'Abmeldung offen' }

export interface DrillCandidate {
  memberId: number
  /** Anwärter und Reservisten sind vom Manöver befreit */
  exempt: boolean
  /** Rückmeldung zur Mission */
  signup: 'yes' | 'later' | 'no' | 'reserve' | 'leave' | null
  comment: string
  /** Bestätigter Urlaub am Missionstag */
  onLeave: boolean
  /** Abmeldung vom Manöver: Stand der Bestätigung */
  request: { status: 'pending' | 'approved' | 'rejected', decisionReason: string } | null
}

export interface AbsenteeDefault {
  memberId: number
  kind: 'slot' | 'drill'
  status: AbsenceStatus
  reason: string
  /** Erläuterung für die Liste („Geslottet als Alpha – Sanitäter“, „Manöver-Pflicht · Urlaub“) */
  info: string
  roleId: number | null
  roleLabel: string
}

/**
 * Vorschlag „Fehlen“ beim AAR (AA-17, AA-18): Wer geslottet war und nicht erscheint, fehlt unentschuldigt.
 * Beim Manöver zusätzlich jedes Mitglied außer Anwärtern und Reservisten: Urlaub oder bestätigte Abmeldung
 * mit Grund → entschuldigt; unbestätigte Abmeldung → „Abmeldung offen“; abgelehnt, ohne Grund oder ohne
 * Rückmeldung → unentschuldigt.
 */
export function aarAbsentees(input: {
  type: EventType
  present: ReadonlySet<number>
  planned: readonly { memberId: number, roleId: number | null, roleLabel: string }[]
  members: readonly DrillCandidate[]
}): AbsenteeDefault[] {
  const out: AbsenteeDefault[] = []
  const seen = new Set<number>()
  for (const p of input.planned) {
    if (input.present.has(p.memberId) || seen.has(p.memberId)) continue
    seen.add(p.memberId)
    out.push({ memberId: p.memberId, kind: 'slot', status: 'unexcused', reason: '', info: `Geslottet als ${p.roleLabel || '—'}`, roleId: p.roleId, roleLabel: p.roleLabel })
  }
  if (input.type !== 'drill') return out
  for (const m of input.members) {
    if (input.present.has(m.memberId) || seen.has(m.memberId) || m.exempt) continue
    seen.add(m.memberId)
    const c = m.comment.trim()
    let status: AbsenceStatus = 'unexcused'
    let reason = ''
    let info: string
    if (m.onLeave || m.signup === 'leave') {
      status = 'excused'
      reason = `Urlaub${c ? ` – ${c}` : ''}`
      info = 'Urlaub'
    }
    else if (m.signup === 'no' && c) {
      if (m.request?.status === 'approved') {
        status = 'excused'
        reason = c
        info = 'Abmeldung bestätigt'
      }
      else if (m.request?.status === 'rejected') {
        reason = `Abmeldung abgelehnt${m.request.decisionReason ? `: ${m.request.decisionReason}` : ''}`
        info = 'Abmeldung abgelehnt'
      }
      else {
        status = 'open'
        reason = c
        info = 'Abmeldung noch nicht bestätigt'
      }
    }
    else {
      info = m.signup === 'no'
        ? 'Nein ohne Grund'
        : m.signup === 'yes'
          ? 'zugesagt, nicht erschienen'
          : m.signup === 'later'
            ? '„Später“, nicht erschienen'
            : m.signup === 'reserve' ? 'Reserve, nicht erschienen' : 'keine Rückmeldung'
    }
    out.push({ memberId: m.memberId, kind: 'drill', status, reason, info: `Manöver-Pflicht · ${info}`, roleId: null, roleLabel: '' })
  }
  return out
}

/* ------------------------------------------------------------------ Pflicht-Feedback */

/** Eigenes Feedback ist bis 23:59 Uhr am n-ten Tag nach dem Event bearbeitbar (FB-05) */
export const FEEDBACK_EDIT_DAYS = 7
export function feedbackEditUntil(eventDay: string, days = FEEDBACK_EDIT_DAYS): Date {
  const d = parseIsoDate(eventDay)
  if (!d) throw new RangeError(`Ungültiges Datum: ${eventDay}`)
  const last = new Date(Date.UTC(d.year, d.month - 1, d.day + days))
  return new Date(fromBerlin({ year: last.getUTCFullYear(), month: last.getUTCMonth() + 1, day: last.getUTCDate(), hour: 23, minute: 59 }).getTime() + 59_999)
}

export function feedbackEditable(eventDay: string, now: Date, days = FEEDBACK_EDIT_DAYS): boolean {
  return now.getTime() <= feedbackEditUntil(eventDay, days).getTime()
}

/**
 * Werden die Stunden einer Teilnahme zurückgehalten? (AA-16, FB-04) Ja, solange der AAR Feedback verlangt,
 * die Person noch keins abgegeben hat und es überhaupt eine Gutschrift gibt.
 */
export function hoursHeld(p: { feedbackRequired: boolean, submitted: boolean, credit: number }): boolean {
  return p.feedbackRequired && !p.submitted && p.credit > 0
}

export interface FeedbackRatings { mission: number | null, zeus: number | null, team: number | null, lead: number | null }

/** Pflichtfelder: 4 Bewertungen 1–5, „Zeus“ entfällt für den Zeus selbst (FB-02) */
export function missingRatings(r: FeedbackRatings, asZeus: boolean): string[] {
  const ok = (v: number | null) => v != null && Number.isInteger(v) && v >= 1 && v <= 5
  const miss: string[] = []
  if (!ok(r.mission)) miss.push('Mission')
  if (!asZeus && !ok(r.zeus)) miss.push('Zeus')
  if (!ok(r.team)) miss.push('Team')
  if (!ok(r.lead)) miss.push('Teamleitung')
  return miss
}

/** Anonyme Auswertung: Durchschnitte (eine Nachkommastelle), Anzahl, Stimmen (FB-06) */
export function feedbackSummary(list: readonly { ratingMission: number, ratingZeus: number | null, ratingTeam: number, ratingLead: number, bestMemberId: number | null, worstMemberId: number | null }[]) {
  const avg = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x != null)
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : null
  }
  const votes = (ids: (number | null)[]) => {
    const m = new Map<number, number>()
    for (const id of ids) if (id) m.set(id, (m.get(id) ?? 0) + 1)
    return [...m.entries()].map(([memberId, n]) => ({ memberId, n })).sort((a, b) => b.n - a.n || a.memberId - b.memberId)
  }
  return {
    count: list.length,
    avg: {
      mission: avg(list.map(x => x.ratingMission)),
      zeus: avg(list.map(x => x.ratingZeus)),
      team: avg(list.map(x => x.ratingTeam)),
      lead: avg(list.map(x => x.ratingLead)),
    },
    best: votes(list.map(x => x.bestMemberId)),
    worst: votes(list.map(x => x.worstMemberId)),
  }
}

/** Kalendertag (Berlin) des Missionsbeginns */
export function eventDay(startsAt: Date): string {
  return berlinDate(startsAt)
}

/** „4,5 h“ */
export function fmtHours(n: number): string {
  return `${(Math.round(n * 100) / 100).toString().replace('.', ',')} h`
}

/**
 * 01 Dashboard: Aufgaben-Karten, die nicht schon eine eigene Quelle haben (Markup aus Panel.dc.html, „01 DASHBOARD“).
 * Offene Genehmigungen (DB-08), eigene wartende und zurückgegebene Missionen (DB-07), Manöver-Abmeldungen zum
 * Bestätigen (DB-09, DB-16), offene Löschaufträge für Superuser (DB-13), Terminanfragen von Anwärtern und der letzte Einsatz mit AAR (DB-04).
 * Dazu neues Feedback an die Person, bis sie es als gelesen markiert, und Rückfragen zu eigenen Tickets (Feedback & Wünsche).
 * Jede Liste ist leer, wenn das Recht fehlt (DB-14); die Karten erscheinen nur mit Inhalt.
 */
import { and, asc, count, desc, eq, gt, inArray, isNull, or, schema as s } from '@eudef/db'
import { addMonths, berlinDate } from '@eudef/domain'
import { openInterviewCount } from './interviews.ts'
import { loadMaster, loadMissionState, memberNames, missionPending } from './mission-data.ts'
import { unreadFeedback } from './feedback-admin.ts'
import { pendingFactorRequests } from './aar-factor.ts'
import { waitingWishes } from './portal-wishes.ts'
import type { Db } from './people.ts'

export interface DashboardViewer {
  memberId: number
  permissions: readonly string[]
  isSuperuser: boolean
}

const dayFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
/** „Sa 05.12.2026“ wie in der Demo */
const dayLabel = (d: Date | string) => dayFmt.format(typeof d === 'string' ? new Date(`${d}T12:00:00Z`) : d).replace(',', '')
const shortFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' })
const shortDay = (d: Date) => shortFmt.format(d)

export async function dashboardTasks(db: Db, v: DashboardViewer, now = new Date()) {
  const can = (key: string) => v.permissions.includes(key)
  const missions = await db.select({
    id: s.mission.id,
    title: s.mission.title,
    status: s.mission.status,
    startsAt: s.mission.startsAt,
    createdById: s.mission.createdById,
    changedById: s.mission.changedById,
    approvalNote: s.mission.approvalNote,
  }).from(s.mission)
    .where(and(inArray(s.mission.status, ['published', 'pending_approval', 'rejected'])))
    .orderBy(asc(s.mission.startsAt))
  // Nur Missionen, die noch nicht vorbei sind, warten auf eine Genehmigung
  const open = missions.filter(m => m.startsAt > now || m.status !== 'published')

  const master = await loadMaster(db)
  const pendingOf = new Map<number, number>()
  for (const m of open.filter(x => x.status !== 'rejected')) {
    if (m.status === 'published' && m.startsAt <= now) continue
    const st = await loadMissionState(db, m.id)
    if (!st) continue
    const ps = missionPending(st, master)
    if (ps.pending || m.status === 'pending_approval') pendingOf.set(m.id, ps.fresh.length)
  }
  const names = await memberNames(db, open.flatMap(m => [m.createdById, m.changedById]).filter((x): x is number => x != null))

  /* DB-08 Offene Genehmigungen */
  const approvals = can('mission.approve')
    ? open.filter(m => pendingOf.has(m.id)).map((m) => {
        const n = pendingOf.get(m.id) ?? 0
        const by = m.changedById && m.changedById !== m.createdById ? `von ${names.get(m.changedById) ?? '—'} geändert` : `von ${names.get(m.createdById ?? 0) ?? '—'} erstellt`
        return { id: m.id, title: m.title, date: dayLabel(m.startsAt), by, count: n === 1 ? '1 Punkt' : `${n} Punkte`, note: m.approvalNote }
      })
    : []

  /* WUN-47: Faktor im AAR wartet auf Genehmigung („Alle Missionen verwalten“) */
  const factorRequests = can('mission.manage')
    ? (await pendingFactorRequests(db)).map(r => ({ ...r, date: dayLabel(r.date) }))
    : []

  /* DB-07 Eigene Missionen: warten auf Genehmigung oder wurden zurückgegeben */
  const waiting = open.filter(m => pendingOf.has(m.id) && (m.createdById === v.memberId || m.changedById === v.memberId))
    .map(m => ({ id: m.id, title: m.title, date: dayLabel(m.startsAt) }))
  const mineRejected = open.filter(m => m.status === 'rejected' && m.createdById === v.memberId)
  const returned = []
  for (const m of mineRejected) {
    const [r] = await db.select({ reason: s.missionRejection.reason, at: s.missionRejection.rejectedAt, by: s.member.callsign, seenAt: s.missionRejection.seenAt })
      .from(s.missionRejection).leftJoin(s.member, eq(s.member.id, s.missionRejection.rejectedById))
      .where(eq(s.missionRejection.missionId, m.id)).orderBy(desc(s.missionRejection.id)).limit(1)
    if (!r || r.seenAt) continue
    returned.push({ id: m.id, title: m.title, date: dayLabel(m.startsAt), reason: `„${r.reason}“ – ${r.by ?? '—'}, ${shortDay(r.at)}` })
  }

  /* DB-09 Manöver-Abmeldungen bestätigen (alle offenen, auch nach dem Manöver) */
  const absences = can('signup.offConfirm')
    ? await (async () => {
        const rows = await db.select({
          missionId: s.drillAbsenceRequest.missionId,
          memberId: s.drillAbsenceRequest.memberId,
          reason: s.drillAbsenceRequest.reason,
          requestedById: s.drillAbsenceRequest.requestedById,
          requestedAt: s.drillAbsenceRequest.requestedAt,
          title: s.mission.title,
          startsAt: s.mission.startsAt,
          name: s.member.callsign,
        }).from(s.drillAbsenceRequest)
          .innerJoin(s.mission, eq(s.mission.id, s.drillAbsenceRequest.missionId))
          .innerJoin(s.member, eq(s.member.id, s.drillAbsenceRequest.memberId))
          .where(eq(s.drillAbsenceRequest.status, 'pending'))
          .orderBy(asc(s.mission.startsAt), asc(s.member.callsign))
        const by = await memberNames(db, rows.map(r => r.requestedById).filter((x): x is number => x != null))
        return rows.map(r => ({
          missionId: r.missionId,
          memberId: r.memberId,
          name: r.name,
          why: r.reason.trim() || '(kein Grund)',
          mission: `${r.title} · ${dayLabel(r.startsAt)}`,
          by: r.requestedById && r.requestedById !== r.memberId
            ? `abgemeldet durch ${by.get(r.requestedById) ?? '—'} am ${shortDay(r.requestedAt)}`
            : `selbst abgemeldet am ${shortDay(r.requestedAt)}`,
        }))
      })()
    : []

  /* DB-13 Offene Löschaufträge (nur Superuser) */
  const deletions = v.isSuperuser
    ? await (async () => {
        const rows = await db.select({ at: s.deletionRequest.requestedAt }).from(s.deletionRequest).where(eq(s.deletionRequest.status, 'open'))
        const today = berlinDate(now)
        return { count: rows.length, overdue: rows.filter(r => addMonths(berlinDate(r.at), 1) < today).length }
      })()
    : { count: 0, overdue: 0 }

  /* Gesprächstermine: offene Anfragen von Anwärtern und der nächste eigene Termin */
  const interviews = can('member.onboard')
    ? await (async () => {
        const [next] = await db.select({ at: s.interviewRequest.scheduledAt, name: s.interviewRequest.discordName }).from(s.interviewRequest)
          .where(and(eq(s.interviewRequest.status, 'scheduled'), eq(s.interviewRequest.interviewerId, v.memberId), gt(s.interviewRequest.scheduledAt, now)))
          .orderBy(asc(s.interviewRequest.scheduledAt)).limit(1)
        return { open: await openInterviewCount(db, now), next: next?.at ? { at: next.at.toISOString(), name: next.name } : null }
      })()
    : { open: 0, next: null }

  /* DB-04 Letzter Einsatz · AAR */
  const [last] = await db.select({ id: s.operation.id, title: s.operation.title, date: s.operation.date, map: s.operation.mapName })
    .from(s.operation).leftJoin(s.aar, eq(s.aar.operationId, s.operation.id))
    .where(or(isNull(s.aar.id), eq(s.aar.status, 'final')))
    .orderBy(desc(s.operation.date), desc(s.operation.id)).limit(1)
  const lastAar = last
    ? {
        id: last.id,
        title: last.title,
        date: dayLabel(last.date),
        map: last.map || '–',
        count: (await db.select({ n: count() }).from(s.participation).where(eq(s.participation.operationId, last.id)))[0]?.n ?? 0,
      }
    : null

  /* Erhaltenes Feedback: einmal zeigen, bis die Person es als gelesen markiert */
  const feedback = (await unreadFeedback(db, v.memberId)).map(({ at, ...f }) => ({ ...f, date: shortDay(at) }))

  /* Rückfragen zu eigenen Tickets (Warte-Stand im Ticket-Workflow) */
  const ticketQuestions = await waitingWishes(db, v.memberId)

  return { approvals, factorRequests, waiting, returned, absences, deletions, interviews, lastAar, feedback, ticketQuestions }
}

export type DashboardTasks = Awaited<ReturnType<typeof dashboardTasks>>

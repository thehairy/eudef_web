/**
 * 01 Dashboard, oberer Teil „Rückblick“: was seit dem letzten Besuch in der Einheit passiert ist und die eigenen
 * Zahlen der letzten 30 Tage. Die Grenze „seit deinem letzten Besuch“ (Regeln in @eudef/domain dashboard.ts) liegt
 * in member_presence und wird bei jedem Aufruf fortgeschrieben.
 *
 * Quellen: Beförderungen und Eintritte aus der Dienstakte (nur im Portal angelegt, ohne Begründung), veröffentlichte
 * AARs, neu veröffentlichte Missionen, erreichte Meilensteine, neue Modset-Versionen und Changelog-Einträge.
 * Degradierungen, Sanktionen und Entlassungen erscheinen bewusst nicht.
 */
import { and, eq, gte, inArray, isNull, ne, schema as s, sql } from '@eudef/db'
import { addDays, berlinDate, recapWindow } from '@eudef/domain'
import { lastWeekPick } from './gallery.ts'
import { type Db, loadRanks } from './people.ts'

export type RecapKind = 'promotion' | 'join' | 'aar' | 'mission' | 'milestone' | 'modset' | 'changelog'

export interface RecapItem {
  kind: RecapKind
  text: string
  at: Date
  /** Portal-Pfad zum Nachlesen */
  to: string | null
  /** Neu seit dem letzten Besuch */
  fresh: boolean
}

/** Ältere Einträge, die den Rückblick auffüllen, wenn seit dem letzten Besuch wenig passiert ist */
const FILL_DAYS = 14
const FILL_TO = 4
const MAX_ITEMS = 12

const dayFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit' })
const dayLabel = (d: Date) => dayFmt.format(d).replace(',', '')

/** Ereignisse ab `from`, neueste zuerst */
export async function recapItems(db: Db, from: Date): Promise<Omit<RecapItem, 'fresh'>[]> {
  const ranks = await loadRanks(db)
  const [records, aars, missions, milestones, modsets, changes] = await Promise.all([
    db.select({ kind: s.recordEntry.kind, at: s.recordEntry.createdAt, id: s.member.id, callsign: s.member.callsign, rankId: s.member.rankId })
      .from(s.recordEntry).innerJoin(s.member, eq(s.member.id, s.recordEntry.memberId))
      .where(and(inArray(s.recordEntry.kind, ['BEFÖRDERUNG', 'EINTRITT']), isNull(s.recordEntry.importRef), gte(s.recordEntry.createdAt, from), isNull(s.member.dischargedOn), eq(s.member.kind, 'person'))),
    db.select({ at: s.aar.finalizedAt, id: s.operation.id, title: s.operation.title })
      .from(s.aar).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
      .where(and(eq(s.aar.status, 'final'), gte(s.aar.finalizedAt, from))),
    db.select({ at: s.mission.publishedAt, id: s.mission.id, title: s.mission.title, startsAt: s.mission.startsAt })
      .from(s.mission).where(and(eq(s.mission.status, 'published'), gte(s.mission.publishedAt, from))),
    db.select({ at: s.memberMilestone.createdAt, id: s.member.id, callsign: s.member.callsign, name: s.milestone.name })
      .from(s.memberMilestone).innerJoin(s.member, eq(s.member.id, s.memberMilestone.memberId)).innerJoin(s.milestone, eq(s.milestone.id, s.memberMilestone.milestoneId))
      .where(and(gte(s.memberMilestone.createdAt, from), isNull(s.member.dischargedOn))),
    db.select({ at: s.modsetVersion.createdAt, version: s.modsetVersion.version }).from(s.modsetVersion).where(gte(s.modsetVersion.createdAt, from)),
    db.select({ at: s.changelogEntry.createdAt, title: s.changelogEntry.title }).from(s.changelogEntry).where(gte(s.changelogEntry.createdAt, from)),
  ])
  const items: Omit<RecapItem, 'fresh'>[] = [
    ...records.map(r => r.kind === 'BEFÖRDERUNG'
      ? { kind: 'promotion' as const, at: r.at, to: `/portal/mitglieder/${r.id}`, text: `${r.callsign} ist jetzt ${(r.rankId ? ranks.byId.get(r.rankId)?.name : null) ?? 'befördert'}` }
      : { kind: 'join' as const, at: r.at, to: `/portal/mitglieder/${r.id}`, text: `Willkommen, ${r.callsign}` }),
    ...aars.map(a => ({ kind: 'aar' as const, at: a.at!, to: `/portal/einsaetze/${a.id}`, text: `AAR zu ${a.title} veröffentlicht` })),
    ...missions.map(m => ({ kind: 'mission' as const, at: m.at!, to: `/portal/missionen/${m.id}`, text: `Neue Mission: ${m.title} (${dayLabel(m.startsAt)})` })),
    ...milestones.map(m => ({ kind: 'milestone' as const, at: m.at, to: `/portal/mitglieder/${m.id}`, text: `${m.callsign}: Meilenstein „${m.name}“` })),
    ...modsets.map(m => ({ kind: 'modset' as const, at: m.at, to: '/portal/modset', text: `Modset ${m.version} veröffentlicht` })),
    ...changes.map(c => ({ kind: 'changelog' as const, at: c.at, to: '/portal/changelog', text: `Neu im Portal: ${c.title}` })),
  ]
  return items.sort((a, b) => b.at.getTime() - a.at.getTime())
}

/** Rückblick für ein Mitglied; schreibt den Besuch fort (nicht mit `readOnly`, 08 Als Mitglied ansehen) */
export async function dashboardRecap(db: Db, memberId: number, now = new Date(), opts: { readOnly?: boolean } = {}) {
  const [marks] = await db.select({ seenAt: s.memberPresence.dashboardSeenAt, since: s.memberPresence.dashboardSince })
    .from(s.memberPresence).where(eq(s.memberPresence.memberId, memberId))
  const win = recapWindow({ seenAt: marks?.seenAt ?? null, since: marks?.since ?? null }, now)
  if (!opts.readOnly) {
    await db.insert(s.memberPresence)
      .values({ memberId, lastSeenAt: now, dashboardSeenAt: win.next.seenAt, dashboardSince: win.next.since })
      .onDuplicateKeyUpdate({ set: { dashboardSeenAt: win.next.seenAt, dashboardSince: win.next.since } })
  }

  const fillFrom = new Date(now.getTime() - FILL_DAYS * 864e5)
  const all = await recapItems(db, win.since < fillFrom ? win.since : fillFrom)
  const fresh = all.filter(i => i.at >= win.since).slice(0, MAX_ITEMS).map(i => ({ ...i, fresh: true }))
  const older = all.filter(i => i.at < win.since).slice(0, Math.max(0, FILL_TO - fresh.length)).map(i => ({ ...i, fresh: false }))

  return {
    since: win.since,
    firstVisit: win.firstVisit,
    freshCount: fresh.length,
    items: [...fresh, ...older],
    me: await ownNumbers(db, memberId, now),
    /** Einsatz-Galerie: Bild der letzten Woche (meiste Stimmen) */
    galleryWeek: await lastWeekPick(db, now),
  }
}

/** Eigene Zahlen: Einsätze und Einsatzstunden der letzten 30 Tage, erhaltenes Feedback, Stunden je Woche (10 Wochen) */
export async function ownNumbers(db: Db, memberId: number, now = new Date()) {
  const today = berlinDate(now)
  const weeks = 10
  // Montag der aktuellen Woche (Berlin), davon zehn Wochen zurück
  const dow = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7
  const monday = addDays(today, -dow)
  const first = addDays(monday, -7 * (weeks - 1))
  const from30 = addDays(today, -29)
  const rows = await db.select({
    date: s.operation.date,
    hours: sql<number>`COALESCE(${s.participation.creditHours}, ${s.operation.creditHours})`.mapWith(Number),
  }).from(s.participation).innerJoin(s.operation, eq(s.operation.id, s.participation.operationId))
    .where(and(eq(s.participation.memberId, memberId), gte(s.operation.date, first < from30 ? first : from30), ne(s.operation.type, 'training')))
  const [fb] = await db.select({ n: sql<number>`COUNT(*)`.mapWith(Number) }).from(s.personFeedback)
    .where(and(eq(s.personFeedback.toMemberId, memberId), gte(s.personFeedback.at, new Date(now.getTime() - 30 * 864e5))))
  const last30 = rows.filter(r => r.date >= from30)
  const perWeek = Array.from({ length: weeks }, () => 0)
  for (const r of rows) {
    if (r.date < first) continue
    const i = Math.floor((Date.parse(`${r.date}T12:00:00Z`) - Date.parse(`${first}T12:00:00Z`)) / (7 * 864e5))
    if (i >= 0 && i < weeks) perWeek[i]! += r.hours
  }
  return {
    operations: last30.length,
    hours: Math.round(last30.reduce((a, r) => a + r.hours, 0) * 10) / 10,
    feedback: fb?.n ?? 0,
    perWeek: perWeek.map(h => Math.round(h * 10) / 10),
  }
}

export type DashboardRecap = Awaited<ReturnType<typeof dashboardRecap>>

/**
 * Datenschutz (Phase 8): DSGVO-Auskunft (DS-03), Löschaufträge (DS-04, DS-05), Löschung mit Platzhalter
 * (DS-06 bis DS-08), automatische Löschung 12 Monate nach dem Austritt (DS-12) und Löschfristen für IP-Adressen (DS-02).
 * Ohne Nitro-Abhängigkeiten, damit Vitest es gegen MySQL prüfen kann.
 */
import { and, asc, desc, eq, getTableConfig, inArray, isNotNull, lt, lte, or, schema as s, sql, type Database } from '@eudef/db'
import {
  answerText, berlinDate, deletedAlias, deletionDueOn, FORMER_MEMBER_ALIAS, formerMemberPurgeOn, ipCutoff, mentionsName, replaceName,
  replaceNameDeep, snippetAround, wishClientSummary, wishKey,
} from '@eudef/domain'
import { galleryPrivacyRows, purgeMemberGallery, uploadCount } from './gallery.ts'
import { ServiceError } from './member-admin.ts'
import { presenceOfMember } from './presence-live.ts'
import type { Db } from './people.ts'
import { WISH_KIND_LABEL, WISH_STATUS_LABEL } from './portal-wishes.ts'

const tsFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' })
const dFmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' })
const ts = (d: Date | null | undefined) => (d ? `${tsFmt.format(d)} Uhr` : '—')
const dd = (d: Date | string | null | undefined) => (d ? dFmt.format(typeof d === 'string' ? new Date(`${d}T12:00:00Z`) : d) : '—')
const h = (n: number | string | null | undefined) => `${String(Math.round(Number(n ?? 0) * 100) / 100).replace('.', ',')} h`

/* ------------------------------------------------------------------ DSGVO-Auskunft (DS-03) */

export interface ReportSection { title: string, note: string, count: number, rows: { k: string, v: string }[] }
export interface PrivacyReport { name: string, at: string, sections: ReportSection[], total: number }

const SIGNUP_LABEL: Record<string, string> = { yes: 'Ja', later: 'Später', no: 'Nein', reserve: 'Reserve', leave: 'Urlaub' }
const STATUS_LABEL: Record<string, string> = {
  pending: 'offen', approved: 'bestätigt', rejected: 'abgelehnt', planned: 'vorgemerkt', pronounced: 'ausgesprochen', withdrawn: 'zurückgezogen',
  open: 'offen', done: 'durchgeführt', unexcused: 'unentschuldigt', excused: 'entschuldigt',
}
const label = (k: string | null | undefined) => (k ? STATUS_LABEL[k] ?? k : '—')

/**
 * Alle personenbezogenen Daten, die das Portal zu einem Mitglied speichert, in Abschnitten wie die Demo (`gdprReport`).
 * Abweichung: Feedback an die Person steht ohne Absender (DS-09, Rechte Dritter).
 */
const PROVIDER_LABEL: Record<typeof s.externalIdentity.$inferSelect['provider'], string> = { discord: 'Discord', teamspeak: 'TeamSpeak', steam: 'Steam' }

export async function privacyReport(db: Db, memberId: number, now = new Date()): Promise<PrivacyReport> {
  const [m] = await db.select({
    callsign: s.member.callsign, joinedOn: s.member.joinedOn, lastActiveOn: s.member.lastActiveOn, lastPromotionOn: s.member.lastPromotionOn,
    dischargedOn: s.member.dischargedOn, dischargeReason: s.member.dischargeReason, isSuperuser: s.member.isSuperuser,
    rank: s.rank.name, career: s.career.name, oe: s.orgUnit.name,
  }).from(s.member)
    .leftJoin(s.rank, eq(s.rank.id, s.member.rankId))
    .leftJoin(s.career, eq(s.career.id, s.member.careerId))
    .leftJoin(s.orgUnit, eq(s.orgUnit.id, s.member.orgUnitId))
    .where(eq(s.member.id, memberId))
  if (!m) throw new ServiceError('Mitglied nicht gefunden.', 404)
  const sections: ReportSection[] = []
  const add = (title: string, rows: [string, string][], note = '') => sections.push({ title, note, count: rows.length, rows: rows.map(([k, v]) => ({ k, v })) })
  const names = async (ids: (number | null)[]) => {
    const u = [...new Set(ids.filter((x): x is number => x != null))]
    if (!u.length) return new Map<number, string>()
    return new Map((await db.select({ id: s.member.id, c: s.member.callsign }).from(s.member).where(inArray(s.member.id, u))).map(r => [r.id, r.c]))
  }
  const areas = new Map((await db.select({ id: s.area.id, name: s.area.name }).from(s.area)).map(a => [a.id, a.name]))
  const roles = new Map((await db.select({ id: s.role.id, name: s.role.name }).from(s.role)).map(a => [a.id, a.name]))
  const ranks = new Map((await db.select({ id: s.rank.id, name: s.rank.name }).from(s.rank)).map(a => [a.id, a.name]))

  /* Konto & Anmeldung */
  const ids = await db.select().from(s.externalIdentity).where(eq(s.externalIdentity.memberId, memberId))
  const discordIds = ids.filter(i => i.provider === 'discord').map(i => i.externalId)
  const accounts = discordIds.length ? await db.select().from(s.discordAccount).where(inArray(s.discordAccount.discordId, discordIds)) : []
  const logins = await db.select().from(s.loginLog).where(eq(s.loginLog.memberId, memberId)).orderBy(desc(s.loginLog.at))
  const sessions = await db.select().from(s.session).where(eq(s.session.memberId, memberId)).orderBy(desc(s.session.lastSeenAt))
  const [presence] = await db.select().from(s.memberPresence).where(eq(s.memberPresence.memberId, memberId))
  const live = await presenceOfMember(db, memberId)
  add('Konto & Anmeldung', [
    ['Callsign', m.callsign],
    ...ids.map((i): [string, string] => [`${PROVIDER_LABEL[i.provider]}-Verknüpfung`, `${i.displayName || '—'} · ID ${i.externalId} · seit ${ts(i.linkedAt)}${i.via ? ` (${i.via})` : ''}${i.confirmedAt ? '' : ' · unbestätigt'}`]),
    ...accounts.map((a): [string, string] => ['Discord-Konto beim letzten Login', `${a.name} (@${a.username}) · auf dem Server: ${a.onServer ? 'ja' : 'nein'} · Mitglieder-Rolle: ${a.hasMemberRole ? 'ja' : 'nein'} · geprüft ${ts(a.checkedAt)}`]),
    ['E-Mail-Adresse', 'wird nicht erhoben'],
    ['Avatar', 'von Discord, nicht gespeichert'],
    ...sessions.map((x): [string, string] => [`Sitzung seit ${ts(x.createdAt)}`, `${x.device || 'unbekanntes Gerät'}${x.ip ? ` · IP ${x.ip}` : ''} · zuletzt ${ts(x.lastSeenAt)}${x.revokedAt ? ' · beendet' : x.expiresAt < now ? ' · abgelaufen' : ''}`]),
    ...live.clients.map((c): [string, string] => [`Offenes Portal-Fenster seit ${ts(c.startedAt)}`, `${c.device} · ${c.browser || '—'} · ${c.os || '—'} · ${c.viewport || '—'}${c.app ? ' · App' : ''} · zuletzt ${ts(c.lastSeenAt)}${c.path ? ` · Seite ${c.path}${c.tab ? ` › ${c.tab}` : ''}` : ''}`]),
    ...live.trail.map((t): [string, string] => [`Seitenwechsel ${ts(t.at)}`, `${t.path}${t.tab ? ` › ${t.tab}` : ''}`]),
    ...(presence ? [['Online-Status', `zuletzt im Portal ${ts(presence.lastSeenAt)} · letzte Eingabe ${presence.lastActiveAt ? ts(presence.lastActiveAt) : '—'}`] as [string, string]] : []),
    ...logins.map((l): [string, string] => [`Anmeldung ${ts(l.at)}`, `${l.device || 'unbekanntes Gerät'}${l.ip ? ` · IP ${l.ip}` : ''}`]),
  ], 'Anmelde-Protokoll mit Zeit, Gerät und IP-Adresse. IP-Adressen werden nach 90 Tagen gelöscht. Offene Portal-Fenster und Seitenwechsel werden 30 Minuten nach dem letzten Lebenszeichen gelöscht.')

  /* Stammdaten */
  const posts = await db.select({ title: s.post.name, since: s.memberPost.since }).from(s.memberPost).innerJoin(s.post, eq(s.post.id, s.memberPost.postId)).where(eq(s.memberPost.memberId, memberId))
  const direct = await db.select({ name: s.permission.name }).from(s.permissionGrant).innerJoin(s.permission, eq(s.permission.id, s.permissionGrant.permissionId)).where(eq(s.permissionGrant.memberId, memberId))
  add('Stammdaten', [
    ['Rang', m.rank ?? '—'],
    ['Laufbahn', m.career ?? '—'],
    ['Dienstposten', posts.map(p => p.title + (p.since ? ` (seit ${dd(p.since)})` : '')).join(', ') || '—'],
    ['Organisationseinheit', m.oe ?? '—'],
    ['Eintritt', dd(m.joinedOn)],
    ['Letzte Beförderung', dd(m.lastPromotionOn)],
    ['Zuletzt aktiv', dd(m.lastActiveOn)],
    ['Status', m.dischargedOn ? `entlassen am ${dd(m.dischargedOn)}${m.dischargeReason ? ` – ${m.dischargeReason}` : ''}` : 'aktiv'],
    ['Superuser', m.isSuperuser ? 'ja' : 'nein'],
    ['Direkt vergebene Funktionen', direct.map(d => d.name).join(', ') || '—'],
  ])

  /* Einsätze & Zeiten */
  const parts = await db.select({
    date: s.operation.date, title: s.operation.title, role: s.participation.roleName, area: s.participation.areaId, credit: s.participation.creditHours, opCredit: s.operation.creditHours,
  }).from(s.participation).innerJoin(s.operation, eq(s.operation.id, s.participation.operationId))
    .where(eq(s.participation.memberId, memberId)).orderBy(desc(s.operation.date))
  const legacy = await db.select().from(s.legacyHours).where(eq(s.legacyHours.memberId, memberId))
  const special = await db.select().from(s.specialTime).where(eq(s.specialTime.memberId, memberId)).orderBy(desc(s.specialTime.at))
  const trainings = await db.select({ title: s.trainingBooking.title, date: s.trainingBooking.date, hours: s.trainingBooking.hours, area: s.trainingBooking.areaId })
    .from(s.trainingCredit).innerJoin(s.trainingBooking, eq(s.trainingBooking.id, s.trainingCredit.bookingId)).where(eq(s.trainingCredit.memberId, memberId))
  add('Einsätze & Zeiten', [
    ['Erfasste Einsätze', String(parts.length)],
    ...parts.map((p): [string, string] => [`Einsatz ${dd(p.date)}`, `${p.title} · ${p.role} · ${areas.get(p.area) ?? '—'} · ${h(p.credit ?? p.opCredit)}`]),
    ...trainings.map((t): [string, string] => [`Ausbildung ${dd(t.date)}`, `${t.title} · ${areas.get(t.area) ?? '—'} · ${h(t.hours)}`]),
    ...legacy.map((l): [string, string] => [`Altstunden ${areas.get(l.areaId) ?? '—'}`, h(l.hours)]),
    ...special.map((x): [string, string] => [`Besondere Zeit ${ts(x.at)}`, `${areas.get(x.areaId) ?? '—'} · ${Number(x.hours) > 0 ? '+' : ''}${h(x.hours)} · ${x.reason}`]),
  ])

  /* Dienstakte */
  const recs = await db.select().from(s.recordEntry).where(eq(s.recordEntry.memberId, memberId)).orderBy(desc(s.recordEntry.date), desc(s.recordEntry.id))
  const fixes = await db.select().from(s.recordFix).where(eq(s.recordFix.memberId, memberId)).orderBy(desc(s.recordFix.at))
  const recBy = await names([...recs.map(r => r.byId), ...fixes.map(f => f.byId)])
  add('Dienstakte', [
    ...recs.map((r): [string, string] => [`${dd(r.date)} · ${r.kind}`, `${r.text}${r.comment ? ` (${r.comment})` : ''} · ${recBy.get(r.byId ?? 0) ?? (r.byName || '—')}`]),
    ...fixes.map((f): [string, string] => [`Korrektur ${ts(f.at)}`, `${f.text} · ${recBy.get(f.byId ?? 0) ?? '—'}`]),
  ])

  /* Sanktionen & Fehlen */
  const offs = await db.select({ at: s.offenseRecord.at, name: s.offense.name, stage: s.offenseRecord.stage, reason: s.offenseRecord.reason, revokedAt: s.offenseRecord.revokedAt, decayedAt: s.offenseRecord.decayedAt })
    .from(s.offenseRecord).innerJoin(s.offense, eq(s.offense.id, s.offenseRecord.offenseId)).where(eq(s.offenseRecord.memberId, memberId)).orderBy(desc(s.offenseRecord.at))
  const manual = await db.select().from(s.sanctionManual).where(eq(s.sanctionManual.memberId, memberId)).orderBy(desc(s.sanctionManual.at))
  const locks = await db.select().from(s.rankLock).where(eq(s.rankLock.memberId, memberId))
  const resets = await db.select().from(s.sanctionReset).where(eq(s.sanctionReset.memberId, memberId))
  const abs = await db.select({ date: s.operation.date, title: s.operation.title, status: s.absence.status, reason: s.absence.reason })
    .from(s.absence).innerJoin(s.aar, eq(s.aar.id, s.absence.aarId)).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
    .where(eq(s.absence.memberId, memberId)).orderBy(desc(s.operation.date))
  const resetBy = await names(resets.map(r => r.byId))
  add('Sanktionen & Fehlen', [
    ...offs.map((o): [string, string] => [`Vergehen ${ts(o.at)}`, `${o.name} · Stufe ${o.stage}${o.reason ? ` · ${o.reason}` : ''}${o.revokedAt ? ' (zurückgenommen)' : o.decayedAt ? ' (abgebaut)' : ''}`]),
    ...manual.map((x): [string, string] => [`Sanktion ${ts(x.at)}`, `${x.reason || 'manuell'}${x.revokedAt ? ' (aufgehoben)' : ''}`]),
    ...locks.map((x): [string, string] => [`Rangsperre ab ${ts(x.at)}`, `bis ${ts(x.until)}${x.revokedAt ? ' (aufgehoben)' : ''}`]),
    ...resets.map((x): [string, string] => [`Zähler zurückgesetzt ${ts(x.at)}`, `durch ${resetBy.get(x.byId ?? 0) ?? '—'}`]),
    ...abs.map((a): [string, string] => [`Fehlen ${dd(a.date)}`, `${a.title} · ${label(a.status)}${a.reason ? ` · ${a.reason}` : ''}`]),
  ])

  /* Feedback */
  const given = await db.select({ id: s.missionFeedback.id, date: s.operation.date, title: s.operation.title })
    .from(s.missionFeedback).innerJoin(s.aar, eq(s.aar.id, s.missionFeedback.aarId)).innerJoin(s.operation, eq(s.operation.id, s.aar.operationId))
    .where(eq(s.missionFeedback.memberId, memberId)).orderBy(desc(s.operation.date))
  const givenAnswers = given.length
    ? await db.select({ feedbackId: s.aarAnswer.feedbackId, type: s.aarQuestion.type, label: s.aarAnswer.label, target: s.aarAnswer.targetMemberId, value: s.aarAnswer.value, text: s.aarAnswer.text, memberId: s.aarAnswer.pickMemberId })
        .from(s.aarAnswer).innerJoin(s.aarQuestion, eq(s.aarQuestion.id, s.aarAnswer.questionId))
        .where(inArray(s.aarAnswer.feedbackId, given.map(g => g.id))).orderBy(asc(s.aarAnswer.id))
    : []
  const pfGiven = await db.select({ at: s.personFeedback.at, to: s.member.callsign, kind: s.personFeedback.kind, text: s.personFeedback.text, anonymous: s.personFeedback.anonymous })
    .from(s.personFeedback).innerJoin(s.member, eq(s.member.id, s.personFeedback.toMemberId)).where(eq(s.personFeedback.fromMemberId, memberId))
  const pfGot = await db.select().from(s.personFeedback).where(eq(s.personFeedback.toMemberId, memberId)).orderBy(desc(s.personFeedback.at))
  const pick = await names(givenAnswers.flatMap(a => [a.target, a.memberId]))
  add('Feedback', [
    ...given.map(({ id, date, title }): [string, string] => [`Missionsfeedback ${dd(date)}`, [
      title,
      ...givenAnswers.filter(a => a.feedbackId === id).map(a => `${a.label}${a.target ? ` (${pick.get(a.target) ?? '—'})` : ''} ${answerText(a, { value: a.value, text: a.text ?? '', memberId: a.memberId }, id => pick.get(id) ?? '—')}`),
    ].filter(Boolean).join(' · ')]),
    ...pfGiven.map((x): [string, string] => [`Feedback an ${x.to} · ${ts(x.at)}${x.anonymous ? ' · anonym' : ''}`, `${x.kind === 'praise' ? 'Lob' : 'Kritik'}: ${x.text}`]),
    ...pfGot.map((x): [string, string] => [`Feedback an dich · ${ts(x.at)}`, `${x.kind === 'praise' ? 'Lob' : 'Kritik'}${x.missionTitle ? ` (${x.missionTitle})` : ''}: ${x.text}`]),
  ], 'Feedback an dich steht ohne Absender – der gehört zu den Daten der anderen Person.')

  /* Interne Notizen */
  const notes = await db.select().from(s.note).where(eq(s.note.memberId, memberId)).orderBy(desc(s.note.at))
  const noteBy = await names(notes.map(n => n.byId))
  add('Interne Notizen der Verwaltung', notes.map(n => [`${ts(n.at)} · ${noteBy.get(n.byId ?? 0) ?? '—'}`, n.text]))

  /* Urlaub */
  const leaves = await db.select().from(s.leave).where(eq(s.leave.memberId, memberId)).orderBy(desc(s.leave.fromOn))
  add('Urlaub & Abmeldungen', leaves.map(l => [`Urlaub ${dd(l.fromOn)}–${l.toOn ? dd(l.toOn) : 'offen'}`, `${label(l.status)}${l.reason ? ` · ${l.reason}` : ''}`]))

  /* Slotfreigaben */
  const unlocks = await db.select().from(s.unlock).where(eq(s.unlock.memberId, memberId))
  add('Slotfreigaben', unlocks.map(u => [roles.get(u.roleId) ?? `Rolle ${u.roleId}`, `${u.level}${u.source ? ` (${u.source})` : ''}`]))

  /* Meilensteine (Ausbildungscenter) */
  const ms = await db.select({ name: s.milestone.name, on: s.memberMilestone.achievedOn, note: s.memberMilestone.note, by: s.memberMilestone.byId })
    .from(s.memberMilestone).innerJoin(s.milestone, eq(s.milestone.id, s.memberMilestone.milestoneId)).where(eq(s.memberMilestone.memberId, memberId))
  const msBy = await names(ms.map(m => m.by))
  add('Meilensteine', ms.map(m => [`${dd(m.on)} · ${m.name}`, `abgehakt von ${msBy.get(m.by ?? 0) ?? '—'}${m.note ? ` · ${m.note}` : ''}`]))

  /* Skilltree (LMS): nur die Verknüpfung; den Fortschritt holt das Portal bei Bedarf und speichert ihn nicht */
  const [st] = await db.select().from(s.skilltreeLink).where(eq(s.skilltreeLink.memberId, memberId))
  const stBy = await names([st?.confirmedById ?? null])
  add('Skilltree-Verknüpfung', st
    ? [['Benutzername im Skilltree', `${st.username} · angefragt ${ts(st.requestedAt)}${st.confirmedAt ? ` · bestätigt ${ts(st.confirmedAt)} von ${stBy.get(st.confirmedById ?? 0) ?? '—'}` : ' · unbestätigt'}`]]
    : [], 'Mit der Verknüpfung fragt das Portal deinen Ausbildungsstand beim Skilltree (lms.eudef.eu) ab und zeigt ihn im Profil an. Gespeichert wird nur der Benutzername; dein Konto im Skilltree selbst verwaltet der Skilltree.')

  /* Kommende Missionen */
  const mine = await db.select({ id: s.mission.id, title: s.mission.title, startsAt: s.mission.startsAt, status: s.signup.status, comment: s.signup.comment })
    .from(s.signup).innerJoin(s.mission, eq(s.mission.id, s.signup.missionId)).where(eq(s.signup.memberId, memberId))
  const slots = await db.select({ missionId: s.slotAssignment.missionId, title: s.mission.title, startsAt: s.mission.startsAt, role: s.slot.roleId })
    .from(s.slotAssignment).innerJoin(s.mission, eq(s.mission.id, s.slotAssignment.missionId)).innerJoin(s.slot, eq(s.slot.id, s.slotAssignment.slotId))
    .where(eq(s.slotAssignment.memberId, memberId))
  const drills = await db.select({ missionId: s.drillAbsenceRequest.missionId, title: s.mission.title, startsAt: s.mission.startsAt, status: s.drillAbsenceRequest.status, reason: s.drillAbsenceRequest.reason })
    .from(s.drillAbsenceRequest).innerJoin(s.mission, eq(s.mission.id, s.drillAbsenceRequest.missionId)).where(eq(s.drillAbsenceRequest.memberId, memberId))
  const byMission = new Map<number, { title: string, startsAt: Date, bits: string[] }>()
  const at = (id: number, title: string, startsAt: Date) => byMission.get(id) ?? byMission.set(id, { title, startsAt, bits: [] }).get(id)!
  for (const x of mine) at(x.id, x.title, x.startsAt).bits.push(`Rückmeldung: ${SIGNUP_LABEL[x.status] ?? x.status}${x.comment ? ` · Kommentar: ${x.comment}` : ''}`)
  for (const x of slots) at(x.missionId, x.title, x.startsAt).bits.push(`Slot: ${roles.get(x.role) ?? '—'}`)
  for (const x of drills) at(x.missionId, x.title, x.startsAt).bits.push(`Manöver-Abmeldung: ${label(x.status)}${x.reason ? ` · ${x.reason}` : ''}`)
  add('Kommende Missionen', [...byMission.values()].sort((a, b) => +a.startsAt - +b.startsAt).map(x => [`${dd(x.startsAt)} · ${x.title}`, x.bits.join(' · ')]))

  /* Beförderungen */
  const plans = await db.select().from(s.promotionPlan).where(eq(s.promotionPlan.memberId, memberId))
  const reqs = await db.select().from(s.promotionRequest).where(eq(s.promotionRequest.memberId, memberId))
  const reqBy = await names(reqs.map(r => r.proposedById))
  add('Beförderungen (vorgemerkt / vorgeschlagen)', [
    ...plans.map((q): [string, string] => [`Vorgemerkt ${ts(q.createdAt)}`, `${ranks.get(q.toRankId) ?? '—'} · ${label(q.status)}${q.reason ? ` · ${q.reason}` : ''}`]),
    ...reqs.map((q): [string, string] => [`Vorschlag ${ts(q.proposedAt)}`, `${ranks.get(q.fromRankId ?? 0) ?? '—'} → ${ranks.get(q.toRankId) ?? '—'} · ${label(q.status)} · von ${reqBy.get(q.proposedById ?? 0) ?? '—'}`]),
  ])

  /* Aufnahme */
  const [onb] = await db.select().from(s.onboarding).where(eq(s.onboarding.memberId, memberId))
  if (onb) {
    const steps = await db.select({ text: s.onboardingStep.text, doneOn: s.onboardingProgress.doneOn, by: s.onboardingProgress.doneById })
      .from(s.onboardingProgress).innerJoin(s.onboardingStep, eq(s.onboardingStep.id, s.onboardingProgress.stepId)).where(eq(s.onboardingProgress.memberId, memberId))
    const by = await names([onb.startedById, ...steps.map(x => x.by)])
    add('Aufnahme (Anwärter)', [
      ['Aufgenommen', `${dd(onb.startedOn)} durch ${by.get(onb.startedById ?? 0) ?? '—'}${onb.completedAt ? ` · übernommen ${ts(onb.completedAt)}` : ''}`],
      ...(onb.discordName ? [['Discord-Name bei der Aufnahme', onb.discordName] as [string, string]] : []),
      ...(onb.recruitedBy ? [['Geworben von', onb.recruitedBy] as [string, string]] : []),
      ...steps.map((x): [string, string] => [x.text, `erledigt ${dd(x.doneOn)} · ${by.get(x.by ?? 0) ?? '—'}`]),
    ])
  }

  /* Datenschutz-Aufträge */
  const dels = await db.select().from(s.deletionRequest).where(eq(s.deletionRequest.memberId, memberId)).orderBy(desc(s.deletionRequest.requestedAt))
  add('Datenschutz-Aufträge', dels.map(r => [`Löschauftrag ${ts(r.requestedAt)}`, `${label(r.status)}${r.doneAt ? ` · ${ts(r.doneAt)}` : ''}`]))

  /* Benachrichtigungscenter: erhaltene Nachrichten mit Lese- und Bestätigungszeit */
  const received = await db.select({ title: s.notification.title, at: s.notification.createdAt, readAt: s.notificationReceipt.readAt, ackAt: s.notificationReceipt.ackAt })
    .from(s.notificationReceipt).innerJoin(s.notification, eq(s.notification.id, s.notificationReceipt.notificationId))
    .where(eq(s.notificationReceipt.memberId, memberId)).orderBy(desc(s.notification.createdAt))
  add('Benachrichtigungen', received.map(r => [`${ts(r.at)} · ${r.title}`, [r.readAt ? `gelesen ${ts(r.readAt)}` : 'ungelesen', r.ackAt ? `bestätigt ${ts(r.ackAt)}` : ''].filter(Boolean).join(' · ')]))

  /* Feedback & Wünsche zum Portal (eigene Tickets mit öffentlichem Verlauf; interne Notizen der Superuser gehören nicht dazu) */
  const wishes = await db.select({ id: s.portalWish.id, at: s.portalWish.createdAt, kind: s.portalWish.kind, seq: s.portalWish.seq, title: s.portalWish.title, status: s.portalWish.status, client: s.portalWish.client })
    .from(s.portalWish).where(eq(s.portalWish.memberId, memberId)).orderBy(desc(s.portalWish.createdAt))
  const wishEntries = wishes.length
    ? await db.select({ wishId: s.portalWishEntry.wishId, body: s.portalWishEntry.body, at: s.portalWishEntry.createdAt }).from(s.portalWishEntry)
        .where(and(inArray(s.portalWishEntry.wishId, wishes.map(w => w.id)), eq(s.portalWishEntry.internal, false), eq(s.portalWishEntry.type, 'comment'))).orderBy(s.portalWishEntry.createdAt)
    : []
  add('Feedback & Wünsche', wishes.map(w => [`${ts(w.at)} · ${wishKey(w.kind, w.seq)} ${w.title}`, [WISH_KIND_LABEL[w.kind], WISH_STATUS_LABEL[w.status], ...(w.client ? [`Umgebung: ${wishClientSummary(w.client)}`] : []), ...wishEntries.filter(e => e.wishId === w.id).map(e => `${ts(e.at)}: ${e.body}`)].join(' · ')]))

  /* Push-Benachrichtigungen: Abos je Gerät (Adresse beim Push-Dienst nur gekürzt) */
  const pushSubs = await db.select({ label: s.pushSubscription.label, endpoint: s.pushSubscription.endpoint, at: s.pushSubscription.createdAt, ok: s.pushSubscription.lastSuccessAt })
    .from(s.pushSubscription).where(eq(s.pushSubscription.memberId, memberId)).orderBy(s.pushSubscription.createdAt)
  add('Push-Benachrichtigungen', pushSubs.map(p => [`${p.label || 'Gerät'} · seit ${ts(p.at)}`, `${new URL(p.endpoint).host}${p.ok ? ` · zuletzt erreicht ${ts(p.ok)}` : ''}`]))

  /* Missions-Bingo: mitspielen, eigene Felder, Felder über dich, eigene Meldungen */
  const [bingoMe] = await db.select().from(s.bingoPlayer).where(eq(s.bingoPlayer.memberId, memberId))
  const bingoFields = await db.select({ text: s.bingoField.text, subjectId: s.bingoField.subjectId, createdById: s.bingoField.createdById, at: s.bingoField.createdAt })
    .from(s.bingoField).where(or(eq(s.bingoField.createdById, memberId), eq(s.bingoField.subjectId, memberId)))
  const bingoReports = await db.select({ ref: s.bingoReport.ref, at: s.bingoReport.at, title: s.mission.title })
    .from(s.bingoReport).innerJoin(s.mission, eq(s.mission.id, s.bingoReport.missionId)).where(eq(s.bingoReport.reportedById, memberId)).orderBy(desc(s.bingoReport.at))
  const bingoCards = await db.select({ title: s.mission.title, at: s.bingoCard.dealtAt }).from(s.bingoCard)
    .innerJoin(s.mission, eq(s.mission.id, s.bingoCard.missionId)).where(eq(s.bingoCard.memberId, memberId)).orderBy(desc(s.bingoCard.dealtAt))
  add('Missions-Bingo', [
    ...(bingoMe ? [['Mitspielen', `an seit ${ts(bingoMe.joinedAt)} · Glocke bei Bingo: ${bingoMe.notify ? 'an' : 'aus'}`] as [string, string]] : []),
    ...bingoFields.map((f): [string, string] => [`${ts(f.at)} · ${f.text}`, [f.createdById === memberId ? 'von dir vorgeschlagen' : '', f.subjectId === memberId ? 'Feld über dich' : ''].filter(Boolean).join(' · ')]),
    ...bingoCards.map((c): [string, string] => [`${ts(c.at)} · Karte`, c.title]),
    ...bingoReports.map((r): [string, string] => [`${ts(r.at)} · Meldung`, `${r.title} (${r.ref})`]),
  ])

  /* Einstellungen */
  const [set] = await db.select().from(s.accountSetting).where(eq(s.accountSetting.memberId, memberId))
  const onOff = (b: boolean | undefined) => (b ?? true ? 'an' : 'aus')
  const gal = await galleryPrivacyRows(db, memberId)
  const GAL_STATE = { visible: 'sichtbar', hidden: 'ausgeblendet (gemeldet)', deleted: 'im Papierkorb' } as const
  add('Galerie', [
    ...gal.uploads.map((u): [string, string] => [`${ts(u.at)} · Hochgeladen: ${u.title || 'Bild ohne Titel'}`, `${u.mission} · ${GAL_STATE[u.status]}`]),
    ...gal.tags.map((u): [string, string] => [`Markiert: ${u.title || 'Bild ohne Titel'}`, u.mission]),
    ...(gal.votes.length ? [['Stimmen „Bild der Woche“', `${gal.votes.length} (Wochen ${gal.votes.map(v => dd(v.week)).join(', ')})`] as [string, string]] : []),
    ...(gal.likes ? [['„Gefällt mir“ vergeben', String(gal.likes)] as [string, string]] : []),
    ...gal.reports.map((r): [string, string] => [`${ts(r.at)} · Bild gemeldet`, r.reason]),
  ], 'Eigene Uploads werden bei einer Löschung mitgelöscht, außer du hast im Löschantrag eingewilligt, sie der Einheit anonym zu überlassen.')

  add('Einstellungen', [
    ['Benachrichtigungen', `Neue Missionen: ${onOff(set?.notifyMissions)}, Mein Slot: ${onOff(set?.notifySlot)}, Feedback: ${onOff(set?.notifyFeedback)}, Beförderung & Akte: ${onOff(set?.notifyPromotion)}`],
    ['Akzentfarbe', set?.accent ?? 'blue'],
    ['Slotliste', set?.slotView === 'list' ? 'Liste' : 'Kacheln'],
    ['Modset-Auswahl', 'nur in deinem Browser gespeichert, nicht auf dem Server'],
  ])

  return { name: m.callsign, at: ts(now), sections, total: sections.reduce((a, x) => a + x.count, 0) }
}

/* ------------------------------------------------------------------ Löschaufträge (DS-04, DS-05) */

export async function openDeletionRequest(db: Db, memberId: number) {
  const [r] = await db.select().from(s.deletionRequest).where(and(eq(s.deletionRequest.memberId, memberId), eq(s.deletionRequest.status, 'open')))
  return r ?? null
}

/** Stand für die Kontoseite: offener Auftrag mit Frist */
export async function myDeletionState(db: Db, memberId: number, now = new Date()) {
  const r = await openDeletionRequest(db, memberId)
  if (!r) return null
  const on = berlinDate(r.requestedAt)
  const days = Math.max(0, Math.floor((now.getTime() - r.requestedAt.getTime()) / 864e5))
  return { id: r.id, at: dd(r.requestedAt), days: days === 1 ? '1 Tag offen' : `${days} Tage offen`, due: dd(deletionDueOn(on)) }
}

async function recordNote(db: Db, memberId: number, text: string, now: Date) {
  await db.insert(s.recordEntry).values({ memberId, date: berlinDate(now), kind: 'SONSTIGES', text, byId: memberId })
}

/** Löschung beauftragen (mit Rückfrage in der Oberfläche); Frist 1 Monat */
export async function requestDeletion(db: Database, memberId: number, now = new Date(), opts: { keepGallery?: boolean } = {}) {
  return db.transaction(async (tx) => {
    const [m] = await tx.select({ id: s.member.id }).from(s.member).where(eq(s.member.id, memberId)).for('update')
    if (!m) throw new ServiceError('Mitglied nicht gefunden.', 404)
    if (await openDeletionRequest(tx, memberId)) throw new ServiceError('Es gibt schon einen offenen Löschauftrag.', 409)
    await tx.insert(s.deletionRequest).values({ memberId, requestedAt: now, status: 'open', keepGallery: !!opts.keepGallery })
    await recordNote(tx, memberId, 'Löschung der Daten beantragt (DSGVO)', now)
  })
}

/** Auftrag zurückziehen, solange er nicht ausgeführt ist */
export async function withdrawDeletion(db: Database, memberId: number, now = new Date()) {
  return db.transaction(async (tx) => {
    const r = await openDeletionRequest(tx, memberId)
    if (!r) throw new ServiceError('Es gibt keinen offenen Löschauftrag.', 404)
    await tx.update(s.deletionRequest).set({ status: 'withdrawn', doneAt: now }).where(eq(s.deletionRequest.id, r.id))
    await recordNote(tx, memberId, 'Löschauftrag zurückgezogen', now)
  })
}

/** 06 Rechte (Superuser): offene Aufträge mit Frist und das Protokoll durchgeführter Löschungen */
export async function deletionOverview(db: Db, now = new Date()) {
  const open = await db.select({ id: s.deletionRequest.id, memberId: s.deletionRequest.memberId, at: s.deletionRequest.requestedAt, name: s.member.callsign, dischargedOn: s.member.dischargedOn, keepGallery: s.deletionRequest.keepGallery })
    .from(s.deletionRequest).innerJoin(s.member, eq(s.member.id, s.deletionRequest.memberId))
    .where(eq(s.deletionRequest.status, 'open')).orderBy(asc(s.deletionRequest.requestedAt))
  const today = berlinDate(now)
  const log = await db.select({ at: s.deletionLog.at, alias: s.deletionLog.alias, by: s.member.callsign, replaced: s.deletionLog.replacedTexts, requestedAt: s.deletionRequest.requestedAt })
    .from(s.deletionLog).leftJoin(s.member, eq(s.member.id, s.deletionLog.byId)).leftJoin(s.deletionRequest, eq(s.deletionRequest.id, s.deletionLog.requestId))
    .orderBy(desc(s.deletionLog.at), desc(s.deletionLog.id)).limit(20)
  const images = new Map<number, number>()
  for (const r of open) images.set(r.memberId!, await uploadCount(db, r.memberId!))
  return {
    open: open.map((r) => {
      const days = Math.max(0, Math.floor((now.getTime() - r.at.getTime()) / 864e5))
      const due = deletionDueOn(berlinDate(r.at))
      return {
        id: r.id, memberId: r.memberId!, name: r.name, discharged: !!r.dischargedOn, at: dd(r.at),
        days: days === 1 ? '1 Tag offen' : `${days} Tage offen`, due: `Frist bis ${dd(due)}`, overdue: due < today, soon: days > 21,
        galleryImages: images.get(r.memberId!) ?? 0, keepGallery: r.keepGallery,
      }
    }),
    log: log.map(l => ({
      at: dd(l.at), alias: l.alias, requested: l.requestedAt ? dd(l.requestedAt) : null, by: l.by ?? 'automatisch (12 Monate nach dem Austritt)', replaced: l.replaced,
    })),
  }
}

/* ------------------------------------------------------------------ Freitexte (DS-05, DS-07) */

type TextTable = Parameters<typeof getTableConfig>[0]
interface TextField { table: TextTable, cols: string[], where: string, json?: boolean }

/**
 * Freitexte, in denen ein Name stehen kann. Stammdaten (Katalog, Rollen, Ränge, Changelog) bleiben außen vor,
 * wie in der Demo (`noTxtKeys`). Spalten mit Anzeigenamen (`display_name`) gehören dazu, falls Altdaten den Namen
 * ohne Personenbezug tragen.
 */
const TEXT_FIELDS: TextField[] = [
  { table: s.recordEntry, cols: ['text', 'comment', 'byName'], where: 'Dienstakte' },
  { table: s.recordFix, cols: ['text'], where: 'Korrekturprotokoll der Akte' },
  { table: s.note, cols: ['text'], where: 'Interne Notizen' },
  { table: s.personFeedback, cols: ['text'], where: 'Feedback an Personen' },
  { table: s.aarAnswer, cols: ['text'], where: 'Missionsfeedback' },
  { table: s.absence, cols: ['reason', 'roleLabel'], where: 'Fehlen' },
  { table: s.member, cols: ['dischargeReason'], where: 'Entlassungen' },
  { table: s.onboarding, cols: ['recruitedBy'], where: 'Aufnahme' },
  { table: s.leave, cols: ['reason'], where: 'Urlaub' },
  { table: s.missionRejection, cols: ['reason'], where: 'Genehmigungen' },
  { table: s.signup, cols: ['comment'], where: 'Rückmeldungen' },
  { table: s.slotLog, cols: ['label'], where: 'Slot-Protokoll' },
  { table: s.drillAbsenceRequest, cols: ['reason', 'decisionReason'], where: 'Manöver-Abmeldungen' },
  { table: s.missionLog, cols: ['text'], where: 'Missionsverlauf' },
  { table: s.missionLog, cols: ['items'], where: 'Missionsverlauf', json: true },
  { table: s.briefing, cols: ['data'], where: 'Briefing', json: true },
  { table: s.slotGroup, cols: ['note'], where: 'Slotlisten' },
  { table: s.slotSquad, cols: ['note'], where: 'Slotlisten' },
  { table: s.slot, cols: ['note'], where: 'Slotlisten' },
  { table: s.operation, cols: ['builderName'], where: 'Vergangene Events' },
  { table: s.operationSignup, cols: ['comment', 'displayName'], where: 'Rückmeldungen (Historie)' },
  { table: s.operationZeus, cols: ['displayName'], where: 'Vergangene Events' },
  { table: s.aar, cols: ['summary'], where: 'AAR' },
  { table: s.aar, cols: ['notes'], where: 'AAR', json: true },
  { table: s.aarTimeline, cols: ['text'], where: 'AAR-Zeitleiste' },
  { table: s.aarSlot, cols: ['displayName', 'fromDisplayName'], where: 'AAR-Besetzung' },
  { table: s.participation, cols: ['displayName'], where: 'Teilnahmen' },
  { table: s.trainingBooking, cols: ['trainerName'], where: 'Ausbildungen' },
  { table: s.specialTime, cols: ['reason'], where: 'Besondere Zeiten' },
  { table: s.eventEdit, cols: ['text'], where: 'Änderungsprotokoll' },
  { table: s.bingoField, cols: ['text'], where: 'Missions-Bingo (Feldpool)' },
  { table: s.notification, cols: ['title', 'body'], where: 'Benachrichtigungen' },
  { table: s.portalWish, cols: ['title', 'body'], where: 'Feedback & Wünsche' },
  { table: s.portalWishEntry, cols: ['body'], where: 'Feedback & Wünsche (Verlauf)' },
  { table: s.clanWish, cols: ['text', 'answer', 'hiddenReason'], where: 'Wunschwand' },
  { table: s.clanWishComment, cols: ['text'], where: 'Wunschwand (Kommentare)' },
  { table: s.missionPlan, cols: ['title', 'comment', 'statusNote'], where: 'Kalender (Missionsvorplanung)' },
  { table: s.missionPlanLog, cols: ['text'], where: 'Kalender (Verlauf)' },
  { table: s.promotionRequest, cols: ['reason', 'decisionReason'], where: 'Beförderungen' },
  { table: s.promotionPlan, cols: ['reason'], where: 'Beförderungen' },
  { table: s.offenseRecord, cols: ['reason', 'byName'], where: 'Sanktionen' },
  { table: s.galleryImage, cols: ['title', 'deleteNote'], where: 'Galerie' },
  { table: s.sanctionManual, cols: ['reason'], where: 'Sanktionen' },
  { table: s.grantLog, cols: ['text'], where: 'Berechtigungen' },
  { table: s.grantLog, cols: ['data'], where: 'Berechtigungen', json: true },
  { table: s.auditLog, cols: ['data'], where: 'Änderungsprotokoll', json: true },
]

const likeEscape = (v: string) => `%${v.replace(/[\\%_]/g, c => `\\${c}`)}%`

type AnyRow = Record<string, unknown>

/** Zeilen, deren Spalten den Namen (grob per LIKE) enthalten; die genaue Prüfung macht `nameRegex` */
async function candidates(db: Db, f: TextField, name: string): Promise<AnyRow[]> {
  const t = f.table as unknown as Record<string, unknown>
  const conds = f.cols.map((c) => {
    const col = t[c] as Parameters<typeof eq>[0]
    return f.json ? sql`CAST(${col} AS CHAR) LIKE ${likeEscape(name)}` : sql`${col} LIKE ${likeEscape(name)}`
  })
  return await (db as Database).select().from(f.table as typeof s.note).where(or(...conds)) as AnyRow[]
}

/** Fundstellen eines Namens in Freitexten, für die Vorschau vor „Endgültig löschen“ (DS-05) */
export async function textMentions(db: Db, name: string, limit = 60) {
  const out: { where: string, snip: string }[] = []
  let total = 0
  for (const f of TEXT_FIELDS) {
    for (const row of await candidates(db, f, name)) {
      for (const c of f.cols) {
        const v = row[c]
        const texts = f.json ? collectStrings(v) : typeof v === 'string' ? [v] : []
        for (const text of texts) {
          if (!mentionsName(text, name)) continue
          total++
          if (out.length < limit) out.push({ where: f.where, snip: snippetAround(text, name) ?? text })
        }
      }
    }
  }
  return { total, list: out }
}

function collectStrings(v: unknown): string[] {
  if (typeof v === 'string') return [v]
  if (Array.isArray(v)) return v.flatMap(collectStrings)
  if (v && typeof v === 'object') return Object.values(v).flatMap(collectStrings)
  return []
}

/** Name in allen Freitexten durch den Platzhalter ersetzen; liefert die Anzahl ersetzter Stellen */
async function replaceMentions(db: Db, name: string, alias: string): Promise<number> {
  let total = 0
  for (const f of TEXT_FIELDS) {
    const cfg = getTableConfig(f.table)
    const pkCols = cfg.primaryKeys[0]?.columns ?? cfg.columns.filter(c => c.primary)
    const t = f.table as unknown as Record<string, Parameters<typeof eq>[0]>
    const keyOf = (col: { name: string }) => Object.keys(t).find(k => (t[k] as unknown as { name?: string })?.name === col.name)!
    for (const row of await candidates(db, f, name)) {
      const set: AnyRow = {}
      for (const c of f.cols) {
        const v = row[c]
        if (f.json) {
          const r = replaceNameDeep(v, name, alias)
          if (r.count) {
            set[c] = r.value
            total += r.count
          }
        }
        else if (typeof v === 'string') {
          const r = replaceName(v, name, alias)
          if (r.count) {
            set[c] = r.text
            total += r.count
          }
        }
      }
      if (!Object.keys(set).length) continue
      const where = and(...pkCols.map(pc => eq(t[keyOf(pc)]!, row[keyOf(pc)])))
      await (db as Database).update(f.table as typeof s.note).set(set).where(where)
    }
  }
  return total
}

/* ------------------------------------------------------------------ Löschung (DS-06 bis DS-08, DS-12) */

/**
 * Personenbezogenes löschen, verbleibende Vorkommen anonymisieren (Demo `execDel`):
 * Konto, Discord, Protokoll, Akte, Stunden, Freigaben, Sanktionen, Feedback an die Person, Notizen und Einstellungen
 * fallen mit dem Mitglied weg (ON DELETE CASCADE). Besetzungen, AARs, Teilnahmen und abgegebenes Feedback bleiben mit
 * dem Platzhalter stehen, damit die Statistiken der anderen stimmen. Der Name wird in Freitexten ersetzt.
 */
async function purgeMember(tx: Db, memberId: number, alias: string, keepGallery = false) {
  const [m] = await tx.select({ id: s.member.id, callsign: s.member.callsign, isSuperuser: s.member.isSuperuser }).from(s.member).where(eq(s.member.id, memberId)).for('update')
  if (!m) throw new ServiceError('Mitglied nicht gefunden.', 404)
  if (m.isSuperuser) {
    const [o] = await tx.select({ id: s.member.id }).from(s.member).where(and(eq(s.member.isSuperuser, true), sql`${s.member.id} <> ${memberId}`)).limit(1)
    if (!o) throw new ServiceError('Der letzte Superuser kann nicht gelöscht werden. Erst einen weiteren Superuser ernennen.', 409)
  }
  // Anzeigenamen für Zeilen, die beim Löschen ihren Personenbezug verlieren
  await tx.update(s.aarSlot).set({ displayName: alias }).where(eq(s.aarSlot.memberId, memberId))
  await tx.update(s.participation).set({ displayName: alias }).where(eq(s.participation.memberId, memberId))
  await tx.update(s.operationSignup).set({ displayName: alias }).where(eq(s.operationSignup.memberId, memberId))
  await tx.update(s.operationZeus).set({ displayName: alias }).where(eq(s.operationZeus.memberId, memberId))
  await tx.update(s.operation).set({ builderName: alias }).where(eq(s.operation.builderId, memberId))
  await tx.update(s.trainingBooking).set({ trainerName: alias }).where(eq(s.trainingBooking.trainerId, memberId))
  await tx.update(s.recordEntry).set({ byName: alias }).where(eq(s.recordEntry.byId, memberId))
  await tx.update(s.offenseRecord).set({ byName: alias }).where(eq(s.offenseRecord.byId, memberId))
  const replaced = await replaceMentions(tx, m.callsign, alias)

  // Discord: Konto-Stand, Sitzungen und Anfragen hängen an der Discord-ID, nicht an der Akte
  const discordIds = (await tx.select({ id: s.externalIdentity.externalId }).from(s.externalIdentity)
    .where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'discord')))).map(r => r.id)
  if (discordIds.length) {
    await tx.delete(s.session).where(inArray(s.session.discordId, discordIds))
    await tx.delete(s.discordClaim).where(inArray(s.discordClaim.discordId, discordIds))
    await tx.delete(s.discordAccount).where(inArray(s.discordAccount.discordId, discordIds))
  }
  await tx.delete(s.permissionGrant).where(eq(s.permissionGrant.memberId, memberId))
  // Galerie: eigene Bilder mitlöschen, außer mit Einwilligung im Löschantrag (dann anonym, Uploader wird NULL)
  await purgeMemberGallery(tx, memberId, keepGallery)
  // Persönliche Benachrichtigungen (Willkommen, Systemnachrichten) gehen mit; Rundnachrichten verlieren nur den Empfänger
  const personal = (await tx.select({ id: s.notificationReceipt.notificationId }).from(s.notificationReceipt)
    .innerJoin(s.notification, eq(s.notification.id, s.notificationReceipt.notificationId))
    .where(and(eq(s.notificationReceipt.memberId, memberId), eq(s.notification.broadcast, false)))).map(r => r.id)
  if (personal.length) await tx.delete(s.notification).where(inArray(s.notification.id, personal))
  // Tickets bleiben ohne Namen; Browser und Bildschirm aus Fehlermeldungen gehen mit
  await tx.update(s.portalWish).set({ client: null }).where(eq(s.portalWish.memberId, memberId))
  // Spenden: Betrag bleibt für das Spendenziel, ohne Namen und Notiz (member_id wird beim Löschen leer)
  await tx.update(s.donation).set({ named: false, note: '' }).where(eq(s.donation.memberId, memberId))
  // Marktplatz: eigene Angebote gehen vom Markt; laufende Aufträge kann der Käufer stornieren und bekommt dann alles zurück
  await tx.update(s.shopProduct).set({ status: 'disabled' }).where(eq(s.shopProduct.sellerId, memberId))
  await tx.delete(s.member).where(eq(s.member.id, memberId))
  return { replaced }
}

/** „Endgültig löschen“ (Superuser, zweite Bestätigung in der Oberfläche) */
export async function executeDeletion(db: Database, actor: { id: number, isSuperuser: boolean }, requestId: number, now = new Date()) {
  if (!actor.isSuperuser) throw new ServiceError('Nur Superuser führen Löschungen durch.', 403)
  return db.transaction(async (tx) => {
    const [r] = await tx.select().from(s.deletionRequest).where(eq(s.deletionRequest.id, requestId)).for('update')
    if (!r || r.status !== 'open' || !r.memberId) throw new ServiceError('Dieser Löschauftrag ist nicht mehr offen.', 409)
    const n = (await tx.select({ id: s.deletionLog.id }).from(s.deletionLog).where(sql`${s.deletionLog.alias} LIKE 'Gelöschtes Mitglied #%'`)).length + 1
    const alias = deletedAlias(n)
    await tx.update(s.deletionRequest).set({ status: 'done', doneAt: now, doneById: actor.id === r.memberId ? null : actor.id }).where(eq(s.deletionRequest.id, r.id))
    const { replaced } = await purgeMember(tx, r.memberId, alias, r.keepGallery)
    await tx.insert(s.deletionLog).values({ at: now, byId: actor.id === r.memberId ? null : actor.id, alias, requestId: r.id, replacedTexts: Math.min(replaced, 65535) })
    return { alias, replaced }
  })
}

/** DS-12: Entlassene 12 Monate nach dem Austritt löschen (täglich als Nitro-Task); Platzhalter „Ehemaliges Mitglied“ */
export async function purgeFormerMembers(db: Database, now = new Date(), scope?: { memberIds: number[] }) {
  const today = berlinDate(now)
  const due = (await db.select({ id: s.member.id, on: s.member.dischargedOn }).from(s.member)
    .where(and(isNotNull(s.member.dischargedOn), scope ? inArray(s.member.id, scope.memberIds) : undefined)))
    .filter(m => m.on && formerMemberPurgeOn(m.on) <= today)
  const done: { alias: string, replaced: number }[] = []
  for (const m of due) {
    try {
      const r = await db.transaction(async (tx) => {
        const res = await purgeMember(tx, m.id, FORMER_MEMBER_ALIAS)
        await tx.insert(s.deletionLog).values({ at: now, byId: null, alias: FORMER_MEMBER_ALIAS, requestId: null, replacedTexts: Math.min(res.replaced, 65535) })
        return res
      })
      done.push({ alias: FORMER_MEMBER_ALIAS, replaced: r.replaced })
    }
    catch (e) {
      // Ein Fehler (z. B. letzter Superuser) darf die anderen nicht aufhalten; er steht im Server-Log
      console.error(`[privacy:retention] Löschung von Mitglied ${m.id} fehlgeschlagen:`, e instanceof Error ? e.message : e)
    }
  }
  return done.length
}

/**
 * DS-02: IP-Adressen nach 90 Tagen löschen; abgelaufene und beendete Sitzungen samt IP entfernen.
 * `scope` beschränkt auf bestimmte Discord-Konten (nur für Tests, die neben anderen gegen dieselbe Datenbank laufen).
 */
export async function purgeIpAddresses(db: Database, now = new Date(), scope?: { memberIds: number[], discordIds: string[] }) {
  const cutoff = ipCutoff(now)
  const inLog = scope ? inArray(s.loginLog.memberId, scope.memberIds) : undefined
  const inSession = scope ? inArray(s.session.discordId, scope.discordIds) : undefined
  const [a] = await db.update(s.loginLog).set({ ip: null }).where(and(isNotNull(s.loginLog.ip), lt(s.loginLog.at, cutoff), inLog))
  const [b] = await db.delete(s.session).where(and(or(lte(s.session.expiresAt, now), isNotNull(s.session.revokedAt)), inSession))
  const [c] = await db.update(s.session).set({ ip: '' }).where(and(sql`${s.session.ip} <> ''`, lt(s.session.createdAt, cutoff), inSession))
  return { loginIps: a.affectedRows, sessions: b.affectedRows, sessionIps: c.affectedRows }
}

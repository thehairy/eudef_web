/**
 * Dossier einer Person (04 Profil / Dossier). Der Server liefert nur, was der Betrachter sehen darf
 * (Regeln in @eudef/domain `dossierAccess`).
 */
import { and, asc, desc, eq, schema as s } from '@eudef/db'
import { CANDIDATE_CAREER, deriveUnlock, dossierAccess, monthlyActivity, onboardingProgress, type PermissionKey, type UnlockCode, type UnlockContext, unlockRuleText } from '@eudef/domain'
import { personFeedbackOf } from './event.ts'
import { memberHours } from './hours.ts'
import { loadMaster } from './mission-data.ts'
import {
  type Db, loadOrgUnits, loadPerson, loadPosts, loadRanks, operationsOf, orgUnitView, rankView, staffBadges, today,
} from './people.ts'

export interface Viewer {
  memberId: number
  permissions: PermissionKey[]
}

export async function loadDossier(db: Db, viewer: Viewer, memberId: number, now = new Date()) {
  const day = today(now)
  const ranks = await loadRanks(db)
  const person = await loadPerson(db, memberId, { ranks, today: day })
  if (!person) return null
  const access = dossierAccess(viewer.permissions, viewer.memberId === memberId)
  const [units, ops, staffOf] = await Promise.all([loadOrgUnits(db), operationsOf(db, memberId), staffBadges(db)])
  const unit = person.orgUnitId ? units.find(u => u.id === person.orgUnitId) : units.find(u => u.kind === 'unassigned')
  const rank = person.rankId ? ranks.byId.get(person.rankId) : null

  const header = {
    id: person.id,
    callsign: person.callsign,
    rank: rankView(rank),
    nextRank: rankView(ranks.next(person.rankId)),
    status: person.status,
    career: person.career,
    posts: person.posts,
    orgUnit: orgUnitView(unit),
    staff: staffOf(person.postIds),
    joinedOn: person.joinedOn,
    firstOperationOn: ops.at(-1)?.date ?? null,
    lastPromotionOn: person.lastPromotionOn,
    lastActiveOn: person.lastActiveOn,
    dischargedOn: person.dischargedOn,
    dischargeReason: access.see.sanctions || access.self ? person.dischargeReason : null,
    isSuperuser: person.isSuperuser,
    /** Zurückgehaltene Stunden (Feedback ausstehend), nur für die Person selbst und die Verwaltung sichtbar */
    heldHours: 0,
    heldText: '',
  }

  /* Übersicht (DO-04) */
  const activity = monthlyActivity(ops.filter(o => o.type !== 'training').map(o => o.date), day)
  const trainings = ops.filter(o => o.type === 'training')
  const sumHours = (list: typeof ops) => list.reduce((a, o) => a + (o.hours ?? 0), 0)
  const totals = {
    operations: ops.length,
    hours: sumHours(ops),
    operationHours: sumHours(ops.filter(o => o.type !== 'training')),
    trainingHours: sumHours(trainings),
    /** Tatsächlich gespielte Zeit (ohne Ausbildungen, Faktoren, Abzüge, Altstunden) */
    playedHours: Math.round(ops.filter(o => o.type !== 'training').reduce((a, o) => a + o.played, 0) * 100) / 100,
    trainings: trainings.length,
    lastYear: activity.reduce((a, m) => a + m.count, 0),
  }
  const leaves = access.see.leave
    ? await db.select({ id: s.leave.id, fromOn: s.leave.fromOn, toOn: s.leave.toOn, reason: s.leave.reason, status: s.leave.status, requestedAt: s.leave.requestedAt })
        .from(s.leave).where(eq(s.leave.memberId, memberId)).orderBy(desc(s.leave.requestedAt), desc(s.leave.id))
    : []

  let onboarding = null
  if (person.career === CANDIDATE_CAREER) {
    const [steps, done, start] = await Promise.all([
      db.select({ id: s.onboardingStep.id, text: s.onboardingStep.text }).from(s.onboardingStep).orderBy(asc(s.onboardingStep.sort), asc(s.onboardingStep.id)),
      db.select({ stepId: s.onboardingProgress.stepId, doneOn: s.onboardingProgress.doneOn, by: s.member.callsign }).from(s.onboardingProgress)
        .leftJoin(s.member, eq(s.member.id, s.onboardingProgress.doneById))
        .where(eq(s.onboardingProgress.memberId, memberId)),
      db.select({ startedOn: s.onboarding.startedOn, recruitedBy: s.onboarding.recruitedBy, discordName: s.onboarding.discordName })
        .from(s.onboarding).where(eq(s.onboarding.memberId, memberId)).limit(1),
    ])
    const progress = onboardingProgress(steps.map(x => x.id), done.map(x => x.stepId))
    onboarding = {
      startedOn: start[0]?.startedOn ?? person.joinedOn,
      recruitedBy: start[0]?.recruitedBy ?? '',
      steps: steps.map((st) => {
        const d = done.find(x => x.stepId === st.id)
        return { id: st.id, text: st.text, doneOn: d?.doneOn ?? null, by: d?.by ?? null }
      }),
      ...progress,
      canEdit: access.can.onboard,
    }
  }

  /* Dienstakte (DO-07): nur mit „Sanktionen in Dienstakten einsehen“, bei sich selbst nur lesend */
  const records = access.see.sanctions
    ? await db.select({ id: s.recordEntry.id, date: s.recordEntry.date, kind: s.recordEntry.kind, text: s.recordEntry.text, by: s.recordEntry.byName, comment: s.recordEntry.comment })
        .from(s.recordEntry).where(eq(s.recordEntry.memberId, memberId)).orderBy(desc(s.recordEntry.date), desc(s.recordEntry.id))
    : null

  /* Qualifikationen & Slots: Slotfreigaben je Rolle, gruppiert nach Bereich (Stundennachweis ab Phase 6).
     `level` ist die wirksame Stufe inkl. Grundfreigabe und bedingter Freigaben (live), `own` die eigene Freigabe,
     `rule` der Regeltext, wenn eine Regel die Stufe angehoben hat. */
  const [roles, unlocks, master] = await Promise.all([
    db.select({ id: s.role.id, name: s.role.name, hint: s.role.hint, baseUnlock: s.role.baseUnlock, disabled: s.role.disabled, areaId: s.area.id, area: s.area.name, areaColor: s.area.color })
      .from(s.role).innerJoin(s.area, eq(s.area.id, s.role.areaId)).orderBy(asc(s.area.sort), asc(s.role.sort), asc(s.role.id)),
    db.select({ roleId: s.unlock.roleId, level: s.unlock.level }).from(s.unlock).where(eq(s.unlock.memberId, memberId)),
    loadMaster(db),
  ])
  const unlockOf = new Map(unlocks.map(u => [u.roleId, u.level as UnlockCode]))
  const ctx: UnlockContext = { own: unlockOf, baseRoleIds: master.baseRoleIds, rules: master.rules }
  const areas: { id: number, name: string, color: string, roles: { id: number, name: string, hint: string, baseUnlock: boolean, level: string | null, own: string | null, rule: string | null }[] }[] = []
  for (const r of roles) {
    const derived = deriveUnlock(ctx, r.id)
    const own = unlockOf.get(r.id) ?? null
    if (r.disabled && !own) continue
    let a = areas.find(x => x.id === r.areaId)
    if (!a) areas.push(a = { id: r.areaId, name: r.area, color: r.areaColor, roles: [] })
    a.roles.push({
      id: r.id,
      name: r.name,
      hint: r.hint,
      baseUnlock: r.baseUnlock,
      // Wirksame Stufe wie beim Slotten: eigene Freigabe, Grundfreigabe oder Regel
      level: derived.code === '-' ? null : derived.code,
      own,
      rule: derived.rule ? unlockRuleText(derived.rule, master.roleName) : null,
    })
  }

  /* Interne Notizen (DO-09) */
  const notes = access.see.notes
    ? await db.select({ id: s.note.id, at: s.note.at, text: s.note.text, by: s.member.callsign }).from(s.note)
        .leftJoin(s.member, eq(s.member.id, s.note.byId))
        .where(eq(s.note.memberId, memberId)).orderBy(desc(s.note.at), desc(s.note.id))
    : null

  /* Discord-Verbindung */
  let discord = null
  if (access.see.discord) {
    const [link] = await db.select({ externalId: s.externalIdentity.externalId, displayName: s.externalIdentity.displayName, confirmedAt: s.externalIdentity.confirmedAt, linkedAt: s.externalIdentity.linkedAt, via: s.externalIdentity.via })
      .from(s.externalIdentity).where(and(eq(s.externalIdentity.memberId, memberId), eq(s.externalIdentity.provider, 'discord'))).limit(1)
    discord = { linked: !!link, externalId: link?.externalId ?? null, displayName: link?.displayName ?? '', confirmed: !!link?.confirmedAt, linkedAt: link?.linkedAt ?? null, via: link?.via ?? '' }
  }

  /* Verwaltung (DO-10, DO-16, DO-23) */
  let admin = null
  if (access.admin) {
    const [careers, posts] = await Promise.all([
      db.select({ id: s.career.id, name: s.career.name }).from(s.career).orderBy(asc(s.career.sort)),
      loadPosts(db),
    ])
    admin = {
      careerId: person.careerId,
      postIds: person.postIds,
      orgUnitId: person.orgUnitId,
      rankKey: person.rankKey,
      careers,
      posts: posts.map((p) => {
        const min = p.minRankId ? ranks.byId.get(p.minRankId) : null
        return { id: p.id, name: p.name, minRank: min ? { key: min.key, name: min.name } : null, careers: p.careers }
      }),
      orgUnits: units.map(u => ({ id: u.id, name: u.name, kind: u.kind })),
    }
  }

  /* Stunden (DO-05, DO-08, ZR-01 bis ZR-03) und Feedback an die Person (DO-06, FB-10) */
  const hours = await memberHours(db, memberId)
  /* Kopfzahl „Ausbildungen“ = besuchte Ausbildungen wie unter Qualifikationen (auch übertragene ohne Einsatz) */
  totals.trainings = hours.totals.trainings
  const personFeedback = await personFeedbackOf(db, { id: viewer.memberId, callsign: '', permissions: viewer.permissions }, memberId)
  if (access.self || access.admin) {
    header.heldHours = hours.totals.held
    header.heldText = hours.held.map(h => `${String(h.hours).replace('.', ',')} h aus „${h.title}“`).join(', ')
  }

  return {
    access,
    header,
    hours,
    personFeedback,
    totals,
    overview: {
      activity,
      recentOps: ops.slice(0, 5),
      leaves,
      onboarding,
    },
    ops,
    records,
    areas,
    notes,
    discord,
    admin,
  }
}

export type Dossier = NonNullable<Awaited<ReturnType<typeof loadDossier>>>

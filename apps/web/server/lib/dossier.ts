/**
 * Dossier einer Person (04 Profil / Dossier). Der Server liefert nur, was der Betrachter sehen darf
 * (Regeln in @eudef/domain `dossierAccess`).
 */
import { and, asc, desc, eq, schema as s } from '@eudef/db'
import {
  CANDIDATE_CAREER, deriveUnlock, dossierAccess, groupPostsByPlace, isTechcheckStep, monthlyActivity, onboardingProgress, type PermissionKey, promotionChip, sanctionLevelOf, type UnlockCode,
  type UnlockContext, unlockRuleText,
} from '@eudef/domain'
import { trackingOf } from './aar-stats.ts'
import { candidateStatusOf } from './candidates.ts'
import { personFeedbackOf } from './event.ts'
import { memberHours } from './hours.ts'
import { activityInfo } from './member-activity.ts'
import { presenceOf } from './presence.ts'
import { takeoverRank } from './member-admin.ts'
import { careerReadyMap, evaluatePromotion, promotionInputs, promotionPlans, promotionRequests } from './promotions.ts'
import { EDITABLE_RECORD_KINDS } from './records.ts'
import { absenceRecordRows, matrixBox, sanctionBox } from './sanctions.ts'
import { loadMaster } from './mission-data.ts'
import {
  type Db, loadOrgUnits, loadPerson, loadPosts, loadRanks, operationsOf, orgUnitView, rankView, staffBadges, today,
} from './people.ts'

export interface Viewer {
  memberId: number
  permissions: PermissionKey[]
  isSuperuser?: boolean
}

export async function loadDossier(db: Db, viewer: Viewer, memberId: number, now = new Date()) {
  const day = today(now)
  const ranks = await loadRanks(db)
  const person = await loadPerson(db, memberId, { ranks, today: day })
  if (!person) return null
  const access = dossierAccess(viewer.permissions, viewer.memberId === memberId, !!viewer.isSuperuser)
  const [units, ops, staffOf, presence] = await Promise.all([loadOrgUnits(db), operationsOf(db, memberId), staffBadges(db), presenceOf(db, [memberId], now)])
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
    /** Herkunft von „Zuletzt aktiv“, von Hand markiert, Anschreiben (Recht person.activity) */
    activity: await activityInfo(db, memberId, person.lastActiveVia, viewer.permissions.includes('person.activity') && !person.dischargedOn),
    /** Zuletzt im Portal (Herzschlag, WUN-48); wie der Online-Punkt in 03 Mitglieder für alle sichtbar */
    portal: {
      state: presence.get(memberId)?.state ?? 'offline',
      lastSeenAt: presence.get(memberId)?.lastSeenAt ?? null,
      lastActiveAt: presence.get(memberId)?.lastActiveAt ?? null,
    },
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
      takeoverRank: (await takeoverRank(db).catch(() => null))?.name ?? null,
    }
  }

  /* Dienstakte (DO-07, DO-11): fremde nur mit „Sanktionen in Dienstakten einsehen“, die eigene immer, aber nur lesend. Fehlen kommen aus
     den Events (FEHLEN), dazu der erste erfasste Einsatz. Korrigieren mit „Dienstakte korrigieren“, nie bei sich selbst. */
  let records = null
  if (access.see.sanctions) {
    const [entries, fixes, fehlen] = await Promise.all([
      db.select({ id: s.recordEntry.id, date: s.recordEntry.date, kind: s.recordEntry.kind, text: s.recordEntry.text, by: s.recordEntry.byName, comment: s.recordEntry.comment })
        .from(s.recordEntry).where(eq(s.recordEntry.memberId, memberId)),
      db.select({ id: s.recordFix.id, at: s.recordFix.at, text: s.recordFix.text, by: s.member.callsign }).from(s.recordFix)
        .leftJoin(s.member, eq(s.member.id, s.recordFix.byId)).where(eq(s.recordFix.memberId, memberId)).orderBy(desc(s.recordFix.at), desc(s.recordFix.id)),
      absenceRecordRows(db, memberId),
    ])
    const first = ops.filter(o => o.type !== 'training').at(-1)
    const list = [
      ...entries.map(e => ({ ...e, editable: true })),
      ...fehlen.map(f => ({ id: f.id, date: f.date, kind: f.kind, text: f.text, by: '', comment: null, editable: false })),
      ...(first ? [{ id: 0, date: first.date, kind: 'EINSATZ' as const, text: `Erster erfasster Einsatz: ${first.title}`, by: '', comment: null, editable: false }] : []),
    ].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    records = {
      list,
      fixes: fixes.map(f => ({ id: f.id, at: f.at, text: f.text, by: f.by ?? '' })),
      canFix: viewer.permissions.includes('person.recordsEdit') && !access.ownLocked,
      kinds: EDITABLE_RECORD_KINDS,
    }
  }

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
  const progress = await (await import('./training.ts')).liveRuleProgress(db, master.rules, [memberId])
  const labels = await (await import('./rule-unlocks.ts')).ruleLabels(db, master)
  const ctx: UnlockContext = { own: unlockOf, baseRoleIds: master.baseRoleIds, lockedRoleIds: master.lockedRoleIds, rules: master.rules, rankId: person.rankId, progress: progress?.get(memberId) }
  const areas: { id: number, name: string, color: string, roles: { id: number, name: string, hint: string, baseUnlock: boolean, base: boolean, lockedAll: boolean, locked: boolean, level: string | null, own: string | null, rule: string | null }[] }[] = []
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
      // Wirksame Stufe stammt aus der Grundfreigabe (für alle freigeschaltet, keine eigene Freigabe)
      base: !own && master.baseRoleIds.has(r.id),
      lockedAll: master.lockedRoleIds.has(r.id),
      // Wirksames „verboten“ stammt aus der Sperre der Rolle (keine eigene Freigabe als Ausnahme)
      locked: !own && master.lockedRoleIds.has(r.id),
      // Wirksame Stufe wie beim Slotten: eigene Freigabe, Grundfreigabe oder Regel
      level: derived.code === '-' ? null : derived.code,
      own,
      rule: derived.rule ? unlockRuleText(derived.rule, labels) : null,
    })
  }

  /* Interne Notizen (DO-09) */
  const notes = access.see.notes
    ? await db.select({ id: s.note.id, at: s.note.at, text: s.note.text, by: s.member.callsign }).from(s.note)
        .leftJoin(s.member, eq(s.member.id, s.note.byId))
        .where(eq(s.note.memberId, memberId)).orderBy(desc(s.note.at), desc(s.note.id))
    : null

  /* Techcheck-Formular in den internen Notizen: DLC-Auswahl und was mit der Aufnahme passieren darf */
  const techcheck = access.see.notes
    ? {
        dlcs: (await db.select({ name: s.catalogDlc.name }).from(s.catalogDlc).orderBy(asc(s.catalogDlc.sort), asc(s.catalogDlc.name))).map(x => x.name),
        candidate: !!onboarding,
        canOnboard: !!onboarding && access.can.onboard,
        stepOpen: !!onboarding?.steps.some(st => isTechcheckStep(st.text) && !st.doneOn),
        recruiterEmpty: !!onboarding && !onboarding.recruitedBy,
      }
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
    const [careers, posts, departments, sections, slots] = await Promise.all([
      db.select({ id: s.career.id, name: s.career.name }).from(s.career).orderBy(asc(s.career.sort)),
      loadPosts(db),
      db.select().from(s.orgDepartment).orderBy(asc(s.orgDepartment.sort), asc(s.orgDepartment.id)),
      db.select().from(s.orgSection).orderBy(asc(s.orgSection.sort), asc(s.orgSection.id)),
      db.select({ postId: s.orgPostSlot.postId, departmentId: s.orgPostSlot.departmentId, sectionId: s.orgPostSlot.sectionId }).from(s.orgPostSlot),
    ])
    const postViews = posts.map((p) => {
      const min = p.minRankId ? ranks.byId.get(p.minRankId) : null
      return { id: p.id, name: p.name, minRank: min ? { key: min.key, name: min.name } : null, careers: p.careers }
    })
    admin = {
      careerId: person.careerId,
      postIds: person.postIds,
      orgUnitId: person.orgUnitId,
      rankKey: person.rankKey,
      careers,
      /* Auswahl gruppiert nach Bereich im Organigramm, je Gruppe alphabetisch */
      postGroups: groupPostsByPlace(postViews, {
        departments: departments.map(d => ({ ...d, sections: sections.filter(x => x.departmentId === d.id) })),
        slots,
        oeLeadPostIds: units.map(u => u.leadPostId),
      }),
      orgUnits: units.map(u => ({ id: u.id, name: u.name, kind: u.kind })),
    }
  }

  /* Stunden (DO-05, DO-08, ZR-01 bis ZR-03) und Feedback an die Person (DO-06, FB-10) */
  const hours = await memberHours(db, memberId)
  /* Kopfzahl „Ausbildungen“ = besuchte Ausbildungen wie unter Qualifikationen (auch übertragene ohne Einsatz) */
  totals.trainings = hours.totals.trainings
  const personFeedback = await personFeedbackOf(db, { id: viewer.memberId, callsign: '', permissions: viewer.permissions }, memberId)
  /* AAR Schritt 6: Bewertungen aus den Feedbackbögen; wer sie selbst ohne „Feedback mit Namen einsehen“ ansieht, sieht
     Mittelwerte erst ab der Mindestanzahl Bewertungen */
  const aarTracking = personFeedback
    ? await trackingOf(db, memberId, { anonymous: !viewer.permissions.includes('feedback.view'), seeRestricted: viewer.permissions.includes('feedback.worst') })
    : null
  /* AAR Schritt 7: Stand als Anwärter (selbst, Mentor, Prüfende, „Mentoren zuweisen“) */
  const candidateStatus = await candidateStatusOf(db, memberId, { id: viewer.memberId, callsign: '', permissions: viewer.permissions, isSuperuser: viewer.isSuperuser })
  if (access.self || access.admin) {
    header.heldHours = hours.totals.held
    header.heldText = hours.held.map(h => `${String(h.hours).replace('.', ',')} h aus „${h.title}“`).join(', ')
  }

  /* Beförderungsstand (ZR-07, ZR-11), Vormerkung im Kopf (DO-24) */
  const { inputs: pIn, avg, labels: pLabels, calc } = await promotionInputs(db, [memberId], now, ranks)
  const pInfo = pIn.get(memberId) ? evaluatePromotion(pIn.get(memberId)!, avg, now, pLabels, calc.promotion) : null
  const promotion = pInfo ? { ...pInfo, chip: promotionChip(pInfo) } : null
  const [plans, requests] = await Promise.all([promotionPlans(db, { memberId }), promotionRequests(db, { pendingOnly: true })])
  const myReq = requests.find(r => r.memberId === memberId)
  const plan = plans[0] ?? null
  const headPlan = plan
    ? { text: `→ ${plan.to} auszusprechen`, by: plan.by, kind: plan.kind }
    : myReq ? { text: `→ ${myReq.to} nach Freigabe (AAR)`, by: myReq.by, kind: 'regular' as const } : null
  const dischargedById = person.dischargedOn
    ? (await db.select({ id: s.member.dischargedById }).from(s.member).where(eq(s.member.id, memberId)))[0]?.id ?? null
    : null
  const dischargedBy = dischargedById
    ? (await db.select({ by: s.member.callsign }).from(s.member).where(eq(s.member.id, dischargedById)))[0]?.by ?? null
    : null

  /* Sanktionen (DO-25, DO-26): Box für Verwaltung; die Person selbst sieht laufende Sanktionen */
  const perms = viewer.permissions
  const canSanction = (perms.includes('person.sanction')) && !access.ownLocked
  const box = await sanctionBox(db, memberId, now)
  const sanctions = access.see.sanctions || (access.self && box.active.length)
    ? { ...box, seeAll: access.see.sanctions, canReset: canSanction && (box.countValue > 0 || box.active.length > 0), selfActive: access.self && box.active.length > 0 }
    : null
  const matrix = access.see.sanctions ? { ...(await matrixBox(db, { id: viewer.memberId, callsign: '', permissions: perms, isSuperuser: !!viewer.isSuperuser }, memberId, now)), canDismiss: perms.includes('person.records') && !access.ownLocked && !person.dischargedOn } : null
  const zeusAny = (await db.select({ id: s.missionZeus.missionId }).from(s.missionZeus).where(eq(s.missionZeus.memberId, viewer.memberId)).limit(1)).length > 0
  const matrixOn = access.admin && !access.ownLocked && (sanctionLevelOf(perms) > 0 || zeusAny)

  /* Wechselbereit (06.6) für Laufbahn-Verwaltung */
  const ready = perms.includes('person.career') || perms.includes('org.edit') ? (await careerReadyMap(db, [memberId], now)).get(memberId) ?? [] : []

  return {
    access,
    header: {
      ...header,
      plan: headPlan,
      careerReady: ready.map(r => r.name),
      discharge: person.dischargedOn ? { on: person.dischargedOn, by: dischargedBy, canReinstate: perms.includes('person.records') && !access.ownLocked } : null,
    },
    promotion,
    /** Kürzel und Namen der Bereiche der Beförderungsvoraussetzungen (06.2) */
    promotionLabels: pLabels,
    sanctions,
    matrix,
    matrixOn,
    recordForm: !access.ownLocked && (perms.includes('person.records') || perms.includes('person.sanction'))
      ? { records: perms.includes('person.records'), effects: perms.includes('person.sanction') }
      : null,
    rankAdmin: access.can.rank
      ? {
          ranks: ranks.list.map(r => ({ id: r.id, name: r.name, track: r.trackName, current: r.id === person.rankId })),
          plans: plans.map(p => ({ id: p.id, text: `${p.kind === 'demotion' ? 'Degradierung' : 'Beförderung'} → ${p.to} · auszusprechen`, by: `vorgemerkt von ${p.by} am ${p.created}` })),
        }
      : null,
    hours,
    personFeedback,
    aarTracking,
    candidateStatus,
    /** Feedback an die Person löschen (nur Superuser) */
    feedbackDelete: !!viewer.isSuperuser && !!personFeedback,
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
    techcheck,
    discord,
    admin,
  }
}

export type Dossier = NonNullable<Awaited<ReturnType<typeof loadDossier>>>

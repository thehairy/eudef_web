import { eI as today, bU as loadRanks, m0 as loadPerson, ma as dossierAccess, eo as loadOrgUnits, mb as operationsOf, mc as staffBadges, md as orgUnitView, me as rankView, mf as monthlyActivity, mg as leave, mh as CANDIDATE_CAREER, er as onboardingStep, aj as member, mi as onboardingProgress, mj as onboarding, mk as onboardingProgress$1, ev as takeoverRank, eJ as recordEntry, ml as recordFix, mm as absenceRecordRows, mn as EDITABLE_RECORD_KINDS, dQ as area, b6 as role, e$ as unlock, aY as loadMaster, mo as deriveUnlock, mp as unlockRuleText, mq as note, mr as isTechcheckStep, aT as catalogDlc, K as externalIdentity, cv as career, ep as loadPosts, el as orgDepartment, em as orgSection, en as orgPostSlot, ms as groupPostsByPlace, mt as memberHours, mu as personFeedbackOf, mv as trackingOf, mw as candidateStatusOf, kT as promotionInputs, kW as evaluatePromotion, kX as promotionChip, mx as promotionPlans, my as promotionRequests, mz as sanctionBox, mA as matrixBox, mB as missionZeus, mC as sanctionLevelOf, eu as careerReadyMap, d as defineEventHandler, r as requireMember, u as useDb, G as createError } from '../../../nitro/nitro.mjs';
import { i as idParam } from '../../../_/service.mjs';
import { a as activityInfo } from '../../../_/member-activity.mjs';
import { eq, desc, asc, and } from 'drizzle-orm';
import 'unhead/server';
import '../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm/mysql-core';
import 'node:fs/promises';
import 'zod';
import 'web-push';
import 'node:tls';
import 'node:net';
import 'node:dgram';
import 'node:url';
import '@iconify/utils';
import 'consola';

async function loadDossier(db, viewer, memberId, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s;
  const day = today(now);
  const ranks = await loadRanks(db);
  const person = await loadPerson(db, memberId, { ranks, today: day });
  if (!person) return null;
  const access = dossierAccess(viewer.permissions, viewer.memberId === memberId, !!viewer.isSuperuser);
  const [units, ops, staffOf] = await Promise.all([loadOrgUnits(db), operationsOf(db, memberId), staffBadges(db)]);
  const unit = person.orgUnitId ? units.find((u) => u.id === person.orgUnitId) : units.find((u) => u.kind === "unassigned");
  const rank = person.rankId ? ranks.byId.get(person.rankId) : null;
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
    firstOperationOn: (_b = (_a = ops.at(-1)) == null ? void 0 : _a.date) != null ? _b : null,
    lastPromotionOn: person.lastPromotionOn,
    lastActiveOn: person.lastActiveOn,
    /** Herkunft von „Zuletzt aktiv“, von Hand markiert, Anschreiben (Recht person.activity) */
    activity: await activityInfo(db, memberId, person.lastActiveVia, viewer.permissions.includes("person.activity") && !person.dischargedOn),
    dischargedOn: person.dischargedOn,
    dischargeReason: access.see.sanctions || access.self ? person.dischargeReason : null,
    isSuperuser: person.isSuperuser,
    /** Zurückgehaltene Stunden (Feedback ausstehend), nur für die Person selbst und die Verwaltung sichtbar */
    heldHours: 0,
    heldText: ""
  };
  const activity = monthlyActivity(ops.filter((o) => o.type !== "training").map((o) => o.date), day);
  const trainings = ops.filter((o) => o.type === "training");
  const sumHours = (list) => list.reduce((a, o) => {
    var _a2;
    return a + ((_a2 = o.hours) != null ? _a2 : 0);
  }, 0);
  const totals = {
    operations: ops.length,
    hours: sumHours(ops),
    operationHours: sumHours(ops.filter((o) => o.type !== "training")),
    trainingHours: sumHours(trainings),
    /** Tatsächlich gespielte Zeit (ohne Ausbildungen, Faktoren, Abzüge, Altstunden) */
    playedHours: Math.round(ops.filter((o) => o.type !== "training").reduce((a, o) => a + o.played, 0) * 100) / 100,
    trainings: trainings.length,
    lastYear: activity.reduce((a, m) => a + m.count, 0)
  };
  const leaves = access.see.leave ? await db.select({ id: leave.id, fromOn: leave.fromOn, toOn: leave.toOn, reason: leave.reason, status: leave.status, requestedAt: leave.requestedAt }).from(leave).where(eq(leave.memberId, memberId)).orderBy(desc(leave.requestedAt), desc(leave.id)) : [];
  let onboarding$1 = null;
  if (person.career === CANDIDATE_CAREER) {
    const [steps, done, start] = await Promise.all([
      db.select({ id: onboardingStep.id, text: onboardingStep.text }).from(onboardingStep).orderBy(asc(onboardingStep.sort), asc(onboardingStep.id)),
      db.select({ stepId: onboardingProgress.stepId, doneOn: onboardingProgress.doneOn, by: member.callsign }).from(onboardingProgress).leftJoin(member, eq(member.id, onboardingProgress.doneById)).where(eq(onboardingProgress.memberId, memberId)),
      db.select({ startedOn: onboarding.startedOn, recruitedBy: onboarding.recruitedBy, discordName: onboarding.discordName }).from(onboarding).where(eq(onboarding.memberId, memberId)).limit(1)
    ]);
    const progress = onboardingProgress$1(steps.map((x) => x.id), done.map((x) => x.stepId));
    onboarding$1 = {
      startedOn: (_d = (_c = start[0]) == null ? void 0 : _c.startedOn) != null ? _d : person.joinedOn,
      recruitedBy: (_f = (_e = start[0]) == null ? void 0 : _e.recruitedBy) != null ? _f : "",
      steps: steps.map((st) => {
        var _a2, _b2;
        const d = done.find((x) => x.stepId === st.id);
        return { id: st.id, text: st.text, doneOn: (_a2 = d == null ? void 0 : d.doneOn) != null ? _a2 : null, by: (_b2 = d == null ? void 0 : d.by) != null ? _b2 : null };
      }),
      ...progress,
      canEdit: access.can.onboard,
      takeoverRank: (_h = (_g = await takeoverRank(db).catch(() => null)) == null ? void 0 : _g.name) != null ? _h : null
    };
  }
  let records = null;
  if (access.see.sanctions) {
    const [entries, fixes, fehlen] = await Promise.all([
      db.select({ id: recordEntry.id, date: recordEntry.date, kind: recordEntry.kind, text: recordEntry.text, by: recordEntry.byName, comment: recordEntry.comment }).from(recordEntry).where(eq(recordEntry.memberId, memberId)),
      db.select({ id: recordFix.id, at: recordFix.at, text: recordFix.text, by: member.callsign }).from(recordFix).leftJoin(member, eq(member.id, recordFix.byId)).where(eq(recordFix.memberId, memberId)).orderBy(desc(recordFix.at), desc(recordFix.id)),
      absenceRecordRows(db, memberId)
    ]);
    const first = ops.filter((o) => o.type !== "training").at(-1);
    const list = [
      ...entries.map((e) => ({ ...e, editable: true })),
      ...fehlen.map((f) => ({ id: f.id, date: f.date, kind: f.kind, text: f.text, by: "", comment: null, editable: false })),
      ...first ? [{ id: 0, date: first.date, kind: "EINSATZ", text: `Erster erfasster Einsatz: ${first.title}`, by: "", comment: null, editable: false }] : []
    ].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    records = {
      list,
      fixes: fixes.map((f) => {
        var _a2;
        return { id: f.id, at: f.at, text: f.text, by: (_a2 = f.by) != null ? _a2 : "" };
      }),
      canFix: viewer.permissions.includes("person.recordsEdit") && !access.ownLocked,
      kinds: EDITABLE_RECORD_KINDS
    };
  }
  const [roles, unlocks, master] = await Promise.all([
    db.select({ id: role.id, name: role.name, hint: role.hint, baseUnlock: role.baseUnlock, disabled: role.disabled, areaId: area.id, area: area.name, areaColor: area.color }).from(role).innerJoin(area, eq(area.id, role.areaId)).orderBy(asc(area.sort), asc(role.sort), asc(role.id)),
    db.select({ roleId: unlock.roleId, level: unlock.level }).from(unlock).where(eq(unlock.memberId, memberId)),
    loadMaster(db)
  ]);
  const unlockOf = new Map(unlocks.map((u) => [u.roleId, u.level]));
  const ctx = { own: unlockOf, baseRoleIds: master.baseRoleIds, lockedRoleIds: master.lockedRoleIds, rules: master.rules, rankId: person.rankId };
  const areas = [];
  for (const r of roles) {
    const derived = deriveUnlock(ctx, r.id);
    const own = (_i = unlockOf.get(r.id)) != null ? _i : null;
    if (r.disabled && !own) continue;
    let a = areas.find((x) => x.id === r.areaId);
    if (!a) areas.push(a = { id: r.areaId, name: r.area, color: r.areaColor, roles: [] });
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
      level: derived.code === "-" ? null : derived.code,
      own,
      rule: derived.rule ? unlockRuleText(derived.rule, master.roleName, master.rankName) : null
    });
  }
  const notes = access.see.notes ? await db.select({ id: note.id, at: note.at, text: note.text, by: member.callsign }).from(note).leftJoin(member, eq(member.id, note.byId)).where(eq(note.memberId, memberId)).orderBy(desc(note.at), desc(note.id)) : null;
  const techcheck = access.see.notes ? {
    dlcs: (await db.select({ name: catalogDlc.name }).from(catalogDlc).orderBy(asc(catalogDlc.sort), asc(catalogDlc.name))).map((x) => x.name),
    candidate: !!onboarding$1,
    canOnboard: !!onboarding$1 && access.can.onboard,
    stepOpen: !!(onboarding$1 == null ? void 0 : onboarding$1.steps.some((st) => isTechcheckStep(st.text) && !st.doneOn)),
    recruiterEmpty: !!onboarding$1 && !onboarding$1.recruitedBy
  } : null;
  let discord = null;
  if (access.see.discord) {
    const [link] = await db.select({ externalId: externalIdentity.externalId, displayName: externalIdentity.displayName, confirmedAt: externalIdentity.confirmedAt, linkedAt: externalIdentity.linkedAt, via: externalIdentity.via }).from(externalIdentity).where(and(eq(externalIdentity.memberId, memberId), eq(externalIdentity.provider, "discord"))).limit(1);
    discord = { linked: !!link, externalId: (_j = link == null ? void 0 : link.externalId) != null ? _j : null, displayName: (_k = link == null ? void 0 : link.displayName) != null ? _k : "", confirmed: !!(link == null ? void 0 : link.confirmedAt), linkedAt: (_l = link == null ? void 0 : link.linkedAt) != null ? _l : null, via: (_m = link == null ? void 0 : link.via) != null ? _m : "" };
  }
  let admin = null;
  if (access.admin) {
    const [careers, posts, departments, sections, slots] = await Promise.all([
      db.select({ id: career.id, name: career.name }).from(career).orderBy(asc(career.sort)),
      loadPosts(db),
      db.select().from(orgDepartment).orderBy(asc(orgDepartment.sort), asc(orgDepartment.id)),
      db.select().from(orgSection).orderBy(asc(orgSection.sort), asc(orgSection.id)),
      db.select({ postId: orgPostSlot.postId, departmentId: orgPostSlot.departmentId, sectionId: orgPostSlot.sectionId }).from(orgPostSlot)
    ]);
    const postViews = posts.map((p) => {
      const min = p.minRankId ? ranks.byId.get(p.minRankId) : null;
      return { id: p.id, name: p.name, minRank: min ? { key: min.key, name: min.name } : null, careers: p.careers };
    });
    admin = {
      careerId: person.careerId,
      postIds: person.postIds,
      orgUnitId: person.orgUnitId,
      rankKey: person.rankKey,
      careers,
      /* Auswahl gruppiert nach Bereich im Organigramm, je Gruppe alphabetisch */
      postGroups: groupPostsByPlace(postViews, {
        departments: departments.map((d) => ({ ...d, sections: sections.filter((x) => x.departmentId === d.id) })),
        slots,
        oeLeadPostIds: units.map((u) => u.leadPostId)
      }),
      orgUnits: units.map((u) => ({ id: u.id, name: u.name, kind: u.kind }))
    };
  }
  const hours = await memberHours(db, memberId);
  totals.trainings = hours.totals.trainings;
  const personFeedback = await personFeedbackOf(db, { id: viewer.memberId, permissions: viewer.permissions }, memberId);
  const aarTracking = personFeedback ? await trackingOf(db, memberId, { anonymous: !viewer.permissions.includes("feedback.view"), seeRestricted: viewer.permissions.includes("feedback.worst") }) : null;
  const candidateStatus = await candidateStatusOf(db, memberId, { id: viewer.memberId, permissions: viewer.permissions, isSuperuser: viewer.isSuperuser });
  if (access.self || access.admin) {
    header.heldHours = hours.totals.held;
    header.heldText = hours.held.map((h) => `${String(h.hours).replace(".", ",")} h aus \u201E${h.title}\u201C`).join(", ");
  }
  const { inputs: pIn, avg, labels: pLabels, calc } = await promotionInputs(db, [memberId], now, ranks);
  const pInfo = pIn.get(memberId) ? evaluatePromotion(pIn.get(memberId), avg, now, pLabels, calc.promotion) : null;
  const promotion = pInfo ? { ...pInfo, chip: promotionChip(pInfo) } : null;
  const [plans, requests] = await Promise.all([promotionPlans(db, { memberId }), promotionRequests(db, { pendingOnly: true })]);
  const myReq = requests.find((r) => r.memberId === memberId);
  const plan = (_n = plans[0]) != null ? _n : null;
  const headPlan = plan ? { text: `\u2192 ${plan.to} auszusprechen`, by: plan.by, kind: plan.kind } : myReq ? { text: `\u2192 ${myReq.to} nach Freigabe (AAR)`, by: myReq.by, kind: "regular" } : null;
  const dischargedById = person.dischargedOn ? (_p = (_o = (await db.select({ id: member.dischargedById }).from(member).where(eq(member.id, memberId)))[0]) == null ? void 0 : _o.id) != null ? _p : null : null;
  const dischargedBy = dischargedById ? (_r = (_q = (await db.select({ by: member.callsign }).from(member).where(eq(member.id, dischargedById)))[0]) == null ? void 0 : _q.by) != null ? _r : null : null;
  const perms = viewer.permissions;
  const canSanction = perms.includes("person.sanction") && !access.ownLocked;
  const box = await sanctionBox(db, memberId, now);
  const sanctions = access.see.sanctions || access.self && box.active.length ? { ...box, seeAll: access.see.sanctions, canReset: canSanction && (box.countValue > 0 || box.active.length > 0), selfActive: access.self && box.active.length > 0 } : null;
  const matrix = access.see.sanctions ? { ...await matrixBox(db, { id: viewer.memberId, permissions: perms, isSuperuser: !!viewer.isSuperuser }, memberId, now), canDismiss: perms.includes("person.records") && !access.ownLocked && !person.dischargedOn } : null;
  const zeusAny = (await db.select({ id: missionZeus.missionId }).from(missionZeus).where(eq(missionZeus.memberId, viewer.memberId)).limit(1)).length > 0;
  const matrixOn = access.admin && !access.ownLocked && (sanctionLevelOf(perms) > 0 || zeusAny);
  const ready = perms.includes("person.career") || perms.includes("org.edit") ? (_s = (await careerReadyMap(db, [memberId], now)).get(memberId)) != null ? _s : [] : [];
  return {
    access,
    header: {
      ...header,
      plan: headPlan,
      careerReady: ready.map((r) => r.name),
      discharge: person.dischargedOn ? { on: person.dischargedOn, by: dischargedBy, canReinstate: perms.includes("person.records") && !access.ownLocked } : null
    },
    promotion,
    /** Kürzel und Namen der Bereiche der Beförderungsvoraussetzungen (06.2) */
    promotionLabels: pLabels,
    sanctions,
    matrix,
    matrixOn,
    recordForm: !access.ownLocked && (perms.includes("person.records") || perms.includes("person.sanction")) ? { records: perms.includes("person.records"), effects: perms.includes("person.sanction") } : null,
    rankAdmin: access.can.rank ? {
      ranks: ranks.list.map((r) => ({ id: r.id, name: r.name, track: r.trackName, current: r.id === person.rankId })),
      plans: plans.map((p) => ({ id: p.id, text: `${p.kind === "demotion" ? "Degradierung" : "Bef\xF6rderung"} \u2192 ${p.to} \xB7 auszusprechen`, by: `vorgemerkt von ${p.by} am ${p.created}` }))
    } : null,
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
      onboarding: onboarding$1
    },
    ops,
    records,
    areas,
    notes,
    techcheck,
    discord,
    admin
  };
}

const index_get = defineEventHandler(async (event) => {
  const auth = await requireMember(event);
  const dossier = await loadDossier(useDb(), { memberId: auth.memberId, permissions: auth.permissions, isSuperuser: auth.card.isSuperuser }, idParam(event));
  if (!dossier) throw createError({ statusCode: 404, statusMessage: "Diese Person gibt es nicht." });
  return dossier;
});

export { index_get as default };
//# sourceMappingURL=index.get.mjs.map

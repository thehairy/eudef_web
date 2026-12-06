import { S as ServiceError } from './member-admin.mjs';
import { G as slotKey, H as groupCategory, I as groupShortName, J as normalizeCondition, K as loadMissionState, l as loadMaster, F as canManageMission, L as missionPending, M as gateText, N as drillLiable, O as canEditParticipation, P as buildSlotting, Q as memberNames, E as saveSlotList, R as canEndEarly, S as abortHoursFor, T as endInstant, j as abortHoursLabel, U as sanctionGateInput, V as slotGate, W as checkLimits, X as cloneGroups } from './aar.mjs';
import { n as normalizeBriefing } from './briefing.mjs';
import { t as toBerlin } from './auth.mjs';
import { T as mission, g as auditLog, al as drillAbsenceRequest, m as member, a8 as slotAssignment, D as slot, aw as slotLog, ab as signup, B as slotGroup, ac as missionApproval, aj as missionRejection, ay as briefing, c as career, ax as missionLog$1, aH as dlcConfirmation } from './db.mjs';
import { and, eq, lte, gt, inArray } from 'drizzle-orm';

function teamRank(g) {
  const c = groupCategory(g);
  return c === "lead" ? 2 : c === "sup" ? 1 : 0;
}
function freeSlotsFor(sl, memberId, opts = {}) {
  const out = [];
  sl.input.groups.forEach((g, gi) => {
    const tr = teamRank(g);
    g.slots.forEach((s, i) => {
      var _a;
      const key = slotKey(g.key, i);
      if (sl.input.assignment[key] !== void 0 || !sl.ev.open(g.key, i)) return;
      if (s.fixedMemberId && s.fixedMemberId !== memberId && !sl.fixedHolderAway(s, key)) return;
      if ((_a = opts.dlcMissing) == null ? void 0 : _a.call(opts, key)) return;
      const code = sl.input.codeOf(memberId, s.roleId);
      const w = code === "X" ? 2 : code === "1" || code === "2" ? sl.input.upsPassed >= Number(code) ? 2 : 1 : 0;
      if (w) out.push({ key, weight: w, team: tr * 100 + gi });
    });
  });
  return out;
}
function pickRandom(list, rng = Math.random) {
  var _a;
  let best = list.filter((x) => x.weight === 2);
  if (!best.length) best = [...list];
  if (!best.length) return null;
  const first = Math.min(...best.map((x) => x.team));
  best = best.filter((x) => x.team === first);
  return (_a = best[Math.floor(rng() * best.length)]) != null ? _a : null;
}

function editReview(base, baseAssignment, next, ctx) {
  const idx = (groups, asg) => {
    const m = /* @__PURE__ */ new Map();
    for (const g of groups) {
      g.slots.forEach((s, i) => {
        var _a;
        if (s.id) m.set(s.id, { g, i, occ: asg ? (_a = asg[slotKey(g.key, i)]) != null ? _a : null : null });
      });
    }
    return m;
  };
  const B = idx(base, baseAssignment);
  const N = idx(next);
  const lbl = (g, roleId) => `${groupShortName(g.name)} \xB7 ${ctx.roleName(roleId)}`;
  const deleted = [];
  const switchedOff = [];
  const changed = [];
  const added = [];
  let other = 0;
  for (const [id, o] of B) {
    const os = o.g.slots[o.i];
    const n = N.get(id);
    const label = lbl(o.g, os.roleId);
    const who = o.occ !== null ? ctx.memberName(o.occ) : "";
    if (!n) {
      deleted.push({ label, occupant: o.occ, text: label + (o.occ !== null ? ` \u2013 ${who} wird ausgetragen und muss sich neu slotten` : " (frei)") });
      continue;
    }
    const ns = n.g.slots[n.i];
    if (o.occ !== null && n.g.mode === "off") {
      switchedOff.push({ label, occupant: o.occ, text: `${label} \u2013 Gruppe ausgeschaltet, ${who} wird ausgetragen und muss sich neu slotten` });
      continue;
    }
    const ch = [];
    if (os.roleId !== ns.roleId) ch.push(`Rolle ${ctx.roleName(os.roleId)} \u2192 ${ctx.roleName(ns.roleId)}`);
    if (os.areaId !== ns.areaId) ch.push(`Bereich ${ctx.areaName(os.areaId)} \u2192 ${ctx.areaName(ns.areaId)}`);
    const moved = n.g.key !== o.g.key;
    if (ch.length && o.occ !== null) changed.push({ label, occupant: o.occ, change: ch.join(", "), text: `${label}: ${ch.join(", ")} \u2013 ${who} bleibt eingetragen` });
    else if (ch.length || moved || JSON.stringify(os.condition) !== JSON.stringify(ns.condition) || os.squadKey !== ns.squadKey || os.fixedMemberId !== ns.fixedMemberId || os.note !== ns.note || os.buddyTeam !== ns.buddyTeam || os.dlcIds.join() !== ns.dlcIds.join()) other++;
  }
  for (const g of next) {
    const bg = base.find((x) => x.key === g.key);
    if (bg) {
      const cur = g.slots.map((s) => s.id).filter((id) => id && B.has(id));
      const old = bg.slots.map((s) => s.id).filter((id) => id && N.has(id));
      if (cur.join() !== old.join()) other++;
      if (bg.name !== g.name || bg.note !== g.note || bg.side !== g.side || bg.mode !== g.mode || JSON.stringify(bg.squads) !== JSON.stringify(g.squads)) other++;
    } else other++;
    for (const s of g.slots) if (!s.id || !B.has(s.id)) added.push({ label: lbl(g, s.roleId), occupant: null, text: lbl(g, s.roleId) });
  }
  for (const g of base) if (!next.some((x) => x.key === g.key) && !g.slots.length) other++;
  const lines = [
    ...changed.map((c) => `\u2022 ${c.label}: ${c.change} (betrifft @${ctx.memberName(c.occupant)})`),
    ...deleted.filter((d) => d.occupant !== null).map((d) => `\u2022 ${d.label} entf\xE4llt \u2013 @${ctx.memberName(d.occupant)} bitte neu slotten`),
    ...switchedOff.map((d) => `\u2022 ${d.label}: Gruppe ausgeschaltet \u2013 @${ctx.memberName(d.occupant)} bitte neu slotten`)
  ];
  const affected = [...changed, ...deleted, ...switchedOff].map((x) => x.occupant).filter((x) => x !== null);
  return {
    deleted,
    switchedOff,
    changed,
    added,
    other,
    affected,
    announcement: lines.length ? `\u{1F4E2} ${ctx.heading} \u2013 \xC4nderung an besetzten Slots
${lines.join("\n")}` : ""
  };
}
function reviewLogItems(rv) {
  const items = [
    ...rv.deleted.map((x) => `Gel\xF6scht: ${x.text.replace(" wird ausgetragen und muss sich neu slotten", " wurde ausgetragen")}`),
    ...rv.switchedOff.map((x) => `Ausgetragen: ${x.text.replace(" wird ausgetragen und muss sich neu slotten", " wurde ausgetragen")}`),
    ...rv.changed.map((x) => `Ge\xE4ndert: ${x.text.replace(" bleibt eingetragen", " blieb eingetragen")}`),
    ...rv.added.map((x) => `Neu: ${x.text}`)
  ];
  if (rv.other) items.push(`${rv.other} weitere \xC4nderung${rv.other === 1 ? "" : "en"} (Freigabe, Trupp, Reihenfolge)`);
  return items;
}

async function withMission(db, missionId, fn, now = /* @__PURE__ */ new Date()) {
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx.select({ id: mission.id }).from(mission).where(eq(mission.id, missionId)).for("update");
      if (!row) throw new ServiceError("Mission nicht gefunden.", 404);
      const [st, master] = await Promise.all([loadMissionState(tx, missionId), loadMaster(tx)]);
      return fn({ tx, st, master, now });
    });
  } catch (e) {
    if (isDuplicate(e)) throw new ServiceError("Jemand war schneller \u2013 der Slot ist inzwischen vergeben. Bitte neu laden.", 409);
    throw e;
  }
}
function isDuplicate(e) {
  let cur = e;
  for (let i = 0; i < 4 && cur; i++) {
    if (cur.code === "ER_DUP_ENTRY") return true;
    cur = cur.cause;
  }
  return false;
}
function requireManage(c, v) {
  if (!canManageMission(c.st, { memberId: v.id, permissions: v.permissions })) {
    throw new ServiceError("Nur Zeus, Missionsbauer oder \u201EAlle Missionen verwalten\u201C.", 403);
  }
}
function requireOpenMission(c) {
  if (c.st.m.status !== "published") throw new ServiceError("Die Mission ist nicht ver\xF6ffentlicht.", 409);
}
function slotLabel(c, key) {
  const [gk, i] = [key.slice(0, key.lastIndexOf(":")), Number(key.slice(key.lastIndexOf(":") + 1))];
  const g = c.st.groups.find((x) => x.key === gk);
  const sl = g == null ? void 0 : g.slots[i];
  return g && sl ? `${groupShortName(g.name)} \u2013 ${c.master.roleName(sl.roleId)}` : key;
}
async function log(c, entry) {
  var _a, _b;
  await c.tx.insert(slotLog).values({
    missionId: c.st.m.id,
    slotId: entry.key ? (_a = c.st.slotIdOf.get(entry.key)) != null ? _a : null : null,
    memberId: entry.memberId,
    previousMemberId: (_b = entry.previousMemberId) != null ? _b : null,
    actorId: entry.actorId,
    action: entry.action,
    label: entry.key ? slotLabel(c, entry.key).slice(0, 255) : "",
    at: c.now
  });
}
async function missionLog(c, kind, text, actorId, items = null) {
  await c.tx.insert(missionLog$1).values({ missionId: c.st.m.id, kind, text, items, actorId, at: c.now });
}
async function gateFor(c, memberId) {
  var _a;
  const [m] = await c.tx.select({ dischargedOn: member.dischargedOn }).from(member).where(eq(member.id, memberId));
  const sanc = await sanctionGateInput(c.tx, memberId, c.st.m, c.master);
  return slotGate({
    now: c.now,
    opensAt: c.st.m.signupOpensAt,
    publishedAt: c.st.m.publishedAt,
    pendingApproval: missionPending(c.st, c.master).pending,
    discharged: !!(m == null ? void 0 : m.dischargedOn),
    banUntil: (_a = sanc.banUntil) != null ? _a : null,
    waitHours: sanc.waitHours,
    waitSrc: sanc.waitSrc
  });
}
const fmtTs = (d) => {
  const t = toBerlin(d);
  return `${String(t.day).padStart(2, "0")}.${String(t.month).padStart(2, "0")}.${t.year} ${String(t.hour).padStart(2, "0")}:${String(t.minute).padStart(2, "0")}`;
};
async function requireGate(c, memberId) {
  requireOpenMission(c);
  const gate = await gateFor(c, memberId);
  if (!gate.ok) {
    throw new ServiceError(gate.why === "pending" ? "Die Mission wartet auf Genehmigung \u2013 Anmeldung und Slotten sind gesperrt." : gate.why === "open" ? "Die Anmeldung ist noch nicht offen." : gateText(gate, fmtTs), 409);
  }
}
async function missingDlcs(c, memberId, key) {
  var _a;
  const need = new Set(c.st.dlcIds);
  if (key) {
    const ref = c.st.groups.flatMap((g) => g.slots.map((x, i) => ({ k: slotKey(g.key, i), x }))).find((r) => r.k === key);
    for (const d of (_a = ref == null ? void 0 : ref.x.dlcIds) != null ? _a : []) need.add(d);
  }
  if (!need.size) return [];
  const ok = await c.tx.select({ dlcId: dlcConfirmation.dlcId }).from(dlcConfirmation).where(and(eq(dlcConfirmation.missionId, c.st.m.id), eq(dlcConfirmation.memberId, memberId)));
  const have = new Set(ok.map((x) => x.dlcId));
  return [...need].filter((d) => !have.has(d));
}
async function confirmDlcIds(c, memberId, dlcIds) {
  if (!dlcIds.length) return;
  await c.tx.insert(dlcConfirmation).values(dlcIds.map((dlcId) => ({ missionId: c.st.m.id, memberId, dlcId, confirmedAt: c.now }))).onDuplicateKeyUpdate({ set: { confirmedAt: c.now } });
}
async function dlcGuard(c, memberId, key, confirmed) {
  const miss = await missingDlcs(c, memberId, key);
  if (!miss.length) return;
  if (!confirmed) {
    throw new ServiceError(`Ben\xF6tigt ${miss.map((d) => {
      var _a;
      return (_a = c.master.dlcs.get(d)) != null ? _a : "DLC";
    }).join(" & ")}. Stelle sicher, dass du es besitzt.`, 409, [`DLC: ${miss.map((d) => c.master.dlcs.get(d)).join(", ")}`]);
  }
  await confirmDlcIds(c, memberId, miss);
}
async function removeAssignment(c, memberId) {
  await c.tx.delete(slotAssignment).where(and(eq(slotAssignment.missionId, c.st.m.id), eq(slotAssignment.memberId, memberId)));
  for (const [k, m] of Object.entries(c.st.assignment)) {
    if (m !== memberId) continue;
    delete c.st.assignment[k];
    const def = slotDefOf(c, k);
    if ((def == null ? void 0 : def.id) && def.fixedMemberId === memberId) {
      await c.tx.update(slot).set({ fixedMemberId: null }).where(eq(slot.id, def.id));
      def.fixedMemberId = null;
    }
  }
}
async function insertAssignment(c, key, memberId, opts) {
  const slotId = c.st.slotIdOf.get(key);
  if (!slotId) throw new ServiceError("Diesen Slot gibt es nicht mehr.", 404);
  await c.tx.insert(slotAssignment).values({
    missionId: c.st.m.id,
    slotId,
    memberId,
    assignedAt: c.now,
    assignedById: opts.by,
    zeusConfirmedAt: opts.zeus ? c.now : null,
    zeusConfirmedById: opts.zeus ? opts.by : null,
    random: !!opts.random
  });
  c.st.assignment[key] = memberId;
}
async function ensureYes(c, memberId) {
  var _a;
  const cur = (_a = c.st.signups.get(memberId)) == null ? void 0 : _a.status;
  if (cur === "yes") return;
  await c.tx.insert(signup).values({ missionId: c.st.m.id, memberId, status: "yes", comment: "" }).onDuplicateKeyUpdate({ set: { status: "yes" } });
}
async function isDrillExempt(c, memberId) {
  const [r] = await c.tx.select({ exempt: career.exemptFromDrills }).from(member).leftJoin(career, eq(career.id, member.careerId)).where(eq(member.id, memberId));
  return !!(r == null ? void 0 : r.exempt);
}
async function upsertAbsence(c, memberId, reason, by) {
  const confirmed = by.permissions.includes("signup.offConfirm");
  await c.tx.insert(drillAbsenceRequest).values({
    missionId: c.st.m.id,
    memberId,
    reason,
    status: confirmed ? "approved" : "pending",
    requestedById: by.id,
    requestedAt: c.now,
    decidedById: confirmed ? by.id : null,
    decidedAt: confirmed ? c.now : null
  }).onDuplicateKeyUpdate({ set: { reason, status: confirmed ? "approved" : "pending", decidedById: confirmed ? by.id : null, decidedAt: confirmed ? c.now : null, decisionReason: "" } });
}
async function setSignup(db, v, missionId, input, now = /* @__PURE__ */ new Date()) {
  return withMission(db, missionId, async (c) => {
    var _a, _b;
    requireOpenMission(c);
    if (missionPending(c.st, c.master).pending) throw new ServiceError("Die Mission wartet auf Genehmigung \u2013 R\xFCckmeldungen sind gesperrt.", 409);
    const cur = (_a = c.st.signups.get(v.id)) == null ? void 0 : _a.status;
    if (cur === "reserve" && input.status !== "no") throw new ServiceError("Du stehst auf Reserve. Du kannst nur absagen.", 409);
    if (input.status === "yes" || input.status === "later") {
      const gate = await gateFor(c, v.id);
      if (gate.why === "ban" || gate.why === "left") throw new ServiceError(gateText(gate, fmtTs), 409);
    }
    const comment = input.comment.trim().slice(0, 512);
    const liable = drillLiable(c.st.m.type, await isDrillExempt(c, v.id));
    if (input.status === "yes") await dlcGuard(c, v.id, null, !!input.dlcConfirmed);
    await c.tx.insert(signup).values({ missionId, memberId: v.id, status: input.status, comment }).onDuplicateKeyUpdate({ set: { status: input.status, comment } });
    if (input.status === "no") {
      const slot = (_b = Object.entries(c.st.assignment).find(([, m]) => m === v.id)) == null ? void 0 : _b[0];
      if (slot) {
        await removeAssignment(c, v.id);
        await log(c, { action: "leave", key: slot, memberId: v.id, actorId: v.id });
      }
      if (liable && comment) await upsertAbsence(c, v.id, comment, v);
      else if (liable) await c.tx.delete(drillAbsenceRequest).where(and(eq(drillAbsenceRequest.missionId, missionId), eq(drillAbsenceRequest.memberId, v.id)));
    } else if (liable) {
      await c.tx.delete(drillAbsenceRequest).where(and(eq(drillAbsenceRequest.missionId, missionId), eq(drillAbsenceRequest.memberId, v.id)));
    }
  }, now);
}
async function setReserve(db, v, missionId, memberId, on, now = /* @__PURE__ */ new Date()) {
  return withMission(db, missionId, async (c) => {
    var _a;
    requireOpenMission(c);
    const cur = c.st.signups.get(memberId);
    if (on) {
      await c.tx.insert(signup).values({ missionId, memberId, status: "reserve", comment: "" }).onDuplicateKeyUpdate({ set: { status: "reserve" } });
      const slot = (_a = Object.entries(c.st.assignment).find(([, m]) => m === memberId)) == null ? void 0 : _a[0];
      if (slot) {
        await removeAssignment(c, memberId);
        await log(c, { action: "zeus_remove", key: slot, memberId, actorId: v.id });
      }
    } else if ((cur == null ? void 0 : cur.status) === "reserve") {
      await c.tx.update(signup).set({ status: "later" }).where(and(eq(signup.missionId, missionId), eq(signup.memberId, memberId)));
    }
  }, now);
}
const PART_LABEL = { yes: "Ja", later: "Sp\xE4ter", no: "Nein", remove: "Anmeldung entfernt" };
async function editParticipation(db, v, missionId, memberId, input, now = /* @__PURE__ */ new Date()) {
  return withMission(db, missionId, async (c) => {
    var _a, _b;
    if (!canEditParticipation(c.st, { memberId: v.id, permissions: v.permissions })) {
      throw new ServiceError("Teilnahmen \xE4ndern d\xFCrfen Zeus, Missionsbauer und alle mit \u201EMissionen erstellen\u201C.", 403);
    }
    requireOpenMission(c);
    const [m] = await c.tx.select({ callsign: member.callsign, discharged: member.dischargedOn }).from(member).where(eq(member.id, memberId));
    if (!m) throw new ServiceError("Mitglied nicht gefunden.", 404);
    if (m.discharged && input.status !== "no" && input.status !== "remove") throw new ServiceError("Das Mitglied ist ausgeschieden.", 409);
    const comment = input.comment.trim().slice(0, 512);
    const cur = c.st.signups.get(memberId);
    if (input.status === "remove" && !cur) throw new ServiceError("Das Mitglied hat keine R\xFCckmeldung.", 409);
    const slot = (_a = Object.entries(c.st.assignment).find(([, x]) => x === memberId)) == null ? void 0 : _a[0];
    if (slot && (input.status === "no" || input.status === "remove")) {
      await removeAssignment(c, memberId);
      await log(c, { action: "zeus_remove", key: slot, memberId, actorId: v.id });
    }
    const liable = drillLiable(c.st.m.type, await isDrillExempt(c, memberId));
    const dropAbsence = () => c.tx.delete(drillAbsenceRequest).where(and(eq(drillAbsenceRequest.missionId, missionId), eq(drillAbsenceRequest.memberId, memberId)));
    if (input.status === "remove") {
      await c.tx.delete(signup).where(and(eq(signup.missionId, missionId), eq(signup.memberId, memberId)));
      await dropAbsence();
    } else {
      await c.tx.insert(signup).values({ missionId, memberId, status: input.status, comment }).onDuplicateKeyUpdate({ set: { status: input.status, comment } });
      if (input.status === "no" && liable && comment) await upsertAbsence(c, memberId, comment, v);
      else if (liable) await dropAbsence();
    }
    const before = cur ? (_b = PART_LABEL[cur.status]) != null ? _b : cur.status === "reserve" ? "Reserve" : cur.status : "ohne R\xFCckmeldung";
    await missionLog(c, "details", `${v.callsign} hat die Teilnahme von ${m.callsign} ge\xE4ndert: ${before} \u2192 ${PART_LABEL[input.status]}${comment && input.status !== "remove" ? ` (\u201E${comment}\u201C)` : ""}.`, v.id);
  }, now);
}
async function decideAbsence(db, v, missionId, memberId, approve, reason, now = /* @__PURE__ */ new Date()) {
  if (!v.permissions.includes("signup.offConfirm")) throw new ServiceError("Keine Berechtigung.", 403);
  if (!approve && !reason.trim()) throw new ServiceError("Bitte begr\xFCnde die Ablehnung.", 400);
  const res = await db.update(drillAbsenceRequest).set({ status: approve ? "approved" : "rejected", decidedById: v.id, decidedAt: now, decisionReason: reason.trim().slice(0, 512) }).where(and(eq(drillAbsenceRequest.missionId, missionId), eq(drillAbsenceRequest.memberId, memberId)));
  if (!res[0].affectedRows) throw new ServiceError("Keine Abmeldung gefunden.", 404);
}
async function confirmDlcs(db, v, missionId, dlcIds, now = /* @__PURE__ */ new Date()) {
  return withMission(db, missionId, (c) => confirmDlcIds(c, v.id, dlcIds.filter((d) => c.master.dlcs.has(d))), now);
}
async function joinSlot(c, sl, memberId, key, opts) {
  var _a, _b;
  const res = sl.canJoin(memberId, key);
  if (!res.ok) throw new ServiceError(res.reason, 409);
  const prev = (_a = Object.entries(c.st.assignment).find(([, m]) => m === memberId)) == null ? void 0 : _a[0];
  if (prev) {
    await removeAssignment(c, memberId);
    await log(c, { action: "leave", key: prev, memberId, actorId: opts.actorId });
  }
  await insertAssignment(c, key, memberId, { by: opts.actorId, random: opts.action === "random" || opts.action === "auto" });
  await ensureYes(c, memberId);
  await log(c, { action: res.withoutUnlock ? "no_unlock" : (_b = opts.action) != null ? _b : "take", key, memberId, actorId: opts.actorId });
  return { key, withoutUnlock: res.withoutUnlock };
}
async function takeSlot(db, v, missionId, key, opts = {}, now = /* @__PURE__ */ new Date()) {
  return withMission(db, missionId, async (c) => {
    var _a;
    await requireGate(c, v.id);
    if (((_a = c.st.signups.get(v.id)) == null ? void 0 : _a.status) === "reserve") throw new ServiceError("Du stehst auf Reserve.", 409);
    await dlcGuard(c, v.id, key, !!opts.dlcConfirmed);
    const sl = await buildSlotting(c.tx, c.st, c.master, [v.id], c.now);
    return joinSlot(c, sl, v.id, key, { actorId: v.id });
  }, now);
}
async function takeOverSlot(db, v, missionId, key, opts = {}, now = /* @__PURE__ */ new Date()) {
  return withMission(db, missionId, async (c) => {
    var _a;
    await requireGate(c, v.id);
    await dlcGuard(c, v.id, key, !!opts.dlcConfirmed);
    const sl = await buildSlotting(c.tx, c.st, c.master, [v.id], c.now);
    const res = sl.canTakeOver(v.id, key);
    if (!res.ok) throw new ServiceError(res.reason, 409);
    await removeAssignment(c, res.displaced);
    await log(c, { action: "displaced", key, memberId: res.displaced, previousMemberId: null, actorId: v.id });
    const prev = (_a = Object.entries(c.st.assignment).find(([, m]) => m === v.id)) == null ? void 0 : _a[0];
    if (prev) {
      await removeAssignment(c, v.id);
      await log(c, { action: "leave", key: prev, memberId: v.id, actorId: v.id });
    }
    await insertAssignment(c, key, v.id, { by: v.id });
    await ensureYes(c, v.id);
    await log(c, { action: "take_over", key, memberId: v.id, previousMemberId: res.displaced, actorId: v.id });
    return { key, displaced: res.displaced };
  }, now);
}
async function leaveSlot(db, v, missionId, now = /* @__PURE__ */ new Date()) {
  return withMission(db, missionId, async (c) => {
    var _a;
    requireOpenMission(c);
    const key = (_a = Object.entries(c.st.assignment).find(([, m]) => m === v.id)) == null ? void 0 : _a[0];
    if (!key) throw new ServiceError("Du hast keinen Slot.", 409);
    await removeAssignment(c, v.id);
    await log(c, { action: "leave", key, memberId: v.id, actorId: v.id });
  }, now);
}
async function randomFor(c, memberId, actorId, action, rng) {
  const sl = await buildSlotting(c.tx, c.st, c.master, [memberId], c.now);
  const confirmed = new Set((await c.tx.select({ dlcId: dlcConfirmation.dlcId }).from(dlcConfirmation).where(and(eq(dlcConfirmation.missionId, c.st.m.id), eq(dlcConfirmation.memberId, memberId)))).map((x) => x.dlcId));
  const dlcOf = new Map(c.st.groups.flatMap((g) => g.slots.map((x, i) => [slotKey(g.key, i), x.dlcIds])));
  const pick = pickRandom(freeSlotsFor(sl, memberId, { dlcMissing: (k) => {
    var _a;
    return ((_a = dlcOf.get(k)) != null ? _a : []).some((d) => !confirmed.has(d));
  } }), rng);
  if (!pick) return null;
  await insertAssignment(c, pick.key, memberId, { by: actorId, random: true });
  await ensureYes(c, memberId);
  await log(c, { action, key: pick.key, memberId, actorId });
  return pick.key;
}
async function randomSlot(db, v, missionId, opts = {}, now = /* @__PURE__ */ new Date(), rng = Math.random) {
  return withMission(db, missionId, async (c) => {
    var _a;
    await requireGate(c, v.id);
    if (Object.values(c.st.assignment).includes(v.id)) throw new ServiceError("Du hast schon einen Slot.", 409);
    const st = (_a = c.st.signups.get(v.id)) == null ? void 0 : _a.status;
    if (st === "reserve" || st === "no") throw new ServiceError("Mit dieser R\xFCckmeldung kannst du nicht slotten.", 409);
    await dlcGuard(c, v.id, null, !!opts.dlcConfirmed);
    const key = await randomFor(c, v.id, v.id, "random", rng);
    if (!key) throw new ServiceError("Kein freier Slot mit deiner Freigabe.", 409);
    return { key };
  }, now);
}
async function autoAssign(db, v, missionId, now = /* @__PURE__ */ new Date(), rng = Math.random) {
  return withMission(db, missionId, async (c) => {
    requireManage(c, v);
    requireOpenMission(c);
    const slotted = new Set(Object.values(c.st.assignment));
    const todo = [...c.st.signups.entries()].filter(([id, x]) => x.status === "yes" && !slotted.has(id)).map(([id]) => id).sort((a, b) => a - b);
    let placed = 0;
    const waiting = [];
    for (const id of todo) {
      if (!(await gateFor(c, id)).ok) {
        waiting.push(id);
        continue;
      }
      if (await randomFor(c, id, v.id, "auto", rng)) placed++;
    }
    return { placed, left: todo.length - placed, waiting: waiting.length };
  }, now);
}
async function autoAssignDue(db, now = /* @__PURE__ */ new Date(), rng = Math.random) {
  const due = await db.select({ id: mission.id }).from(mission).where(and(eq(mission.status, "published"), lte(mission.startsAt, now), gt(mission.endsAt, now)));
  if (!due.length) return [];
  const done = new Set((await db.select({ id: auditLog.entityId }).from(auditLog).where(and(eq(auditLog.action, "mission.autoassign"), inArray(auditLog.entityId, due.map((d) => String(d.id)))))).map((d) => Number(d.id)));
  const out = [];
  for (const { id } of due) {
    if (done.has(id)) continue;
    out.push(await withMission(db, id, async (c) => {
      const slotted = new Set(Object.values(c.st.assignment));
      const todo = [...c.st.signups.entries()].filter(([mid, x]) => x.status === "yes" && !slotted.has(mid)).map(([mid]) => mid).sort((a, b) => a - b);
      let placed = 0;
      for (const mid of todo) {
        const g = await gateFor(c, mid);
        if (!g.ok && (g.why === "ban" || g.why === "wait" || g.why === "left")) continue;
        if (await randomFor(c, mid, null, "auto", rng)) placed++;
      }
      await c.tx.insert(auditLog).values({ actorId: null, action: "mission.autoassign", entity: "mission", entityId: String(id), data: { placed, left: todo.length - placed } });
      return { missionId: id, placed, left: todo.length - placed };
    }, now));
  }
  return out;
}
async function setFixedHolder(c, key, memberId) {
  const slotId = c.st.slotIdOf.get(key);
  if (memberId !== null) {
    const others = c.st.groups.flatMap((g) => g.slots).filter((x) => x.id && x.id !== slotId && x.fixedMemberId === memberId).map((x) => x.id);
    if (others.length) await c.tx.update(slot).set({ fixedMemberId: null }).where(inArray(slot.id, others));
  }
  await c.tx.update(slot).set({ fixedMemberId: memberId }).where(eq(slot.id, slotId));
  for (const g of c.st.groups) for (const x of g.slots) {
    if (x.id === slotId) x.fixedMemberId = memberId;
    else if (memberId !== null && x.fixedMemberId === memberId) x.fixedMemberId = null;
  }
}
function slotDefOf(c, key) {
  var _a;
  const slotId = c.st.slotIdOf.get(key);
  return (_a = c.st.groups.flatMap((g) => g.slots).find((x) => x.id === slotId)) != null ? _a : null;
}
async function zeusAssign(db, v, missionId, key, memberId, opts = {}) {
  return withMission(db, missionId, async (c) => {
    var _a, _b;
    requireManage(c, v);
    if (c.st.m.status === "ended" || c.st.m.status === "cancelled") throw new ServiceError("Die Mission ist abgeschlossen.", 409);
    if (!c.st.slotIdOf.has(key)) throw new ServiceError("Diesen Slot gibt es nicht mehr.", 404);
    const [m] = await c.tx.select({ id: member.id, discharged: member.dischargedOn }).from(member).where(eq(member.id, memberId));
    if (!m || m.discharged) throw new ServiceError("Mitglied nicht gefunden.", 404);
    if (opts.fixed !== void 0) {
      const want = opts.fixed ? memberId : null;
      if (((_a = slotDefOf(c, key)) == null ? void 0 : _a.fixedMemberId) !== want || opts.fixed) await setFixedHolder(c, key, want);
    }
    const prev = (_b = c.st.assignment[key]) != null ? _b : null;
    if (prev === memberId) {
      await c.tx.update(slotAssignment).set({ zeusConfirmedAt: c.now, zeusConfirmedById: v.id }).where(eq(slotAssignment.slotId, c.st.slotIdOf.get(key)));
      await log(c, { action: "zeus_confirm", key, memberId, actorId: v.id });
      return;
    }
    if (prev !== null) {
      await removeAssignment(c, prev);
      await log(c, { action: "displaced", key, memberId: prev, actorId: v.id });
    }
    await removeAssignment(c, memberId);
    await insertAssignment(c, key, memberId, { by: v.id, zeus: true });
    await ensureYes(c, memberId);
    await log(c, { action: "zeus_assign", key, memberId, previousMemberId: prev, actorId: v.id });
  }, opts.now);
}
async function zeusConfirm(db, v, missionId, key, now = /* @__PURE__ */ new Date()) {
  return withMission(db, missionId, async (c) => {
    requireManage(c, v);
    const occ = c.st.assignment[key];
    if (occ === void 0) throw new ServiceError("Der Slot ist frei.", 409);
    await c.tx.update(slotAssignment).set({ zeusConfirmedAt: c.now, zeusConfirmedById: v.id }).where(eq(slotAssignment.slotId, c.st.slotIdOf.get(key)));
    await log(c, { action: "zeus_confirm", key, memberId: occ, actorId: v.id });
  }, now);
}
async function zeusRemove(db, v, missionId, key, now = /* @__PURE__ */ new Date()) {
  return withMission(db, missionId, async (c) => {
    var _a, _b, _c;
    requireManage(c, v);
    if (!c.st.slotIdOf.has(key)) throw new ServiceError("Diesen Slot gibt es nicht mehr.", 404);
    const occ = c.st.assignment[key];
    const fixed = (_b = (_a = slotDefOf(c, key)) == null ? void 0 : _a.fixedMemberId) != null ? _b : null;
    if (occ === void 0 && fixed === null) throw new ServiceError("Der Slot ist frei.", 409);
    if (occ !== void 0) {
      await removeAssignment(c, occ);
      await log(c, { action: "zeus_remove", key, memberId: occ, actorId: v.id });
    } else {
      await setFixedHolder(c, key, null);
      const names = await memberNames(c.tx, [fixed]);
      await missionLog(c, "details", `Reservierung von ${slotLabel(c, key)} f\xFCr ${(_c = names.get(fixed)) != null ? _c : "Ehemaliges Mitglied"} aufgehoben.`, v.id);
    }
  }, now);
}
async function setGroupOpen(db, v, missionId, groupKey, open, now = /* @__PURE__ */ new Date()) {
  return withMission(db, missionId, async (c) => {
    requireManage(c, v);
    const g = c.st.groups.find((x) => x.key === groupKey);
    if (!g) throw new ServiceError("Gruppe nicht gefunden.", 404);
    if (g.mode !== "on_demand") throw new ServiceError("Nur Gruppen \u201Ebei Bedarf\u201C lassen sich freigeben.", 400);
    await c.tx.update(slotGroup).set({ isOpen: open }).where(eq(slotGroup.id, g.id));
    await missionLog(c, "details", `${groupShortName(g.name)} ${open ? "freigegeben" : "wieder geschlossen"}.`, v.id);
  }, now);
}
function sanitizeGroups(raw, master) {
  const areaIds = new Set(master.areas.map((a) => a.id));
  const keys = /* @__PURE__ */ new Set();
  return raw.map((g, gi) => {
    var _a;
    let key = (g.key || `t${gi}`).replace(/[^\w-]/g, "").slice(0, 32) || `t${gi}`;
    while (keys.has(key)) key = `${key}x`;
    keys.add(key);
    const squads = g.squads.filter((q) => q.key).map((q) => {
      var _a2;
      return { key: q.key.slice(0, 8), name: q.name.slice(0, 128), note: ((_a2 = q.note) != null ? _a2 : "").slice(0, 512) };
    });
    return {
      id: g.id,
      key,
      name: g.name.trim().slice(0, 128) || "Team",
      kind: ["fuehrung", "gruppe", "unterstuetzung", "trupp", "ausbildung"].includes(g.kind) ? g.kind : "gruppe",
      side: ["", "BLUFOR", "OPFOR", "INDFOR", "ZIVIL"].includes(g.side) ? g.side : "",
      mode: ["on", "on_demand", "off"].includes(g.mode) ? g.mode : "on",
      isOpen: !!g.isOpen,
      note: ((_a = g.note) != null ? _a : "").slice(0, 512),
      squads,
      slots: g.slots.map((x) => {
        var _a2, _b, _c, _d;
        const role = master.roles.get(x.roleId);
        if (!role) throw new ServiceError("Unbekannte Rolle in der Slotliste.", 400);
        return {
          id: x.id,
          roleId: x.roleId,
          areaId: areaIds.has(x.areaId) ? x.areaId : role.areaId,
          condition: normalizeCondition(x.condition),
          squadKey: squads.some((q) => q.key === x.squadKey) || x.squadKey === "L" ? x.squadKey : "",
          fixedMemberId: (_a2 = x.fixedMemberId) != null ? _a2 : null,
          buddyTeam: (_b = x.buddyTeam) != null ? _b : null,
          note: ((_c = x.note) != null ? _c : "").slice(0, 512),
          dlcIds: ((_d = x.dlcIds) != null ? _d : []).filter((d) => master.dlcs.has(d))
        };
      })
    };
  });
}
function limitErrors(base, next, master) {
  const active = (gs) => gs.filter((g) => g.mode !== "off");
  const before = new Set(checkLimits(active(base), master.limits, master.roleName).filter((v) => v.max).map((v) => v.key));
  return checkLimits(active(next), master.limits, master.roleName).filter((v) => v.max && !before.has(v.key)).map((v) => v.text);
}
async function previewSlotEdit(db, v, missionId, input) {
  return withMission(db, missionId, async (c) => {
    requireManage(c, v);
    return reviewOf(c, v, input);
  });
}
async function reviewOf(c, v, input) {
  if (input.limitsOverridden !== c.st.m.limitsOverridden && !v.permissions.includes("mission.manage")) {
    throw new ServiceError("\u201ESlotlimits \xFCberschreiben\u201C darf nur \u201EAlle Missionen verwalten\u201C umschalten.", 403);
  }
  const next = sanitizeGroups(input.groups, c.master);
  const names = await memberNames(c.tx, Object.values(c.st.assignment));
  const rv = editReview(c.st.groups, c.st.assignment, next, {
    roleName: c.master.roleName,
    areaName: c.master.areaName,
    memberName: (id) => {
      var _a;
      return (_a = names.get(id)) != null ? _a : "Ehemaliges Mitglied";
    },
    heading: c.st.m.title
  });
  const limits = input.limitsOverridden ? [] : limitErrors(c.st.groups, next, c.master);
  const after = missionPending({ ...c.st, groups: next, m: { ...c.st.m, limitsOverridden: input.limitsOverridden } }, c.master);
  const before = new Map(c.st.groups.flatMap((g) => g.slots).filter((x) => x.id).map((x) => [x.id, x.fixedMemberId]));
  const moves = [];
  const holders = [...new Set(next.flatMap((g) => g.slots.map((x) => x.fixedMemberId)).filter((x) => !!x))];
  const hn = await memberNames(c.tx, holders);
  for (const g of next) {
    if (g.mode === "off") continue;
    g.slots.forEach((x) => {
      var _a, _b, _c, _d;
      if (!x.fixedMemberId || x.id && before.get(x.id) === x.fixedMemberId) return;
      const occ = x.id ? (_b = (_a = Object.entries(c.st.assignment).find(([k]) => c.st.slotIdOf.get(k) === x.id)) == null ? void 0 : _a[1]) != null ? _b : null : null;
      if (occ === x.fixedMemberId) return;
      const label = `${groupShortName(g.name)} \u2013 ${c.master.roleName(x.roleId)}`;
      moves.push(`${(_c = hn.get(x.fixedMemberId)) != null ? _c : "Mitglied"} wird fest auf ${label} eingeteilt${occ ? ` (statt ${(_d = names.get(occ)) != null ? _d : "Ehemaliges Mitglied"})` : ""}.`);
    });
  }
  return { next, review: rv, fixedMoves: moves, limitErrors: limits, needsApproval: after.pending, approvalIssues: after.fresh.map((i) => i.text) };
}
async function placeFixedHolders(c, v) {
  var _a;
  const before = new Map(c.st.groups.flatMap((g) => g.slots).filter((x) => x.id).map((x) => [x.id, x.fixedMemberId]));
  c.st = await loadMissionState(c.tx, c.st.m.id);
  for (const g of c.st.groups) {
    if (g.mode === "off") continue;
    for (const [i, x] of g.slots.entries()) {
      const holder = x.fixedMemberId;
      if (!holder || x.id && before.get(x.id) === holder) continue;
      const key = slotKey(g.key, i);
      const prev = (_a = c.st.assignment[key]) != null ? _a : null;
      if (prev === holder) continue;
      const [m] = await c.tx.select({ discharged: member.dischargedOn }).from(member).where(eq(member.id, holder));
      if (!m || m.discharged) continue;
      if (prev !== null) {
        await removeAssignment(c, prev);
        await log(c, { action: "displaced", key, memberId: prev, actorId: v.id });
      }
      await removeAssignment(c, holder);
      await insertAssignment(c, key, holder, { by: v.id, zeus: true });
      await ensureYes(c, holder);
      await log(c, { action: "zeus_assign", key, memberId: holder, previousMemberId: prev, actorId: v.id });
    }
  }
}
async function saveSlotEdit(db, v, missionId, input, now = /* @__PURE__ */ new Date()) {
  return withMission(db, missionId, async (c) => {
    var _a, _b;
    requireManage(c, v);
    if (c.st.m.status === "ended" || c.st.m.status === "cancelled") throw new ServiceError("Die Mission ist abgeschlossen.", 409);
    const r = await reviewOf(c, v, input);
    if (r.limitErrors.length) throw new ServiceError(`Begrenzung \xFCberschritten: ${r.limitErrors.join("; ")}`, 409);
    await saveSlotList(c.tx, { missionId }, r.next);
    await c.tx.update(mission).set({ limitsOverridden: input.limitsOverridden, changedById: v.id }).where(eq(mission.id, missionId));
    const items = reviewLogItems(r.review);
    if (items.length) await missionLog(c, "slots_changed", `${v.callsign} hat die Slotliste ge\xE4ndert${input.announce && r.review.announcement ? " \xB7 im Discord angek\xFCndigt" : ""}:`, v.id, items);
    if (input.announce && r.review.announcement) await missionLog(c, "announcement", r.review.announcement, v.id);
    for (const d of r.review.deleted) if (d.occupant !== null) await log(c, { action: "slot_changed", memberId: d.occupant, actorId: v.id });
    for (const d of r.review.switchedOff) {
      const key = (_b = (_a = Object.entries(c.st.assignment).find(([, m]) => m === d.occupant)) == null ? void 0 : _a[0]) != null ? _b : null;
      await log(c, { action: "group_off", key, memberId: d.occupant, actorId: v.id });
      await removeAssignment(c, d.occupant);
    }
    await placeFixedHolders(c, v);
    return { needsApproval: r.needsApproval, announcement: input.announce ? r.review.announcement : "" };
  }, now);
}
function snapshotOf(st) {
  return cloneGroups(st.groups);
}
async function approveMission(db, v, missionId, now = /* @__PURE__ */ new Date()) {
  if (!v.permissions.includes("mission.approve")) throw new ServiceError("Keine Berechtigung zum Genehmigen.", 403);
  return withMission(db, missionId, async (c) => {
    const ps = missionPending(c.st, c.master);
    if (!ps.pending && c.st.m.status !== "pending_approval") throw new ServiceError("Es gibt nichts zu genehmigen.", 409);
    const keys = ps.issues.map((i) => i.key);
    await c.tx.insert(missionApproval).values({ missionId, snapshot: snapshotOf(c.st), approvedKeys: keys, approvedById: v.id, approvedAt: c.now }).onDuplicateKeyUpdate({ set: { snapshot: snapshotOf(c.st), approvedKeys: keys, approvedById: v.id, approvedAt: c.now } });
    if (c.st.m.status === "pending_approval") {
      await c.tx.update(mission).set({ status: "published", publishedAt: c.now }).where(eq(mission.id, missionId));
      await missionLog(c, "published", "Mission ver\xF6ffentlicht.", v.id);
    }
    await missionLog(c, "approved", `${v.callsign} hat genehmigt.`, v.id, ps.fresh.map((i) => i.text));
  }, now);
}
async function rejectMission(db, v, missionId, reason, now = /* @__PURE__ */ new Date()) {
  if (!v.permissions.includes("mission.approve")) throw new ServiceError("Keine Berechtigung zum Ablehnen.", 403);
  const why = reason.trim().slice(0, 1e3);
  if (!why) throw new ServiceError("Bitte begr\xFCnde die Ablehnung.", 400);
  return withMission(db, missionId, async (c) => {
    await c.tx.insert(missionRejection).values({ missionId, reason: why, rejectedById: v.id, rejectedAt: c.now });
    if (!c.st.approval) {
      await c.tx.update(mission).set({ status: "rejected" }).where(eq(mission.id, missionId));
      await missionLog(c, "rejected", `${v.callsign} hat abgelehnt: \u201E${why}\u201C \u2013 zur\xFCck an den Ersteller.`, v.id);
      return { reset: false };
    }
    const snap = c.st.approval.snapshot;
    await saveSlotList(c.tx, { missionId }, sanitizeGroups(snap, c.master));
    await missionLog(c, "reset", `${v.callsign} hat eine \xC4nderung abgelehnt (\u201E${why}\u201C) \u2013 Slotliste auf den genehmigten Stand zur\xFCckgesetzt.`, v.id);
    return { reset: true };
  }, now);
}
async function endMission(db, v, missionId, input, now = /* @__PURE__ */ new Date()) {
  return withMission(db, missionId, async (c) => {
    var _a;
    if (!canManageMission(c.st, { memberId: v.id, permissions: v.permissions })) {
      throw new ServiceError("Beenden d\xFCrfen Hauptzeus, Missionsbauer und \u201EAlle Missionen verwalten\u201C.", 403);
    }
    if (!canEndEarly(c.st.m, c.now)) {
      throw new ServiceError(c.now < c.st.m.startsAt ? "Die Mission hat noch nicht begonnen." : "Die Mission l\xE4uft nicht (mehr).", 409);
    }
    const type = c.st.m.type;
    const options = abortHoursFor(type).map((x) => x.key);
    const reason = input.reason.trim().slice(0, 512);
    let hours = null;
    if (input.aborted && options.length) {
      if (!input.hours || !options.includes(input.hours)) throw new ServiceError("Bitte w\xE4hlen, wie die Stunden gutgeschrieben werden.", 400);
      hours = input.hours;
    } else if (input.aborted) {
      hours = "none";
    }
    const end = endInstant(c.now);
    await c.tx.update(mission).set({
      endsAt: end,
      plannedEndsAt: (_a = c.st.m.plannedEndsAt) != null ? _a : c.st.m.endsAt,
      abortedAt: input.aborted ? end : null,
      abortReason: input.aborted ? reason : "",
      abortHours: hours,
      changedById: v.id
    }).where(eq(mission.id, missionId));
    const text = input.aborted ? `${v.callsign} hat die Mission abgebrochen${reason ? `: \u201E${reason}\u201C` : ""}.${options.length && hours ? ` Stunden: ${abortHoursLabel(hours)}.` : ""}` : `${v.callsign} hat die Mission vorzeitig beendet.`;
    await missionLog(c, "ended", text, v.id);
    await c.tx.insert(auditLog).values({ actorId: v.id, action: input.aborted ? "mission.abort" : "mission.end", entity: "mission", entityId: String(missionId), data: { plannedEndsAt: c.st.m.endsAt, endsAt: end, hours, reason } });
    return { endsAt: end };
  }, now);
}
async function saveBriefing(db, v, missionId, data, now = /* @__PURE__ */ new Date()) {
  return withMission(db, missionId, async (c) => {
    const may = canManageMission(c.st, { memberId: v.id, permissions: v.permissions }) || c.st.m.status === "ended" && v.permissions.includes("event.edit");
    if (!may) throw new ServiceError("Briefing bearbeiten d\xFCrfen Zeus, Missionsbauer und \u201EAlle Missionen verwalten\u201C.", 403);
    const b = normalizeBriefing(data);
    await c.tx.insert(briefing).values({ missionId, data: b, updatedById: v.id }).onDuplicateKeyUpdate({ set: { data: b, updatedById: v.id } });
    await missionLog(c, "briefing", `${v.callsign} hat das Briefing aktualisiert.`, v.id);
  }, now);
}

export { autoAssignDue as a, approveMission as b, saveBriefing as c, decideAbsence as d, confirmDlcs as e, endMission as f, editParticipation as g, setReserve as h, setSignup as i, randomSlot as j, takeSlot as k, leaveSlot as l, saveSlotEdit as m, autoAssign as n, setGroupOpen as o, previewSlotEdit as p, zeusConfirm as q, rejectMission as r, sanitizeGroups as s, takeOverSlot as t, zeusAssign as u, zeusRemove as z };
//# sourceMappingURL=mission-actions.mjs.map

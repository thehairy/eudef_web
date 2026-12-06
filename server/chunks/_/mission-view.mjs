import { l as loadMaster, K as loadMissionState, F as canManageMission, L as missionPending, U as sanctionGateInput, V as slotGate, aA as upsPassed, P as buildSlotting, aB as plannedHours, aC as signupOf, G as slotKey, I as groupShortName, aD as conditionLabel, aE as hasUnlock, aF as firmness, aG as BUDDY_TEAMS, aH as lockReason, aI as hoursText, H as groupCategory, aJ as SIDES, N as drillLiable, m as eventTypeLabel, aK as lastRejection, M as gateText, R as canEndEarly, O as canEditParticipation, S as abortHoursFor, j as abortHoursLabel, aL as EVENT_TYPES } from './aar.mjs';
import { b as listAttachments } from './briefing-attachments.mjs';
import { l as loadRanks, h as insigniaOf } from './people.mjs';
import { n as normalizeBriefing, b as briefingVars, v as varMap, r as radioNets, o as openPlaceholders, a as resolvePlaceholders } from './briefing.mjs';
import { U as UNLOCK_SHORT, a as UNLOCK_LABELS } from './unlock.mjs';
import { t as toBerlin } from './auth.mjs';
import { c as career, m as member, aH as dlcConfirmation, al as drillAbsenceRequest, aw as slotLog, ax as missionLog, am as catalogMap, aC as catalogLoadout, ay as briefing, a4 as missionTraining, aD as catalogRadio, O as operation, x as accountSetting, T as mission, a7 as operationZeus, G as participation } from './db.mjs';
import { eq, inArray, and, desc, isNull, asc, or, gte, like, count } from 'drizzle-orm';

function gateDate(d) {
  const t = toBerlin(d);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(t.day)}.${p(t.month)}.${t.year} ${p(t.hour)}:${p(t.minute)}`;
}
const typeColor = (t) => {
  var _a, _b;
  return (_b = (_a = EVENT_TYPES.find((x) => x.key === t)) == null ? void 0 : _a.color) != null ? _b : "#7C8595";
};
async function missionList(db, v, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d, _e, _f, _g;
  const approver = v.permissions.includes("mission.approve");
  const manager = v.permissions.includes("mission.manage");
  const rows = await db.select({
    id: mission.id,
    eventNo: mission.eventNo,
    type: mission.type,
    status: mission.status,
    title: mission.title,
    startsAt: mission.startsAt,
    endsAt: mission.endsAt,
    mapName: mission.mapName,
    map: catalogMap.name,
    biome: catalogMap.biome,
    image: catalogMap.image,
    createdById: mission.createdById
  }).from(mission).leftJoin(catalogMap, eq(catalogMap.id, mission.mapId)).where(or(eq(mission.status, "published"), and(gte(mission.endsAt, new Date(now.getTime() - 7 * 864e5)), inArray(mission.status, ["pending_approval", "rejected"])))).orderBy(asc(mission.startsAt));
  const visible = rows.filter((r) => r.status === "published" || r.status === "pending_approval" && (approver || manager || r.createdById === v.memberId) || r.status === "rejected" && (manager || r.createdById === v.memberId));
  const master = await loadMaster(db);
  const cards = [];
  for (const r of visible) {
    const st = await loadMissionState(db, r.id);
    if (!st) continue;
    const ps = missionPending(st, master);
    const sl = await buildSlotting(db, st, master, [], now);
    const zeus = st.zeusIds.length ? (_b = (_a = (await db.select({ c: member.callsign }).from(member).where(eq(member.id, st.zeusIds[0])))[0]) == null ? void 0 : _a.c) != null ? _b : "" : "";
    const rej = r.status === "rejected" ? await lastRejection(db, r.id) : null;
    const myKey = (_c = Object.entries(st.assignment).find(([, m]) => m === v.memberId)) == null ? void 0 : _c[0];
    const myGroup = myKey ? st.groups.find((g) => g.key === myKey.slice(0, myKey.lastIndexOf(":"))) : void 0;
    const myDef = myKey && myGroup ? myGroup.slots[Number(myKey.slice(myKey.lastIndexOf(":") + 1))] : void 0;
    cards.push({
      id: r.id,
      eventNo: r.eventNo,
      type: r.type,
      typeLabel: eventTypeLabel(r.type),
      typeColor: typeColor(r.type),
      status: r.status,
      title: r.title,
      startsAt: r.startsAt,
      endsAt: r.endsAt,
      running: now >= r.startsAt && now < r.endsAt,
      map: (_d = r.map) != null ? _d : r.mapName,
      biome: (_e = r.biome) != null ? _e : "",
      image: (_f = r.image) != null ? _f : null,
      zeus,
      slots: { filled: sl.ev.filled, total: sl.ev.filled + sl.ev.free },
      mine: !!myKey,
      /** Eigener Slot als „Gruppe – Rolle“ (Dashboard „Dein Anmeldestatus“) */
      mySlot: myGroup && myDef ? `${groupShortName(myGroup.name)} \u2013 ${master.roleName(myDef.roleId)}` : "",
      signup: signupOf(st, v.memberId),
      pending: r.status === "pending_approval" || ps.pending,
      /** Mission vorbei, AAR noch nicht veröffentlicht (MI-05) */
      aarPending: r.status === "published" && now >= r.endsAt,
      rejection: rej ? { reason: rej.reason, by: (_g = rej.by) != null ? _g : "", at: rej.at } : null
    });
  }
  const past = await pastOperations(db, { limit: PAST_PAGE });
  return {
    upcoming: cards.filter((c) => c.status === "published"),
    waiting: cards.filter((c) => c.status !== "published"),
    past: past.items,
    pastTotal: past.total,
    canCreate: v.permissions.includes("mission.create")
  };
}
const PAST_PAGE = 30;
async function pastOperations(db, opts = {}) {
  var _a, _b, _c;
  const offset = Math.max(0, Math.floor((_a = opts.offset) != null ? _a : 0));
  const limit = Math.min(200, Math.max(1, Math.floor((_b = opts.limit) != null ? _b : PAST_PAGE)));
  const q = ((_c = opts.q) != null ? _c : "").trim().slice(0, 100);
  let where;
  if (q) {
    const pat = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    const no = /^#?(\d{1,9})$/.exec(q);
    const zeusHit = db.select({ id: operationZeus.operationId }).from(operationZeus).leftJoin(member, eq(member.id, operationZeus.memberId)).where(and(eq(operationZeus.position, 1), or(like(operationZeus.displayName, pat), like(member.callsign, pat))));
    where = or(
      like(operation.title, pat),
      like(operation.mapName, pat),
      inArray(operation.id, zeusHit),
      ...no ? [eq(operation.eventNo, Number(no[1]))] : []
    );
  }
  const [{ total } = { total: 0 }] = await db.select({ total: count() }).from(operation).where(where);
  const rows = await db.select({
    id: operation.id,
    eventNo: operation.eventNo,
    type: operation.type,
    title: operation.title,
    date: operation.date,
    map: operation.mapName,
    participants: count(participation.memberId)
  }).from(operation).leftJoin(participation, eq(participation.operationId, operation.id)).where(where).groupBy(operation.id).orderBy(desc(operation.date), desc(operation.id)).limit(limit).offset(offset);
  const zeus = rows.length ? await db.select({ operationId: operationZeus.operationId, name: operationZeus.displayName, callsign: member.callsign }).from(operationZeus).leftJoin(member, eq(member.id, operationZeus.memberId)).where(and(inArray(operationZeus.operationId, rows.map((p) => p.id)), eq(operationZeus.position, 1))) : [];
  const maps = rows.length ? new Map((await db.select({ name: catalogMap.name, biome: catalogMap.biome, image: catalogMap.image }).from(catalogMap).where(inArray(catalogMap.name, [...new Set(rows.map((p) => p.map))]))).map((m) => [m.name, m])) : /* @__PURE__ */ new Map();
  return {
    total: Number(total),
    items: rows.map((p) => {
      var _a2, _b2, _c2, _d, _e, _f;
      const z = zeus.find((x) => x.operationId === p.id);
      return {
        ...p,
        typeLabel: eventTypeLabel(p.type),
        typeColor: typeColor(p.type),
        biome: (_b2 = (_a2 = maps.get(p.map)) == null ? void 0 : _a2.biome) != null ? _b2 : "",
        image: (_d = (_c2 = maps.get(p.map)) == null ? void 0 : _c2.image) != null ? _d : null,
        zeus: (_f = (_e = z == null ? void 0 : z.callsign) != null ? _e : z == null ? void 0 : z.name) != null ? _f : ""
      };
    })
  };
}
const FIRM_CHIP = (code, ups) => {
  const f = firmness(code, ups);
  if (code === "X") return { chip: "\u2713 FEST", tone: "ok", fest: true, info: "Slot freigeschaltet \u2013 fest, niemand kann \xFCberschreiben.", prio: f.prio };
  if (code === "1" || code === "2") {
    const up = code === "1" ? "1st UP" : "2nd UP";
    return f.fest ? { chip: `\u2713 FEST \xB7 ${up}`, tone: "ok", fest: true, info: `Freigabe ab ${up} \u2013 mit dem ${up} fest.`, prio: f.prio } : { chip: `FEST AB ${up}`, tone: "pending", fest: false, info: `Vorl\xE4ufig \u2013 fest ab ${up}. Bis dahin kann \xFCbernehmen, wer schon fest w\xE4re.`, prio: f.prio };
  }
  return { chip: "OHNE FREIGABE", tone: "danger", fest: false, info: "F\xFCr diesen Slot nicht freigeschaltet. Jeder mit Freigabe kann \xFCbernehmen \u2013 fest nur, wenn der Zeus einteilt.", prio: f.prio };
};
async function missionPage(db, missionId, v, now = /* @__PURE__ */ new Date()) {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A, _B, _C, _D, _E, _F, _G;
  const master = await loadMaster(db);
  const st = await loadMissionState(db, missionId);
  if (!st) return null;
  const manage = canManageMission(st, v);
  const approver = v.permissions.includes("mission.approve");
  if (st.m.status !== "published" && st.m.status !== "ended" && !(manage || approver || st.m.createdById === v.memberId)) return null;
  const ps = missionPending(st, master);
  const pending = st.m.status === "pending_approval" || ps.pending;
  const sanc = await sanctionGateInput(db, v.memberId, st.m, master);
  const gate = slotGate({ now, opensAt: st.m.signupOpensAt, publishedAt: st.m.publishedAt, pendingApproval: pending, banUntil: (_a = sanc.banUntil) != null ? _a : null, waitHours: sanc.waitHours, waitSrc: sanc.waitSrc });
  if (gate.why === "ban") gate.src = sanc.banSrc;
  if (st.m.status !== "published" && gate.ok) Object.assign(gate, { ok: false, why: "pending" });
  const ups = upsPassed(st.ups, now);
  const sl = await buildSlotting(db, st, master, [v.memberId], now);
  const codeOf = sl.input.codeOf;
  const hours = plannedHours(st.m.startsAt, st.m.endsAt);
  const noHours = st.m.type === "off_duty" || st.m.type === "training";
  const memberIds = /* @__PURE__ */ new Set([...Object.values(st.assignment), ...st.signups.keys(), ...st.zeusIds, ...st.m.builderId ? [st.m.builderId] : [], ...st.m.createdById ? [st.m.createdById] : [], ...st.m.changedById ? [st.m.changedById] : []]);
  for (const g of st.groups) for (const x of g.slots) if (x.fixedMemberId) memberIds.add(x.fixedMemberId);
  const ranks = await loadRanks(db);
  const people = memberIds.size ? await db.select({ id: member.id, callsign: member.callsign, rankId: member.rankId, exempt: career.exemptFromDrills }).from(member).leftJoin(career, eq(career.id, member.careerId)).where(inArray(member.id, [...memberIds])) : [];
  const person = new Map(people.map((p) => {
    const r = p.rankId ? ranks.byId.get(p.rankId) : null;
    return [p.id, { id: p.id, callsign: p.callsign, rank: r ? r.abbr : "", insignia: r ? insigniaOf(r) : null, exempt: !!p.exempt }];
  }));
  const nameOf = (id) => {
    var _a2, _b2;
    return id ? (_b2 = (_a2 = person.get(id)) == null ? void 0 : _a2.callsign) != null ? _b2 : "Ehemaliges Mitglied" : "";
  };
  const [me] = await db.select({ exempt: career.exemptFromDrills }).from(member).leftJoin(career, eq(career.id, member.careerId)).where(eq(member.id, v.memberId));
  const confirmedDlcs = new Set((await db.select({ dlcId: dlcConfirmation.dlcId }).from(dlcConfirmation).where(and(eq(dlcConfirmation.missionId, missionId), eq(dlcConfirmation.memberId, v.memberId)))).map((x) => x.dlcId));
  const dlcName = (id) => {
    var _a2;
    return (_a2 = master.dlcs.get(id)) != null ? _a2 : "DLC";
  };
  const missionDlcMissing = st.dlcIds.filter((d) => !confirmedDlcs.has(d));
  const zeusConfirmed = new Set(st.assignments.filter((a) => a.zeusConfirmed).map((a) => a.key));
  const mySignup = signupOf(st, v.memberId);
  const myKey = sl.slotOf(v.memberId);
  const canSlot = gate.ok && st.m.status === "published" && mySignup !== "reserve";
  let fest = 0;
  const condLost = [];
  const groups = st.groups.map((g) => {
    var _a2, _b2;
    const slots = g.slots.map((x, i) => {
      var _a3, _b3;
      const key = slotKey(g.key, i);
      const state = sl.state(key);
      const occ = state.occupant;
      const holderCode = occ !== null ? codeOf(occ, x.roleId) : "-";
      const myCode = codeOf(v.memberId, x.roleId);
      const holder = occ === null ? null : x.fixedMemberId === occ ? { chip: "\u2713 FESTER SLOT", tone: "ok", fest: true, info: "Fest vergebener Slot \u2013 kann nicht \xFCberschrieben werden." } : zeusConfirmed.has(key) ? { chip: "\u2713 ZEUS-SLOT", tone: "ok", fest: true, info: "Vom Zeus eingeteilt \u2013 fest." } : FIRM_CHIP(holderCode, ups);
      if (holder == null ? void 0 : holder.fest) fest++;
      const label = `${groupShortName(g.name)} \u2013 ${master.roleName(x.roleId)}`;
      if (state.conditionLost) condLost.push(`${label}: ${nameOf(occ)} bleibt eingetragen, Bedingung \u201E${conditionLabel(x.condition, st.groups, master.roleName)}\u201C ist nicht mehr erf\xFCllt.`);
      const resOther = state.reserved && x.fixedMemberId !== v.memberId;
      const locked = occ === null && !state.open && !state.reserved;
      const join = canSlot && occ === null ? sl.canJoin(v.memberId, key) : null;
      const take = canSlot && occ !== null && occ !== v.memberId ? sl.canTakeOver(v.memberId, key) : null;
      const action = occ === v.memberId && st.m.status === "published" ? "leave" : (take == null ? void 0 : take.ok) ? "take" : (join == null ? void 0 : join.ok) ? "join" : null;
      const my = hasUnlock(myCode) ? firmness(myCode, ups).fest ? { label: "FREIGEGEBEN", tone: "ok" } : { label: myCode === "1" ? "AB 1st UP" : "AB 2nd UP", tone: "pending" } : myCode === "N" ? { label: "GESPERRT", tone: "muted" } : { label: "OHNE FREIGABE", tone: "danger" };
      const needDlcs = [.../* @__PURE__ */ new Set([...st.dlcIds, ...x.dlcIds])].filter((d) => !confirmedDlcs.has(d)).map(dlcName);
      const bt = x.buddyTeam ? (_a3 = BUDDY_TEAMS.find((b2) => b2.n === x.buddyTeam)) != null ? _a3 : null : null;
      return {
        key,
        id: x.id,
        index: i,
        roleId: x.roleId,
        role: master.roleName(x.roleId),
        areaId: x.areaId,
        squadKey: x.squadKey,
        note: x.note,
        condition: x.condition,
        fixedMemberId: x.fixedMemberId,
        buddyTeam: bt ? { n: bt.n, label: bt.name, color: bt.color } : null,
        dlcIds: x.dlcIds,
        dlcs: x.dlcIds.map(dlcName),
        hours: noHours ? "" : hoursText(master.areas, x.areaId, hours),
        state: occ !== null ? "taken" : locked || resOther ? "lock" : "free",
        sub: locked ? lockReason(g, i, st.groups, master.roleName) : resOther ? `reserviert f\xFCr ${nameOf(x.fixedMemberId)}` : "",
        occupant: occ !== null ? (_b3 = person.get(occ)) != null ? _b3 : { id: occ, callsign: "Ehemaliges Mitglied", rank: "", insignia: null, exempt: false } : null,
        mine: occ === v.memberId,
        holder,
        noUnlock: occ !== null && !(holder == null ? void 0 : holder.fest) && !hasUnlock(holderCode),
        conditionLost: state.conditionLost,
        myUnlock: my,
        action,
        needDlcs,
        label,
        zeusConfirmable: manage && occ !== null && !!holder && !holder.fest && FIRM_CHIP(holderCode, ups).prio === 0
      };
    });
    const filled = slots.filter((x) => x.occupant).length;
    return {
      id: g.id,
      key: g.key,
      name: g.name,
      short: groupShortName(g.name),
      kind: g.kind,
      side: g.side,
      sideColor: (_b2 = (_a2 = SIDES.find((x) => x.value === g.side)) == null ? void 0 : _a2.color) != null ? _b2 : "",
      mode: g.mode,
      isOpen: g.isOpen,
      note: g.note,
      category: groupCategory(g),
      squads: g.squads,
      filled,
      total: slots.length,
      takeable: slots.filter((x) => x.action === "take").length,
      slots
    };
  }).filter((g) => g.mode !== "off" || g.filled > 0);
  const signups = [...st.signups.entries()].map(([id, x]) => ({ id, status: x.status, comment: x.comment }));
  for (const id of st.onLeave) if (!st.signups.has(id)) signups.push({ id, status: "leave", comment: "" });
  const slotLabelOf = new Map(Object.entries(st.assignment).map(([k, m]) => {
    const g = st.groups.find((x) => x.key === k.slice(0, k.lastIndexOf(":")));
    return [m, `${groupShortName(g.name)} \u2013 ${master.roleName(g.slots[Number(k.slice(k.lastIndexOf(":") + 1))].roleId)}`];
  }));
  for (const m of Object.values(st.assignment)) if (!signups.some((x) => x.id === m)) signups.push({ id: m, status: "yes", comment: "" });
  const absences = await db.select().from(drillAbsenceRequest).where(eq(drillAbsenceRequest.missionId, missionId));
  const seeReasons = v.permissions.includes("signup.offConfirm") || manage;
  const participants = signups.map((x) => {
    var _a2;
    const p = person.get(x.id);
    const abs = absences.find((a) => a.memberId === x.id);
    const liable = drillLiable(st.m.type, !!(p == null ? void 0 : p.exempt));
    const hideComment = st.m.type === "drill" && x.status === "no" && liable && !seeReasons && x.id !== v.memberId;
    return {
      id: x.id,
      callsign: nameOf(x.id),
      status: x.status,
      comment: hideComment ? "" : x.comment,
      slot: (_a2 = slotLabelOf.get(x.id)) != null ? _a2 : "",
      absence: abs ? { status: abs.status, reason: seeReasons || x.id === v.memberId ? abs.reason : "", decisionReason: abs.decisionReason } : null,
      noReason: st.m.type === "drill" && liable && x.status === "no" && !x.comment.trim()
    };
  }).sort((a, b2) => ["yes", "later", "reserve", "no", "leave"].indexOf(a.status) - ["yes", "later", "reserve", "no", "leave"].indexOf(b2.status) || a.callsign.localeCompare(b2.callsign));
  const slotLog$1 = await db.select().from(slotLog).where(eq(slotLog.missionId, missionId)).orderBy(desc(slotLog.id)).limit(100);
  const mlog = await db.select().from(missionLog).where(eq(missionLog.missionId, missionId)).orderBy(desc(missionLog.id)).limit(50);
  const extra = [...new Set([...slotLog$1.flatMap((l) => [l.memberId, l.previousMemberId, l.actorId]), ...mlog.map((l) => l.actorId)].filter((x) => !!x && !person.has(x)))];
  if (extra.length) for (const r of await db.select({ id: member.id, callsign: member.callsign }).from(member).where(inArray(member.id, extra))) person.set(r.id, { id: r.id, callsign: r.callsign, rank: "", insignia: null, exempt: false });
  const logText = (l) => {
    const who = nameOf(l.memberId);
    const by = nameOf(l.actorId);
    switch (l.action) {
      case "take":
        return `${who} hat sich auf ${l.label} eingetragen.`;
      case "no_unlock":
        return `${who} hat sich ohne Freigabe auf ${l.label} eingetragen.`;
      case "leave":
        return `${who} hat sich von ${l.label} ausgetragen.`;
      case "take_over":
        return `${who} hat ${nameOf(l.previousMemberId)} auf ${l.label} \xFCberschrieben.`;
      case "displaced":
        return `${who} wurde von ${l.label} verdr\xE4ngt.`;
      case "zeus_assign":
        return `Zeus ${by} hat ${who} auf ${l.label} eingeteilt${l.previousMemberId ? ` (vorher ${nameOf(l.previousMemberId)})` : ""}.`;
      case "zeus_confirm":
        return `Zeus ${by} hat ${who} auf ${l.label} best\xE4tigt \u2013 jetzt fest.`;
      case "zeus_remove":
        return `Zeus ${by} hat ${who} von ${l.label} entfernt.`;
      case "random":
        return `${who} wurde zuf\xE4llig auf ${l.label} gesetzt.`;
      case "auto":
        return `${who} wurde automatisch auf ${l.label} gesetzt.`;
      case "slot_changed":
        return `Slot von ${who} wurde bei einer \xC4nderung der Slotliste gel\xF6scht.`;
      case "group_off":
        return `Zeus ${by} hat die Gruppe ausgeschaltet \u2013 ${who} wurde von ${l.label} ausgetragen.`;
    }
  };
  const tone = (a) => a === "no_unlock" ? "danger" : a === "zeus_remove" || a === "displaced" || a === "slot_changed" || a === "group_off" ? "gold" : "soft";
  const lastDisplaced = slotLog$1.find((l) => l.memberId === v.memberId && (l.action === "displaced" || l.action === "slot_changed"));
  const lastOwn = slotLog$1.find((l) => l.memberId === v.memberId && l.action !== "displaced" && l.action !== "slot_changed");
  const displaced = !myKey && lastDisplaced && (!lastOwn || lastOwn.id < lastDisplaced.id) ? (_b = slotLog$1.find((l) => l.id > lastDisplaced.id - 3 && l.previousMemberId === v.memberId)) != null ? _b : null : null;
  const [map] = st.m.mapId ? await db.select().from(catalogMap).where(eq(catalogMap.id, st.m.mapId)) : [];
  const [loadout] = st.m.loadoutId ? await db.select().from(catalogLoadout).where(eq(catalogLoadout.id, st.m.loadoutId)) : [];
  const [brief] = await db.select().from(briefing).where(eq(briefing.missionId, missionId));
  const [training] = await db.select().from(missionTraining).where(eq(missionTraining.missionId, missionId));
  const [radio] = await db.select().from(catalogRadio).where(eq(catalogRadio.isDefault, true));
  const b = normalizeBriefing((_c = brief == null ? void 0 : brief.data) != null ? _c : {});
  const leadOf = (gk) => {
    const g = st.groups.find((x) => x.key === gk);
    if (!g) return "";
    const i = g.slots.findIndex((x) => master.roleMatch(x.roleId, /fhr|führ/i));
    return i >= 0 ? nameOf(st.assignment[slotKey(g.key, i)]) : "";
  };
  const fmtTime = (d) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(d);
  const fmtDate = (d) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
  const leads = Object.fromEntries(st.groups.map((g) => [g.key, leadOf(g.key)]));
  const platoonLead = (_d = Object.values(leads).find((_, i) => {
    var _a2, _b2;
    return ((_a2 = st.groups[i]) == null ? void 0 : _a2.kind) === "fuehrung" && ((_b2 = st.groups[i]) == null ? void 0 : _b2.key) !== "zeus";
  })) != null ? _d : "";
  const vars = briefingVars({
    title: st.m.title,
    typeLabel: eventTypeLabel(st.m.type),
    map: (_e = map == null ? void 0 : map.name) != null ? _e : st.m.mapName,
    date: fmtDate(st.m.startsAt),
    start: fmtTime(st.m.startsAt),
    end: fmtTime(st.m.endsAt),
    up1: st.ups[0] ? `${fmtDate(st.ups[0])} ${fmtTime(st.ups[0])}` : "",
    up2: st.ups[1] ? `${fmtDate(st.ups[1])} ${fmtTime(st.ups[1])}` : "",
    loadout: (_f = loadout == null ? void 0 : loadout.name) != null ? _f : "",
    dlcs: st.dlcIds.map(dlcName),
    zeus: st.zeusIds.map(nameOf),
    builder: nameOf(st.m.builderId),
    platoonLead,
    leads,
    ownForces: groups.filter((g) => g.mode !== "off").map((g) => `${g.short} (${g.filled}/${g.total})`).join(", "),
    yesCount: participants.filter((p) => p.status === "yes").length,
    groups: st.groups,
    briefing: b
  });
  const vm = varMap(vars);
  const rej = await lastRejection(db, missionId);
  const [opOfMission] = await db.select({ id: operation.id }).from(operation).where(eq(operation.missionId, missionId));
  const approverName = ((_g = st.approval) == null ? void 0 : _g.approvedById) ? (_i = (_h = (await db.select({ c: member.callsign }).from(member).where(eq(member.id, st.approval.approvedById)))[0]) == null ? void 0 : _h.c) != null ? _i : "" : "";
  const [settings] = await db.select({ slotView: accountSetting.slotView }).from(accountSetting).where(eq(accountSetting.memberId, v.memberId));
  return {
    id: st.m.id,
    eventNo: st.m.eventNo,
    type: st.m.type,
    typeLabel: eventTypeLabel(st.m.type),
    typeColor: typeColor(st.m.type),
    status: st.m.status,
    title: st.m.title,
    startsAt: st.m.startsAt,
    endsAt: st.m.endsAt,
    running: now >= st.m.startsAt && now < st.m.endsAt,
    /** Vorbei: AAR-Formular statt Slotting; nach dem AAR das vergangene Event */
    over: now >= st.m.endsAt,
    /** Vorzeitig beendet: geplantes Ende; abgebrochen: Zeitpunkt, Grund, Stundenregel */
    plannedEndsAt: st.m.plannedEndsAt,
    abort: st.m.abortedAt ? { at: st.m.abortedAt, reason: st.m.abortReason, hours: st.m.abortHours, hoursLabel: abortHoursLabel(st.m.abortHours) } : null,
    endOptions: abortHoursFor(st.m.type).map((x) => ({ key: x.key, label: x.label, hint: x.hint })),
    operationId: (_j = opOfMission == null ? void 0 : opOfMission.id) != null ? _j : null,
    signupOpensAt: st.m.signupOpensAt,
    map: { id: (_k = map == null ? void 0 : map.id) != null ? _k : null, name: (_l = map == null ? void 0 : map.name) != null ? _l : st.m.mapName, biome: (_m = map == null ? void 0 : map.biome) != null ? _m : "", image: (_n = map == null ? void 0 : map.image) != null ? _n : null },
    loadout: loadout ? { id: loadout.id, name: loadout.name } : null,
    dlcs: st.dlcIds.map((id) => ({ id, name: dlcName(id) })),
    ups: st.ups,
    upsPassed: ups,
    upLabel: ups === 0 ? "VOR 1st UP" : ups === 1 ? "NACH 1st UP \xB7 +1" : "NACH 2nd UP \xB7 +2",
    zeus: st.zeusIds.map((id) => ({ id, callsign: nameOf(id) })),
    builder: st.m.builderId ? { id: st.m.builderId, callsign: nameOf(st.m.builderId) } : null,
    createdBy: nameOf(st.m.createdById),
    changedBy: nameOf(st.m.changedById),
    training: training ? { areaId: training.areaId, area: (_p = (_o = master.areas.find((a) => a.id === training.areaId)) == null ? void 0 : _o.name) != null ? _p : "", trainer: nameOf(training.trainerId), trainerId: training.trainerId, contents: training.contents } : null,
    limitsOverridden: st.m.limitsOverridden,
    teamSetId: st.m.sourceTeamSetId,
    perms: {
      manage,
      approve: approver,
      manageAll: v.permissions.includes("mission.manage"),
      reserve: v.permissions.includes("signup.reserve"),
      offConfirm: v.permissions.includes("signup.offConfirm"),
      /** Teilnahmen anderer ändern oder Anmeldungen entfernen (nur solange die Mission veröffentlicht ist) */
      participation: canEditParticipation(st, v) && st.m.status === "published",
      editDetails: manage || st.m.status === "ended" && v.permissions.includes("event.edit"),
      end: manage && canEndEarly(st.m, now),
      ownTemplates: v.permissions.includes("slots.own"),
      resubmit: st.m.status === "rejected" && (st.m.createdById === v.memberId || v.permissions.includes("mission.manage")),
      /** Mission samt Einsatz löschen (nur Superuser) */
      deleteEvent: !!v.isSuperuser
    },
    gate: { ok: gate.ok && st.m.status === "published", why: (_q = gate.why) != null ? _q : null, until: (_r = gate.until) != null ? _r : null, text: gateText(gate, gateDate) },
    approval: {
      pending,
      neverApproved: !st.approval,
      issues: ps.issues.map((i) => ({ text: i.text, kind: i.kind, fresh: ps.fresh.includes(i) })),
      approvedAt: (_t = (_s = st.approval) == null ? void 0 : _s.approvedAt) != null ? _t : null,
      approvedBy: approverName,
      rejection: rej ? { reason: rej.reason, by: (_u = rej.by) != null ? _u : "", at: rej.at } : null
    },
    me: {
      memberId: v.memberId,
      signup: mySignup,
      comment: (_w = (_v = st.signups.get(v.memberId)) == null ? void 0 : _v.comment) != null ? _w : "",
      slotKey: myKey,
      slotLabel: myKey ? (_x = slotLabelOf.get(v.memberId)) != null ? _x : "" : "",
      slotHolder: myKey ? (_z = (_y = groups.flatMap((g) => g.slots).find((x) => x.key === myKey)) == null ? void 0 : _y.holder) != null ? _z : null : null,
      myUnlockText: myKey ? UNLOCK_LABELS[codeOf(v.memberId, groups.flatMap((g) => g.slots).find((x) => x.key === myKey).roleId)] : "",
      drillLiable: drillLiable(st.m.type, !!(me == null ? void 0 : me.exempt)),
      absence: (_B = (_A = participants.find((p) => p.id === v.memberId)) == null ? void 0 : _A.absence) != null ? _B : null,
      missingDlcs: missionDlcMissing.map((id) => ({ id, name: dlcName(id) })),
      displaced: displaced ? { by: nameOf(displaced.actorId), slot: displaced.label, zeus: displaced.action === "zeus_assign" } : null,
      slotView: (_C = settings == null ? void 0 : settings.slotView) != null ? _C : "tiles",
      hours: noHours && st.m.type === "training" && training ? `${hours.toString().replace(".", ",")} h Ausbildungszeit \xB7 ${(_E = (_D = master.areas.find((a) => a.id === training.areaId)) == null ? void 0 : _D.name) != null ? _E : ""}` : myKey && !noHours ? groups.flatMap((g) => g.slots).find((x) => x.key === myKey).hours : ""
    },
    stats: { filled: sl.ev.filled, fest, free: sl.ev.free, locked: sl.ev.locked, pct: sl.ev.filled + sl.ev.free ? Math.round(sl.ev.filled / (sl.ev.filled + sl.ev.free) * 100) : 0 },
    yesWithoutSlot: participants.filter((p) => p.status === "yes" && !p.slot).length,
    condLost,
    groups,
    participants,
    ...await (async () => {
      const all = await db.select({ id: member.id, callsign: member.callsign }).from(member).where(and(eq(member.kind, "person"), isNull(member.dischargedOn))).orderBy(asc(member.callsign));
      const seen = new Set(participants.map((p) => p.id));
      const open = all.filter((x) => !seen.has(x.id));
      return { noResponse: open.length, noResponseList: open };
    })(),
    slotLog: slotLog$1.map((l) => ({ id: l.id, at: l.at, text: logText(l), tone: tone(l.action) })),
    missionLog: mlog.map((l) => {
      var _a2;
      return { id: l.id, at: l.at, kind: l.kind, text: l.text, items: (_a2 = l.items) != null ? _a2 : [], by: nameOf(l.actorId) };
    }),
    briefing: {
      data: b,
      resolved: Object.fromEntries(Object.entries(b).map(([k, val]) => [k, typeof val === "string" ? resolvePlaceholders(val, vm.values) : val])),
      vars,
      open: openPlaceholders(b, vm),
      nets: radioNets(st.groups, b, (_F = radio == null ? void 0 : radio.name) != null ? _F : "", { zeus: nameOf(st.zeusIds[0]), platoon: platoonLead, groups: leads }),
      updatedAt: (_G = brief == null ? void 0 : brief.updatedAt) != null ? _G : null,
      /** Lagekarte / Operationsskizze (ME-33) */
      attachments: await listAttachments(db, missionId)
    },
    unlockShort: UNLOCK_SHORT
  };
}

export { PAST_PAGE as P, missionList as a, missionPage as m, pastOperations as p };
//# sourceMappingURL=mission-view.mjs.map

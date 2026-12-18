import { createHash } from 'node:crypto';
import { b7 as role, bb as area, d0 as loadRanks, gq as slot, bI as slotGroup, bx as teamSet, gr as aarSlot, gs as participation, gt as absence, gu as unlockRule, gv as unlockRuleTarget, gw as unlockRuleRank, gx as unlockRuleCondition, gy as unlock, am as member, gz as formatLevels, aM as rank, gA as milestone, gB as loadStoredSkilltree, F as ServiceError, L as auditLog, gC as dropRulesUsing, b2 as loadMaster, gD as capUnlock, gE as deriveUnlock, gF as unlockRank, gG as UNLOCK_LABELS, gH as unlockConditionText, gI as addRecord, gJ as unlockGrant, gK as toUnlockRules, gL as roleKey } from '../nitro/nitro.mjs';
import { asc, eq, isNull, isNotNull, count, inArray, and } from 'drizzle-orm';

async function audit(db, actor, action, entityId, data = {}) {
  await db.insert(auditLog).values({ actorId: actor.id, action, entity: "role", entityId: entityId === null ? null : String(entityId), data });
}
async function roleUsage(db) {
  const [inTemplate, inSlots, inAar, inOps, inAbsence] = await Promise.all([
    db.selectDistinct({ id: slot.roleId }).from(slot).innerJoin(slotGroup, eq(slotGroup.id, slot.groupId)).innerJoin(teamSet, eq(teamSet.id, slotGroup.teamSetId)).where(isNull(teamSet.ownerMemberId)),
    db.selectDistinct({ id: slot.roleId }).from(slot),
    db.selectDistinct({ id: aarSlot.roleId }).from(aarSlot).where(isNotNull(aarSlot.roleId)),
    db.selectDistinct({ id: participation.roleId }).from(participation).where(isNotNull(participation.roleId)),
    db.selectDistinct({ id: absence.roleId }).from(absence).where(isNotNull(absence.roleId))
  ]);
  const usage = /* @__PURE__ */ new Map();
  for (const list of [inSlots, inAar, inOps, inAbsence]) for (const r of list) if (r.id) usage.set(r.id, "used");
  for (const r of inTemplate) usage.set(r.id, "template");
  return usage;
}
function toRuleList(...args) {
  return toUnlockRules(...args).map((r) => {
    var _a, _b, _c;
    return { ...r, rankIds: [...(_a = r.rankIds) != null ? _a : []], rankMode: (_b = r.rankMode) != null ? _b : "and", conditions: [...(_c = r.conditions) != null ? _c : []] };
  });
}
async function loadRuleRows(db, lock = false) {
  const q = db.select().from(unlockRule).orderBy(asc(unlockRule.sort), asc(unlockRule.id));
  const rules = lock ? await q.for("update") : await q;
  const [targets, ranks, conds] = await Promise.all([
    db.select().from(unlockRuleTarget),
    db.select().from(unlockRuleRank),
    db.select().from(unlockRuleCondition).orderBy(asc(unlockRuleCondition.sort), asc(unlockRuleCondition.id))
  ]);
  return toRuleList(rules, targets, ranks, conds);
}
function rulesVersion(list) {
  const norm = list.map((r) => {
    var _a, _b;
    const base = [r.ifRoleId, formatLevels(r.ifLevels), r.thenLevel, [...r.thenRoleIds].sort((a, b) => a - b)];
    if (r.rankIds.length) base.push([...r.rankIds].sort((a, b) => a - b), r.rankMode);
    if ((_a = r.conditions) == null ? void 0 : _a.length) base.push(r.conditions);
    if (r.live && ((_b = r.conditions) == null ? void 0 : _b.length)) base.push("live");
    return base;
  });
  return createHash("sha1").update(JSON.stringify(norm)).digest("hex").slice(0, 16);
}
async function unlockStats(db) {
  var _a, _b, _c;
  const [rows, active] = await Promise.all([
    db.select({ roleId: unlock.roleId, level: unlock.level, n: count() }).from(unlock).innerJoin(member, eq(member.id, unlock.memberId)).where(isNull(member.dischargedOn)).groupBy(unlock.roleId, unlock.level),
    db.select({ n: count() }).from(member).where(isNull(member.dischargedOn))
  ]);
  const byRole = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const e = (_a = byRole.get(r.roleId)) != null ? _a : { banned: 0, granted: 0 };
    if (r.level === "N") e.banned += Number(r.n);
    else e.granted += Number(r.n);
    byRole.set(r.roleId, e);
  }
  return { active: Number((_c = (_b = active[0]) == null ? void 0 : _b.n) != null ? _c : 0), byRole };
}
async function roleData(db) {
  const [roles, areas, usage, list, stats, ranks] = await Promise.all([
    db.select().from(role).orderBy(asc(role.sort), asc(role.name)),
    db.select({ id: area.id, code: area.code, name: area.name, color: area.color }).from(area).orderBy(asc(area.sort)),
    roleUsage(db),
    loadRuleRows(db),
    unlockStats(db),
    loadRanks(db)
  ]);
  return {
    activeMembers: stats.active,
    rulesVersion: rulesVersion(list),
    rules: list,
    roles: roles.map((r) => {
      var _a, _b, _c, _d, _e;
      return {
        id: r.id,
        name: r.name,
        areaId: r.areaId,
        hint: r.hint,
        baseUnlock: r.baseUnlock,
        lockedAll: r.lockedAll,
        leadLevel: r.leadLevel,
        leadAreaId: r.leadAreaId,
        disabled: r.disabled,
        usage: (_a = usage.get(r.id)) != null ? _a : "free",
        /** Aktive Mitglieder mit Einzelverbot bzw. eigener Freigabe (bei Sperre: die Ausnahmen) */
        banned: (_c = (_b = stats.byRole.get(r.id)) == null ? void 0 : _b.banned) != null ? _c : 0,
        granted: (_e = (_d = stats.byRole.get(r.id)) == null ? void 0 : _d.granted) != null ? _e : 0
      };
    }),
    areas,
    /**
     * Ränge für die Rang-Bedingung, nach Rangtabelle und Rangfolge. `key` = Rangfolge über alle Laufbahnen
     * (wie beim Mindestrang eines Dienstpostens): „ab Rang …“ nimmt alle Ränge mit gleichem oder höherem Schlüssel.
     */
    ranks: ranks.list.map((r) => ({ id: r.id, name: r.name, key: r.key, trackId: r.trackId, track: r.trackName, trackSort: r.trackSort, sort: r.sort })).sort((a, b) => a.trackSort - b.trackSort || a.trackId - b.trackId || a.sort - b.sort || a.id - b.id).map(({ trackSort: _t, sort: _s, ...r }) => r)
  };
}
async function roleById(db, id) {
  const [r] = await db.select().from(role).where(eq(role.id, id));
  if (!r) throw new ServiceError("Rolle nicht gefunden.", 404);
  return r;
}
function cleanName(name) {
  const nm = name.trim().replace(/\s+/g, " ").slice(0, 64);
  if (!nm) throw new ServiceError("Bitte einen Namen angeben.", 400);
  const key = roleKey(nm);
  if (!key) throw new ServiceError("Der Name braucht mindestens einen Buchstaben oder eine Ziffer.", 400);
  return { nm, key };
}
async function nameClash(db, key, exceptId) {
  const all = await db.select({ id: role.id, name: role.name, slug: role.slug }).from(role);
  return all.find((r) => r.id !== exceptId && (r.slug === key || roleKey(r.name) === key));
}
async function addRole(db, actor, name, areaId) {
  var _a, _b;
  const { nm, key } = cleanName(name);
  const dupe = await nameClash(db, key);
  if (dupe) throw new ServiceError(`Die Rolle \u201E${dupe.name}\u201C gibt es schon.`, 409);
  const [area$1] = areaId ? await db.select({ id: area.id }).from(area).where(eq(area.id, areaId)) : await db.select({ id: area.id }).from(area).orderBy(asc(area.sort)).limit(1);
  if (!area$1) throw new ServiceError("Bitte zuerst einen Bereich anlegen.", 409);
  const n = Number((_b = (_a = (await db.select({ n: count() }).from(role))[0]) == null ? void 0 : _a.n) != null ? _b : 0);
  const id = (await db.insert(role).values({ name: nm, slug: key, areaId: area$1.id, sort: n }))[0].insertId;
  await audit(db, actor, "roles.add", id, { name: nm });
  return { id };
}
async function renameRole(db, actor, id, name) {
  const r = await roleById(db, id);
  const { nm, key } = cleanName(name);
  if (nm === r.name) return;
  const dupe = await nameClash(db, key, id);
  if (dupe) throw new ServiceError(`Die Rolle \u201E${dupe.name}\u201C gibt es schon.`, 409);
  await db.update(role).set({ name: nm }).where(eq(role.id, id));
  await audit(db, actor, "roles.rename", id, { from: r.name, name: nm });
}
async function updateRole(db, actor, id, patch) {
  const r = await roleById(db, id);
  const set = {};
  if (patch.areaId !== void 0 && patch.areaId !== r.areaId) {
    const [a] = await db.select({ id: area.id }).from(area).where(eq(area.id, patch.areaId));
    if (!a) throw new ServiceError("Bereich nicht gefunden.", 404);
    set.areaId = a.id;
  }
  if (patch.hint !== void 0 && patch.hint.trim() !== r.hint) set.hint = patch.hint.trim().slice(0, 255);
  if (patch.baseUnlock !== void 0 && patch.baseUnlock !== r.baseUnlock) set.baseUnlock = patch.baseUnlock;
  if (patch.lockedAll !== void 0 && patch.lockedAll !== r.lockedAll) set.lockedAll = patch.lockedAll;
  if (patch.leadLevel !== void 0 && patch.leadLevel !== r.leadLevel) set.leadLevel = patch.leadLevel;
  if (patch.leadAreaId !== void 0 && patch.leadAreaId !== r.leadAreaId) {
    if (patch.leadAreaId != null) {
      const [a] = await db.select({ id: area.id }).from(area).where(eq(area.id, patch.leadAreaId));
      if (!a) throw new ServiceError("Bereich nicht gefunden.", 404);
    }
    set.leadAreaId = patch.leadAreaId;
  }
  if (set.lockedAll && r.baseUnlock) set.baseUnlock = false;
  if (set.baseUnlock && r.lockedAll) set.lockedAll = false;
  if (!Object.keys(set).length) return;
  await db.update(role).set(set).where(eq(role.id, id));
  await audit(db, actor, "roles.update", id, { name: r.name, ...set });
}
async function lockRoleForAll(db, actor, id) {
  const r = await roleById(db, id);
  return db.transaction(async (tx) => {
    const bans = await tx.select({ memberId: unlock.memberId, source: unlock.source }).from(unlock).where(and(eq(unlock.roleId, id), eq(unlock.level, "N")));
    if (!r.lockedAll || r.baseUnlock) await tx.update(role).set({ lockedAll: true, baseUnlock: false }).where(eq(role.id, id));
    if (bans.length) await tx.delete(unlock).where(and(eq(unlock.roleId, id), eq(unlock.level, "N")));
    await audit(tx, actor, "roles.lockAll", id, { name: r.name, wasLocked: r.lockedAll, removed: bans.length, bans: bans.map((b) => [b.memberId, b.source]) });
    return { removed: bans.length };
  });
}
const CAP_SHORT = { "X": "Frei", "1": "1st UP", "2": "2nd UP", "-": "Keine", "N": "Verboten" };
async function capRoleUnlocks(db, actor, roleId, o, apply = false) {
  var _a, _b, _c, _d;
  const r = await roleById(db, roleId);
  const dropBase = o.dropBase && r.baseUnlock;
  const [master, members, rows, ranks] = await Promise.all([
    loadMaster(db),
    db.select({ id: member.id, callsign: member.callsign, rankId: member.rankId }).from(member).where(and(eq(member.kind, "person"), isNull(member.dischargedOn))),
    db.select().from(unlock),
    loadRanks(db)
  ]);
  const own = /* @__PURE__ */ new Map();
  for (const u of rows) {
    let m = own.get(u.memberId);
    if (!m) own.set(u.memberId, m = /* @__PURE__ */ new Map());
    m.set(u.roleId, { level: u.level, source: u.source });
  }
  const changes = [];
  let unchanged = 0;
  let withoutRow = 0;
  const zero = () => ({ "X": 0, "1": 0, "2": 0, "-": 0, "N": 0 });
  const beforeCount = zero();
  const afterCount = zero();
  for (const p of members) {
    const e = (_a = own.get(p.id)) == null ? void 0 : _a.get(roleId);
    if (!e) {
      withoutRow++;
      if (dropBase && o.cap !== "-") changes.push({ memberId: p.id, callsign: p.callsign, from: "X", to: o.cap, source: "base" });
      continue;
    }
    const to = capUnlock(e.level, o.cap, o.overrideBans);
    beforeCount[e.level]++;
    afterCount[to]++;
    if (to === e.level) unchanged++;
    else changes.push({ memberId: p.id, callsign: p.callsign, from: e.level, to, source: e.source });
  }
  changes.sort((a, b) => a.callsign.localeCompare(b.callsign, "de"));
  const roles = master.roleList.filter((x) => !x.disabled);
  const baseAfter = new Set(master.baseRoleIds);
  if (dropBase) baseAfter.delete(roleId);
  const changed = new Map(changes.map((c) => [c.memberId, c]));
  const ruleIds = /* @__PURE__ */ new Map();
  const stillAbove = [];
  const lost = /* @__PURE__ */ new Map();
  for (const p of members) {
    const c = changed.get(p.id);
    const mine = new Map([...(_b = own.get(p.id)) != null ? _b : /* @__PURE__ */ new Map()].map(([k, v]) => [k, v.level]));
    const ctx = (map, base) => ({ own: map, baseRoleIds: base, lockedRoleIds: master.lockedRoleIds, rules: master.rules, rankId: p.rankId });
    const after = new Map(mine);
    if (c) after.set(roleId, c.to);
    const a = deriveUnlock(ctx(after, baseAfter), roleId);
    if (unlockRank(a.code) > unlockRank(o.cap) && a.rule) {
      stillAbove.push(p.callsign);
      const idx = master.rules.indexOf(a.rule);
      ruleIds.set(idx, ((_c = ruleIds.get(idx)) != null ? _c : 0) + 1);
    }
    if (!c) continue;
    const before = ctx(mine, master.baseRoleIds);
    const next = ctx(after, baseAfter);
    for (const x of roles) {
      if (x.id === roleId) continue;
      if (unlockRank(deriveUnlock(next, x.id).code) < unlockRank(deriveUnlock(before, x.id).code)) lost.set(x.id, ((_d = lost.get(x.id)) != null ? _d : 0) + 1);
    }
  }
  const roleName = (id) => {
    var _a2, _b2;
    return (_b2 = (_a2 = master.roleList.find((x) => x.id === id)) == null ? void 0 : _a2.name) != null ? _b2 : "Unbekannte Rolle";
  };
  const rankName = (id) => {
    var _a2, _b2;
    return (_b2 = (_a2 = ranks.list.find((x) => x.id === id)) == null ? void 0 : _a2.name) != null ? _b2 : "Unbekannter Rang";
  };
  const labels = await (await import('./rule-unlocks.mjs')).ruleLabels(db, master);
  const preview = {
    role: r.name,
    cap: o.cap,
    baseUnlock: r.baseUnlock,
    lockedAll: r.lockedAll,
    members: members.length,
    withRow: members.length - withoutRow,
    withoutRow,
    unchanged,
    before: beforeCount,
    after: afterCount,
    changes: changes.map((c) => ({ callsign: c.callsign, from: c.from, to: c.to, source: c.source })),
    stillAbove: { count: stillAbove.length, names: stillAbove.sort((a, b) => a.localeCompare(b, "de")), rules: [...ruleIds].map(([i, n]) => ({ text: `${unlockConditionText(master.rules[i], { ...labels, role: roleName, rank: rankName })} \u2192 ${UNLOCK_LABELS[master.rules[i].thenLevel]}`, count: n })) },
    knockOn: [...lost].map(([id, n]) => ({ role: roleName(id), count: n })).sort((a, b) => b.count - a.count || a.role.localeCompare(b.role, "de"))
  };
  if (!apply) return preview;
  if (!changes.length && !dropBase) throw new ServiceError("Es gibt nichts zu \xE4ndern.", 400);
  if (o.cap === "-" && r.baseUnlock && !dropBase) throw new ServiceError("\u201EKeine\u201C geht bei einer Rolle mit Grundfreigabe nur zusammen mit \u201EGrundfreigabe abschalten\u201C.", 400);
  await db.transaction(async (tx) => {
    for (const c of changes) {
      const where = and(eq(unlock.memberId, c.memberId), eq(unlock.roleId, roleId));
      if (c.to === "-") await tx.delete(unlock).where(where);
      else await tx.insert(unlock).values({ memberId: c.memberId, roleId, level: c.to, source: null }).onDuplicateKeyUpdate({ set: { level: c.to, source: null } });
      const why = `Sammelbegrenzung auf h\xF6chstens ${CAP_SHORT[o.cap]}`;
      await addRecord(tx, actor, {
        memberId: c.memberId,
        kind: "QUALIFIKATION",
        text: `Slotfreigaben: ${r.name}: ${c.source === "base" ? "Grundfreigabe" : UNLOCK_LABELS[c.from]} \u2192 ${c.to === "-" ? "Keine Freigabe" : UNLOCK_LABELS[c.to]} (${why})${o.note.trim() ? ` \u2013 ${o.note.trim()}` : ""}`
      });
    }
    const lowered = changes.map((c) => c.memberId);
    if (lowered.length) await tx.delete(unlockGrant).where(and(eq(unlockGrant.roleId, roleId), inArray(unlockGrant.memberId, lowered)));
    if (dropBase) await tx.update(role).set({ baseUnlock: false }).where(eq(role.id, roleId));
    await audit(tx, actor, "roles.capUnlocks", roleId, {
      name: r.name,
      cap: o.cap,
      overrideBans: o.overrideBans,
      dropBase,
      note: o.note.trim() || null,
      changes: changes.map((c) => [c.memberId, c.from, c.to, c.source])
    });
  });
  return { ...preview, applied: changes.length };
}
async function setRoleDisabled(db, actor, id, disabled) {
  var _a;
  const r = await roleById(db, id);
  if (r.disabled === disabled) return;
  const usage = (_a = (await roleUsage(db)).get(id)) != null ? _a : "free";
  if (disabled && usage === "template") throw new ServiceError(`\u201E${r.name}\u201C steht in einer Slotvorlage und l\xE4sst sich nicht deaktivieren. Erst aus den Vorlagen entfernen.`, 409);
  if (disabled && usage === "free") throw new ServiceError(`\u201E${r.name}\u201C wurde nie genutzt \u2013 bitte l\xF6schen statt deaktivieren.`, 409);
  await db.update(role).set({ disabled }).where(eq(role.id, id));
  await audit(db, actor, disabled ? "roles.disable" : "roles.enable", id, { name: r.name });
}
async function deleteRole(db, actor, id) {
  var _a;
  const r = await roleById(db, id);
  const usage = (_a = (await roleUsage(db)).get(id)) != null ? _a : "free";
  if (usage === "template") throw new ServiceError(`\u201E${r.name}\u201C steht in einer Slotvorlage und l\xE4sst sich nicht l\xF6schen.`, 409);
  if (usage === "used") throw new ServiceError(`\u201E${r.name}\u201C wurde schon genutzt und l\xE4sst sich nur deaktivieren.`, 409);
  await db.transaction(async (tx) => {
    const targets = await tx.select({ ruleId: unlockRuleTarget.ruleId }).from(unlockRuleTarget).where(eq(unlockRuleTarget.roleId, id));
    await dropRulesUsing(tx, { roleIds: [id] });
    await tx.delete(role).where(eq(role.id, id));
    if (targets.length) {
      const left = await tx.select({ ruleId: unlockRuleTarget.ruleId }).from(unlockRuleTarget).where(inArray(unlockRuleTarget.ruleId, targets.map((t) => t.ruleId)));
      const empty = targets.map((t) => t.ruleId).filter((rid) => !left.some((l) => l.ruleId === rid));
      if (empty.length) await tx.delete(unlockRule).where(inArray(unlockRule.id, empty));
    }
    await audit(tx, actor, "roles.delete", id, { name: r.name });
  });
}
function conditionRow(ruleId, c, sort) {
  const orBefore = sort > 0 && !!c.or;
  if (c.kind === "milestone") return { ruleId, kind: "milestone", milestoneId: c.milestoneId, orBefore, sort };
  if (c.kind === "lms") return { ruleId, kind: "lms", lmsProjectId: c.projectId, lmsKind: c.item, lmsRef: c.ref, lmsName: c.name, orBefore, sort };
  if (c.kind === "roleUnlock") return { ruleId, kind: "role_unlock", roleId: c.roleId, levels: formatLevels(c.levels), orBefore, sort };
  if (c.kind === "roleHours") return { ruleId, kind: "role_hours", roleId: c.roleId, hours: c.hours, orBefore, sort };
  if (c.kind === "roleEvents") return { ruleId, kind: "role_events", roleId: c.roleId, hours: c.count, orBefore, sort };
  if (c.kind === "areaEvents") return { ruleId, kind: "area_events", areaId: c.areaId, hours: c.count, orBefore, sort };
  return { ruleId, kind: c.type === "training" ? "area_training" : "area_operation", areaId: c.areaId, hours: c.hours, orBefore, sort };
}
const MAX_HOURS = 99999;
const GRANT_LEVELS = ["X", "1", "2"];
const ROLE_UNLOCK_CODES = ["X", "1", "2", "-"];
async function saveRules(db, actor, rules, version) {
  const [roleRows, rankRows, areaRows, msRows, skilltree, lmsRows] = await Promise.all([
    db.select({ id: role.id }).from(role),
    db.select({ id: rank.id }).from(rank),
    db.select({ id: area.id }).from(area),
    db.select({ id: milestone.id }).from(milestone),
    loadStoredSkilltree(db),
    db.select({ p: unlockRuleCondition.lmsProjectId }).from(unlockRuleCondition).where(eq(unlockRuleCondition.kind, "lms"))
  ]);
  const lmsProjects = new Set([...skilltree.projects.map((p) => p.projectId), ...lmsRows.map((r) => {
    var _a;
    return (_a = r.p) != null ? _a : "";
  })].filter(Boolean));
  const roleIds = new Set(roleRows.map((r) => r.id));
  const rankIdSet = new Set(rankRows.map((r) => r.id));
  const areaIds = new Set(areaRows.map((r) => r.id));
  const msIds = new Set(msRows.map((r) => r.id));
  const clean = rules.map((r, i) => {
    var _a, _b;
    const n = i + 1;
    const rankIds = [...new Set((_a = r.rankIds) != null ? _a : [])];
    if (rankIds.some((id) => !rankIdSet.has(id))) throw new ServiceError(`Regel #${n}: Unbekannter Rang.`, 400);
    const conditions = ((_b = r.conditions) != null ? _b : []).map(({ or, ...rest }, ci) => ci > 0 && or ? { ...rest, or: true } : rest).map((c) => {
      if (c.kind === "milestone") {
        if (!msIds.has(c.milestoneId)) throw new ServiceError(`Regel #${n}: Unbekannter Meilenstein.`, 400);
        return c;
      }
      if (c.kind === "lms") {
        const ref = c.ref.trim();
        if (!ref) throw new ServiceError(`Regel #${n}: Bitte einen Skill oder ein Abzeichen aus dem Skilltree w\xE4hlen.`, 400);
        if (!lmsProjects.has(c.projectId)) throw new ServiceError(`Regel #${n}: Dieses Skilltree-Projekt ist im Portal nicht eingerichtet.`, 400);
        return { ...c, ref, name: (c.name.trim() || ref).slice(0, 256) };
      }
      if (c.kind === "roleUnlock") {
        if (!roleIds.has(c.roleId)) throw new ServiceError(`Regel #${n}: Unbekannte Rolle bei \u201ERolle hat Freigabe\u201C.`, 400);
        const levels2 = [...new Set(c.levels)].filter((l) => ROLE_UNLOCK_CODES.includes(l));
        if (!levels2.length) throw new ServiceError(`Regel #${n}: Bitte bei \u201ERolle hat Freigabe\u201C mindestens eine Stufe w\xE4hlen.`, 400);
        return { ...c, levels: levels2 };
      }
      if (c.kind === "roleEvents") {
        if (!roleIds.has(c.roleId)) throw new ServiceError(`Regel #${n}: Unbekannte Rolle bei den Eins\xE4tzen.`, 400);
        if (!(Number.isInteger(c.count) && c.count > 0 && c.count <= 9999)) throw new ServiceError(`Regel #${n}: Bitte eine Anzahl Eins\xE4tze \xFCber 0 angeben.`, 400);
        return c;
      }
      if (c.kind === "areaEvents") {
        if (!areaIds.has(c.areaId)) throw new ServiceError(`Regel #${n}: Unbekannter Bereich bei den Eins\xE4tzen.`, 400);
        if (!(Number.isInteger(c.count) && c.count > 0 && c.count <= 9999)) throw new ServiceError(`Regel #${n}: Bitte eine Anzahl Eins\xE4tze \xFCber 0 angeben.`, 400);
        return c;
      }
      if (!(c.hours > 0 && c.hours <= MAX_HOURS)) throw new ServiceError(`Regel #${n}: Bitte eine Stundenzahl \xFCber 0 angeben.`, 400);
      const hours = Math.round(c.hours * 100) / 100;
      if (c.kind === "roleHours") {
        if (!roleIds.has(c.roleId)) throw new ServiceError(`Regel #${n}: Unbekannte Rolle bei den Stunden.`, 400);
        return { ...c, hours };
      }
      if (!areaIds.has(c.areaId)) throw new ServiceError(`Regel #${n}: Unbekannter Bereich bei den Stunden.`, 400);
      return { ...c, hours };
    });
    if (r.ifRoleId === null && !rankIds.length && !conditions.length) throw new ServiceError(`Regel #${n}: Bitte eine Bedingungsrolle, einen Rang oder eine Ausbildungsbedingung w\xE4hlen.`, 400);
    if (r.ifRoleId !== null && !roleIds.has(r.ifRoleId)) throw new ServiceError(`Regel #${n}: Bedingungsrolle fehlt.`, 400);
    const levels = r.ifRoleId === null ? [] : r.ifLevels.filter((l) => GRANT_LEVELS.includes(l));
    if (r.ifRoleId !== null && !levels.length) throw new ServiceError(`Regel #${n}: Bitte mindestens eine Stufe der Bedingung w\xE4hlen.`, 400);
    const targets = [...new Set(r.thenRoleIds)].filter((id) => roleIds.has(id) && id !== r.ifRoleId);
    if (!targets.length) throw new ServiceError(`Regel #${n}: Bitte mindestens eine Folge-Rolle w\xE4hlen.`, 400);
    const thenLevel = r.thenLevel;
    if (thenLevel !== "X" && thenLevel !== "1" && thenLevel !== "2") throw new ServiceError(`Regel #${n}: Unbekannte Zielstufe.`, 400);
    const rankMode = r.rankMode === "or" && r.ifRoleId !== null && rankIds.length ? "or" : "and";
    return { ifRoleId: r.ifRoleId, ifLevels: formatLevels(levels), rankIds, rankMode, thenLevel, targets, conditions, live: !!r.live && conditions.length > 0 };
  });
  const { withRuleAnnouncements } = await import('./rule-unlocks.mjs');
  await withRuleAnnouncements(db, void 0, actor.callsign, () => db.transaction(async (tx) => {
    if (version !== void 0 && rulesVersion(await loadRuleRows(tx, true)) !== version) {
      throw new ServiceError("Die Regeln wurden inzwischen von jemand anderem ge\xE4ndert. Bitte neu laden.", 409);
    }
    await tx.delete(unlockRule);
    for (const [i, r] of clean.entries()) {
      const res = await tx.insert(unlockRule).values({ ifRoleId: r.ifRoleId, ifLevels: r.ifLevels, rankMode: r.rankMode, thenLevel: r.thenLevel, live: r.live, sort: i });
      const ruleId = res[0].insertId;
      await tx.insert(unlockRuleTarget).values(r.targets.map((roleId) => ({ ruleId, roleId })));
      if (r.rankIds.length) await tx.insert(unlockRuleRank).values(r.rankIds.map((rankId) => ({ ruleId, rankId })));
      if (r.conditions.length) await tx.insert(unlockRuleCondition).values(r.conditions.map((c, sort) => conditionRow(ruleId, c, sort)));
    }
    await tx.insert(auditLog).values({ actorId: actor.id, action: "roles.rules.save", entity: "unlock_rule", entityId: null, data: { count: clean.length } });
  }));
}

export { setRoleDisabled as a, renameRole as b, capRoleUnlocks as c, deleteRole as d, addRole as e, lockRoleForAll as l, roleData as r, saveRules as s, updateRole as u };
//# sourceMappingURL=role-admin.mjs.map

import { createHash } from 'node:crypto';
import { b6 as role, dQ as area, bU as loadRanks, eT as slot, b9 as slotGroup, aZ as teamSet, eU as aarSlot, eV as participation, eW as absence, eX as unlockRule, eY as unlockRuleTarget, eZ as unlockRuleRank, e_ as unlockRuleCondition, e$ as unlock, aj as member, f0 as formatLevels, aB as rank, f1 as milestone, F as ServiceError, L as auditLog, f2 as dropRulesUsing, f3 as toUnlockRules, f4 as roleKey } from '../nitro/nitro.mjs';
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
    var _a;
    const base = [r.ifRoleId, formatLevels(r.ifLevels), r.thenLevel, [...r.thenRoleIds].sort((a, b) => a - b)];
    if (r.rankIds.length) base.push([...r.rankIds].sort((a, b) => a - b), r.rankMode);
    if ((_a = r.conditions) == null ? void 0 : _a.length) base.push(r.conditions);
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
  if (c.kind === "roleHours") return { ruleId, kind: "role_hours", roleId: c.roleId, hours: c.hours, orBefore, sort };
  if (c.kind === "roleEvents") return { ruleId, kind: "role_events", roleId: c.roleId, hours: c.count, orBefore, sort };
  if (c.kind === "areaEvents") return { ruleId, kind: "area_events", areaId: c.areaId, hours: c.count, orBefore, sort };
  return { ruleId, kind: c.type === "training" ? "area_training" : "area_operation", areaId: c.areaId, hours: c.hours, orBefore, sort };
}
const MAX_HOURS = 99999;
const GRANT_LEVELS = ["X", "1", "2"];
async function saveRules(db, actor, rules, version) {
  const [roleRows, rankRows, areaRows, msRows] = await Promise.all([
    db.select({ id: role.id }).from(role),
    db.select({ id: rank.id }).from(rank),
    db.select({ id: area.id }).from(area),
    db.select({ id: milestone.id }).from(milestone)
  ]);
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
    return { ifRoleId: r.ifRoleId, ifLevels: formatLevels(levels), rankIds, rankMode, thenLevel, targets, conditions };
  });
  await db.transaction(async (tx) => {
    if (version !== void 0 && rulesVersion(await loadRuleRows(tx, true)) !== version) {
      throw new ServiceError("Die Regeln wurden inzwischen von jemand anderem ge\xE4ndert. Bitte neu laden.", 409);
    }
    await tx.delete(unlockRule);
    for (const [i, r] of clean.entries()) {
      const res = await tx.insert(unlockRule).values({ ifRoleId: r.ifRoleId, ifLevels: r.ifLevels, rankMode: r.rankMode, thenLevel: r.thenLevel, sort: i });
      const ruleId = res[0].insertId;
      await tx.insert(unlockRuleTarget).values(r.targets.map((roleId) => ({ ruleId, roleId })));
      if (r.rankIds.length) await tx.insert(unlockRuleRank).values(r.rankIds.map((rankId) => ({ ruleId, rankId })));
      if (r.conditions.length) await tx.insert(unlockRuleCondition).values(r.conditions.map((c, sort) => conditionRow(ruleId, c, sort)));
    }
    await tx.insert(auditLog).values({ actorId: actor.id, action: "roles.rules.save", entity: "unlock_rule", entityId: null, data: { count: clean.length } });
  });
}

export { setRoleDisabled as a, renameRole as b, addRole as c, deleteRole as d, lockRoleForAll as l, roleData as r, saveRules as s, updateRole as u };
//# sourceMappingURL=role-admin.mjs.map

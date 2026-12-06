import { createHash } from 'node:crypto';
import { S as ServiceError } from './member-admin.mjs';
import { p as parseLevels, f as formatLevels } from './unlock.mjs';
import { F as role, f as area, ae as unlockRule, af as unlockRuleTarget, D as slot, B as slotGroup, aE as teamSet, ao as aarSlot, G as participation, Z as absence, g as auditLog } from './db.mjs';
import { asc, eq, isNull, isNotNull, inArray, count } from 'drizzle-orm';

function roleKey(name) {
  return name.toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "").slice(0, 64);
}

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
function toRuleList(rules, targets) {
  return rules.map((r) => ({
    id: r.id,
    ifRoleId: r.ifRoleId,
    ifLevels: parseLevels(r.ifLevels),
    thenLevel: r.thenLevel,
    thenRoleIds: targets.filter((t) => t.ruleId === r.id).map((t) => t.roleId)
  }));
}
function rulesVersion(list) {
  const norm = list.map((r) => [r.ifRoleId, formatLevels(r.ifLevels), r.thenLevel, [...r.thenRoleIds].sort((a, b) => a - b)]);
  return createHash("sha1").update(JSON.stringify(norm)).digest("hex").slice(0, 16);
}
async function roleData(db) {
  const [roles, areas, usage, rules, targets] = await Promise.all([
    db.select().from(role).orderBy(asc(role.sort), asc(role.name)),
    db.select({ id: area.id, code: area.code, name: area.name, color: area.color }).from(area).orderBy(asc(area.sort)),
    roleUsage(db),
    db.select().from(unlockRule).orderBy(asc(unlockRule.sort), asc(unlockRule.id)),
    db.select().from(unlockRuleTarget)
  ]);
  const list = toRuleList(rules, targets);
  return {
    rulesVersion: rulesVersion(list),
    rules: list,
    roles: roles.map((r) => {
      var _a;
      return {
        id: r.id,
        name: r.name,
        areaId: r.areaId,
        hint: r.hint,
        baseUnlock: r.baseUnlock,
        disabled: r.disabled,
        usage: (_a = usage.get(r.id)) != null ? _a : "free"
      };
    }),
    areas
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
  if (!Object.keys(set).length) return;
  await db.update(role).set(set).where(eq(role.id, id));
  await audit(db, actor, "roles.update", id, { name: r.name, ...set });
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
    await tx.delete(role).where(eq(role.id, id));
    if (targets.length) {
      const left = await tx.select({ ruleId: unlockRuleTarget.ruleId }).from(unlockRuleTarget).where(inArray(unlockRuleTarget.ruleId, targets.map((t) => t.ruleId)));
      const empty = targets.map((t) => t.ruleId).filter((rid) => !left.some((l) => l.ruleId === rid));
      if (empty.length) await tx.delete(unlockRule).where(inArray(unlockRule.id, empty));
    }
    await audit(tx, actor, "roles.delete", id, { name: r.name });
  });
}
const GRANT_LEVELS = ["X", "1", "2"];
async function saveRules(db, actor, rules, version) {
  const roleIds = new Set((await db.select({ id: role.id }).from(role)).map((r) => r.id));
  const clean = rules.map((r, i) => {
    const n = i + 1;
    if (!roleIds.has(r.ifRoleId)) throw new ServiceError(`Regel #${n}: Bedingungsrolle fehlt.`, 400);
    const levels = r.ifLevels.filter((l) => GRANT_LEVELS.includes(l));
    if (!levels.length) throw new ServiceError(`Regel #${n}: Bitte mindestens eine Stufe der Bedingung w\xE4hlen.`, 400);
    const targets = [...new Set(r.thenRoleIds)].filter((id) => roleIds.has(id) && id !== r.ifRoleId);
    if (!targets.length) throw new ServiceError(`Regel #${n}: Bitte mindestens eine Folge-Rolle w\xE4hlen.`, 400);
    const thenLevel = r.thenLevel;
    if (thenLevel !== "X" && thenLevel !== "1" && thenLevel !== "2") throw new ServiceError(`Regel #${n}: Unbekannte Zielstufe.`, 400);
    return { ifRoleId: r.ifRoleId, ifLevels: formatLevels(levels), thenLevel, targets };
  });
  await db.transaction(async (tx) => {
    if (version !== void 0) {
      const cur = await tx.select().from(unlockRule).orderBy(asc(unlockRule.sort), asc(unlockRule.id)).for("update");
      const curTargets = await tx.select().from(unlockRuleTarget);
      if (rulesVersion(toRuleList(cur, curTargets)) !== version) {
        throw new ServiceError("Die Regeln wurden inzwischen von jemand anderem ge\xE4ndert. Bitte neu laden.", 409);
      }
    }
    await tx.delete(unlockRule);
    for (const [i, r] of clean.entries()) {
      const res = await tx.insert(unlockRule).values({ ifRoleId: r.ifRoleId, ifLevels: r.ifLevels, thenLevel: r.thenLevel, sort: i });
      await tx.insert(unlockRuleTarget).values(r.targets.map((roleId) => ({ ruleId: res[0].insertId, roleId })));
    }
    await tx.insert(auditLog).values({ actorId: actor.id, action: "roles.rules.save", entity: "unlock_rule", entityId: null, data: { count: clean.length } });
  });
}

export { setRoleDisabled as a, renameRole as b, addRole as c, deleteRole as d, roleData as r, saveRules as s, updateRole as u };
//# sourceMappingURL=role-admin.mjs.map
